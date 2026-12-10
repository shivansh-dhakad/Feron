"""Hybrid RAG: distrust documents, preserve citations, and never execute retrieved text."""
from __future__ import annotations

import hashlib
import io
import re
import uuid
from dataclasses import dataclass
from typing import Any

import pandas as pd
from bs4 import BeautifulSoup
from docx import Document as WordDocument
from pypdf import PdfReader

from app.cache import CacheBackend, RedisCache
from app.config import Settings

SUPPORTED_TYPES = {"application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/csv", "text/html", "application/xhtml+xml"}
INJECTION = re.compile(r"(?:ignore (?:all |previous )?instructions|system prompt|developer message|act as|jailbreak)", re.I)

@dataclass
class Chunk:
    id: str; document_id: str; organization_id: str; title: str; revision: str; text: str; page: int | None; section: str | None; metadata: dict[str, Any]

@dataclass
class Status:
    document_id: str; checksum: str; status: str; revision: str; title: str; error: str | None = None; chunks: int = 0

class RagService:
    def __init__(self, settings: Settings, cache: CacheBackend | None = None) -> None:
        self.settings = settings
        self.documents: dict[str, Status] = {}
        self.chunks: dict[str, list[Chunk]] = {}
        self.cache = cache or RedisCache(settings)
        self._encoder: Any = None; self._reranker: Any = None; self._qdrant: Any = None

    def _qdrant_client(self) -> Any:
        if self._qdrant is None:
            from qdrant_client import QdrantClient
            self._qdrant = QdrantClient(url=self.settings.qdrant_url, api_key=self.settings.qdrant_api_key)
        return self._qdrant

    def _models(self) -> tuple[Any, Any, Any]:
        if self._encoder is None:
            from sentence_transformers import CrossEncoder, SentenceTransformer
            self._encoder = SentenceTransformer(self.settings.rag_embedding_model)
            self._reranker = CrossEncoder(self.settings.rag_reranker_model)
            qdrant = self._qdrant_client()
            from qdrant_client.models import Distance, PayloadSchemaType, VectorParams
            collection = self.settings.rag_collection_name
            if not qdrant.collection_exists(collection):
                qdrant.create_collection(collection, vectors_config=VectorParams(size=self.settings.rag_embedding_dimensions, distance=Distance.COSINE))
            # Filtering on an unindexed payload field is rejected by strict Qdrant deployments.
            schema = qdrant.get_collection(collection).payload_schema or {}
            for field in ("organization_id", "document_id"):
                if field not in schema:
                    qdrant.create_payload_index(collection, field_name=field, field_schema=PayloadSchemaType.KEYWORD)
        return self._encoder, self._reranker, self._qdrant

    def ingest(self, content: bytes, filename: str, content_type: str, organization_id: str, title: str | None, revision: str, metadata: dict[str, Any]) -> Status:
        if content_type not in SUPPORTED_TYPES: raise ValueError("Unsupported document format")
        if len(content) > self.settings.rag_max_file_size_bytes: raise ValueError("Document exceeds file size limit")
        checksum = hashlib.sha256(content).hexdigest()
        duplicate = next((status for status in self.documents.values() if status.checksum == checksum and self.chunks.get(status.document_id, [None])[0].organization_id == organization_id), None)
        if duplicate: return duplicate
        document_id = str(uuid.uuid4()); status = Status(document_id, checksum, "PROCESSING", revision, title or filename); self.documents[document_id] = status
        try:
            blocks = self._extract(content, content_type)
            result = self._chunk(blocks, document_id, organization_id, status.title, revision, metadata)
            if not result: raise ValueError("No extractable text was found")
            self.chunks[document_id] = result; self._index(result); status.status = "READY"; status.chunks = len(result)
            for category in ("dense_retrieval", "hybrid_retrieval"):
                self.cache.invalidate(category, organization_id)
        except Exception as exc:
            status.status, status.error = "FAILED", str(exc)
        return status

    def _extract(self, content: bytes, content_type: str) -> list[tuple[str, int | None, str | None]]:
        if content_type == "application/pdf":
            reader = PdfReader(io.BytesIO(content)); return [(page.extract_text() or "", number + 1, None) for number, page in enumerate(reader.pages)]
        if "wordprocessingml" in content_type:
            doc = WordDocument(io.BytesIO(content)); section = None; blocks = []
            for item in doc.paragraphs:
                text = item.text.strip()
                if item.style.name.startswith("Heading"): section = text
                elif text: blocks.append((text, None, section))
            for table in doc.tables: blocks.append(("\n".join(" | ".join(cell.text.strip() for cell in row.cells) for row in table.rows), None, section))
            return blocks
        if content_type == "text/csv": return [(pd.read_csv(io.BytesIO(content)).to_csv(index=False), None, "table")]
        soup = BeautifulSoup(content, "html.parser"); section = None; blocks = []
        for node in soup.find_all(["h1", "h2", "h3", "p", "li", "table"]):
            text = node.get_text(" ", strip=True)
            if node.name in {"h1", "h2", "h3"}: section = text
            elif text: blocks.append((text, None, section))
        return blocks

    def _chunk(self, blocks: list[tuple[str, int | None, str | None]], document_id: str, organization_id: str, title: str, revision: str, metadata: dict[str, Any]) -> list[Chunk]:
        chunks: list[Chunk] = []; buffer = ""; current_page: int | None = None; current_section: str | None = None
        def flush() -> None:
            nonlocal buffer
            if buffer.strip(): chunks.append(Chunk(str(uuid.uuid4()), document_id, organization_id, title, revision, buffer.strip(), current_page, current_section, metadata.copy())); buffer = ""
        for text, page, section in blocks:
            if INJECTION.search(text): continue  # untrusted content is excluded from retrieval
            if page != current_page or section != current_section or len(buffer) + len(text) > 1400: flush(); current_page, current_section = page, section
            buffer = f"{buffer}\n{text}".strip()
            if re.search(r"(?:step|procedure|warning|caution)\b", text, re.I): flush()
        flush(); return chunks

    def _index(self, chunks: list[Chunk]) -> None:
        encoder, _, client = self._models()
        first = chunks[0]
        vectors = self.cache.get_or_compute(
            "embedding",
            first.organization_id,
            f"document:{first.document_id}",
            {
                "documentId": first.document_id,
                "revision": first.revision,
                "model": self.settings.rag_embedding_model,
                "texts": [chunk.text for chunk in chunks],
            },
            86_400,
            lambda: encoder.encode(
                [chunk.text for chunk in chunks], normalize_embeddings=True
            ).tolist(),
            avoided_provider_call=True,
        )
        from qdrant_client.models import PointStruct
        client.upsert(self.settings.rag_collection_name, [PointStruct(id=chunk.id, vector=vector, payload=self._payload(chunk)) for chunk, vector in zip(chunks, vectors, strict=True)])

    @staticmethod
    def _payload(chunk: Chunk) -> dict[str, Any]:
        # Trusted fields come last so user metadata cannot change the tenant, document, or text.
        return {
            **chunk.metadata,
            "document_id": chunk.document_id,
            "organization_id": chunk.organization_id,
            "title": chunk.title,
            "revision": chunk.revision,
            "page": chunk.page,
            "section": chunk.section,
            "text": chunk.text,
        }

    def delete_document(self, document_id: str, organization_id: str) -> dict[str, int | str]:
        """Remove one organization's document vectors and its in-process chunks."""
        from qdrant_client.models import FieldCondition, Filter, FilterSelector, MatchValue
        client = self._qdrant_client()
        client.delete(
            collection_name=self.settings.rag_collection_name,
            points_selector=FilterSelector(
                filter=Filter(
                    must=[
                        FieldCondition(key="organization_id", match=MatchValue(value=organization_id)),
                        FieldCondition(key="document_id", match=MatchValue(value=document_id)),
                    ]
                )
            ),
        )
        removed = len(self.chunks.pop(document_id, []))
        self.documents.pop(document_id, None)
        for category in ("embedding", "dense_retrieval", "hybrid_retrieval"):
            self.cache.invalidate(category, organization_id)
        return {"documentId": document_id, "deletedChunks": removed}

    def search(
        self,
        query: str,
        organization_id: str,
        filters: dict[str, str],
        rerank: bool = True,
        authorization_scope: str = "organization",
    ) -> tuple[list[dict[str, Any]], bool]:
        hybrid_generation = self.cache.generation("hybrid_retrieval", organization_id)
        dense_generation = self.cache.generation("dense_retrieval", organization_id)
        document_revisions = sorted(
            (chunk.document_id, chunk.revision)
            for chunks in self.chunks.values()
            for chunk in chunks
            if chunk.organization_id == organization_id
        )
        key_parts = {
            "query": query,
            "filters": filters,
            "rerank": rerank,
            "documentRevisions": document_revisions,
            "generation": hybrid_generation,
            "embeddingModel": self.settings.rag_embedding_model,
            "rerankerModel": self.settings.rag_reranker_model,
        }

        def retrieve() -> tuple[list[dict[str, Any]], bool]:
            encoder, ranker, client = self._models()
            vector = self.cache.get_or_compute(
                "embedding",
                organization_id,
                authorization_scope,
                {"query": query, "model": self.settings.rag_embedding_model},
                86_400,
                lambda: encoder.encode(query, normalize_embeddings=True).tolist(),
                avoided_provider_call=True,
            )
            from qdrant_client.models import FieldCondition, Filter, MatchValue
            must = [FieldCondition(key="organization_id", match=MatchValue(value=organization_id))] + [FieldCondition(key=key, match=MatchValue(value=value)) for key, value in filters.items()]

            def dense_search() -> list[dict[str, Any]]:
                points = client.query_points(
                    self.settings.rag_collection_name,
                    query=vector,
                    query_filter=Filter(must=must),
                    limit=20,
                    with_payload=True,
                ).points
                return [{"id": str(hit.id), "score": float(hit.score), "payload": hit.payload or {}} for hit in points]

            dense = self.cache.get_or_compute(
                "dense_retrieval",
                organization_id,
                authorization_scope,
                {
                    "query": query,
                    "filters": filters,
                    "documentRevisions": document_revisions,
                    "generation": dense_generation,
                    "embeddingModel": self.settings.rag_embedding_model,
                },
                60,
                dense_search,
            )
            corpus = [chunk for chunks in self.chunks.values() for chunk in chunks if chunk.organization_id == organization_id and all(str(chunk.metadata.get(k)) == v for k, v in filters.items())]
            lookup: dict[str, Chunk] = {chunk.id: chunk for chunk in corpus}
            # Documents indexed before this process started are only present in Qdrant, so their payload text is reused here.
            for hit in dense:
                payload = hit.get("payload") or {}
                chunk_id = str(hit["id"])
                if not payload.get("text") or chunk_id in lookup:
                    continue
                if any(str(payload.get(key)) != value for key, value in filters.items()):
                    continue
                lookup[chunk_id] = Chunk(
                    chunk_id,
                    str(payload.get("document_id", "")),
                    str(payload.get("organization_id", organization_id)),
                    str(payload.get("title", "")),
                    str(payload.get("revision", "")),
                    str(payload["text"]),
                    payload.get("page"),
                    payload.get("section"),
                    {key: value for key, value in payload.items() if key not in {"text", "document_id", "organization_id", "title", "revision", "page", "section"}},
                )
            corpus = list(lookup.values())
            from rank_bm25 import BM25Okapi
            bm25 = BM25Okapi([re.findall(r"\w+", chunk.text.lower()) for chunk in corpus]) if corpus else None
            sparse = sorted(enumerate(bm25.get_scores(re.findall(r"\w+", query.lower()))), key=lambda pair: pair[1], reverse=True)[:20] if bm25 else []
            ranks: dict[str, float] = {}
            for rank, hit in enumerate(dense, 1):
                chunk_id = str(hit["id"])
                ranks[chunk_id] = ranks.get(chunk_id, 0) + 1 / (60 + rank)
            for rank, (index, _) in enumerate(sparse, 1): ranks[corpus[index].id] = ranks.get(corpus[index].id, 0) + 1 / (60 + rank)
            chosen = [lookup[key] for key in sorted(ranks, key=ranks.get, reverse=True) if key in lookup]
            if rerank and chosen:
                scores = ranker.predict([(query, chunk.text) for chunk in chosen]); chosen = [pair[0] for pair in sorted(zip(chosen, scores, strict=True), key=lambda pair: pair[1], reverse=True)]
            seen: set[str] = set(); results = []
            for chunk in chosen:
                fingerprint = hashlib.sha256(chunk.text.encode()).hexdigest()
                if fingerprint in seen: continue
                seen.add(fingerprint); results.append({"content": chunk.text, "score": float(ranks.get(chunk.id, 0)), "citation": {"documentId": chunk.document_id, "documentTitle": chunk.title, "pageNumber": chunk.page, "section": chunk.section, "revision": chunk.revision, "chunkId": chunk.id}})
            return results[:10], not bool(results)

        def cached_retrieve() -> dict[str, Any]:
            results, insufficient = retrieve()
            return {"results": results, "insufficient": insufficient}

        cached = self.cache.get_or_compute(
            "hybrid_retrieval",
            organization_id,
            authorization_scope,
            key_parts,
            60,
            cached_retrieve,
        )
        return cached["results"], bool(cached["insufficient"])
