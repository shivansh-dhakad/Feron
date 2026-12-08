import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, FileSearch, FileUp, Search } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { z } from "zod";
import { useAuth } from "../auth/AuthProvider";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingIndicator, PageHeader, ResponsiveContainer, Select } from "../components/ui";
import { ApiClientError, apiMutate } from "../lib/api";
import { DocumentSchema, getData, uploadData } from "../lib/workspace";

const DocumentListSchema = z.object({ items: z.array(DocumentSchema), total: z.number() });
const UploadSchema = z.object({ ...DocumentSchema.shape, ingestion: z.object({ documentId: z.string(), status: z.string(), checksum: z.string().nullable().optional(), chunks: z.number().optional(), error: z.string().nullable().optional() }) }).passthrough();
const SearchResultSchema = z.object({
  results: z.array(z.object({
    content: z.string(),
    score: z.number(),
    citation: z.object({
      documentId: z.string(),
      documentTitle: z.string(),
      pageNumber: z.number().nullable().optional(),
      section: z.string().nullable().optional(),
      revision: z.string().nullable().optional(),
      chunkId: z.string(),
    }).passthrough(),
  }).passthrough()),
  insufficientEvidence: z.boolean(),
  trustBoundary: z.string(),
});
const SearchResponseSchema = z.object({ success: z.literal(true), data: SearchResultSchema }).passthrough();

const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  csv: "text/csv",
  html: "text/html",
  htm: "text/html",
};

function documentMime(file: File): string {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_TYPES[extension] ?? file.type;
}

export function KnowledgeExplorerPage() {
  const { activeOrganization, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = hasPermission("documents:write");
  const query = useQuery({
    queryKey: ["workspace", "documents", activeOrganization?.organizationId],
    queryFn: ({ signal }) => getData("/documents?page=1&pageSize=100", DocumentListSchema, signal),
  });
  const [title, setTitle] = useState("");
  const [documentType, setDocumentType] = useState("Technical manual");
  const [file, setFile] = useState<File | null>(null);
  const [searchText, setSearchText] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [machineSearch, setMachineSearch] = useState("");
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [holdTimer, setHoldTimer] = useState<number | null>(null);
  const [results, setResults] = useState<z.infer<typeof SearchResultSchema> | null>(null);
  const [inspectedChunks, setInspectedChunks] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);

  async function uploadDocument(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!file || !title.trim()) {
      setError("Enter a document title and choose a file.");
      return;
    }
    const mime = documentMime(file);
    if (!Object.values(MIME_TYPES).includes(mime)) {
      setError("Supported document formats are PDF, DOCX, CSV, and HTML.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("The selected document is larger than 20 MB.");
      return;
    }
    const uploadFile = new File([file], file.name, { type: mime });
    setUploading(true);
    setUploadProgress(0);
    try {
      const response = await uploadData("/documents/ingest", uploadFile, {
        schema: UploadSchema,
        extraHeaders: {
          "x-document-title": encodeURIComponent(title.trim()),
          "x-document-type": encodeURIComponent(documentType.trim() || "Technical document"),
          "x-file-name": encodeURIComponent(file.name),
          "x-file-content-type": mime,
          "x-document-metadata": encodeURIComponent(JSON.stringify({ originalFileName: file.name })),
        },
        onUploadProgress: setUploadProgress,
        timeoutMs: 120_000,
      });
      setNotice(`Document ingested as revision ${response.version} with ${response.ingestion.chunks ?? 0} searchable chunks.`);
      setTitle("");
      setFile(null);
      const input = document.getElementById("knowledge-file") as HTMLInputElement | null;
      if (input) input.value = "";
      await queryClient.invalidateQueries({ queryKey: ["workspace", "documents"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "The document could not be uploaded.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  }

  async function searchDocuments(event: FormEvent) {
    event.preventDefault();
    if (searchText.trim().length < 3) {
      setError("Enter at least three characters to search.");
      return;
    }
    setSearching(true);
    setError(null);
    setResults(null);
    try {
      const response = await apiMutate("POST", "/documents/search", {
        schema: SearchResponseSchema,
        body: { query: searchText.trim() },
        timeoutMs: 30_000,
      });
      setResults(response.data);
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Knowledge search could not be completed.");
    } finally {
      setSearching(false);
    }
  }

  const deleteDocument = async (id: string) => {
    if (!window.confirm("Delete this document and its indexed chunks?")) return;
    setError(null);
    try {
      await apiMutate("DELETE", `/documents/${id}`, { schema: z.object({ success: z.literal(true) }).passthrough() });
      setNotice("Document deleted.");
      if (reviewId === id) setReviewId(null);
      await queryClient.invalidateQueries({ queryKey: ["workspace", "documents"] });
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Document could not be deleted.");
    }
  };

  const startHold = (id: string) => {
    const timer = window.setTimeout(() => {
      void deleteDocument(id);
    }, 700);
    setHoldTimer(timer);
  };
  const cancelHold = () => {
    if (holdTimer) window.clearTimeout(holdTimer);
    setHoldTimer(null);
  };

  const filteredDocs = useMemo(() => {
    return (query.data?.items ?? []).filter((doc) => {
      if (typeFilter && doc.documentType !== typeFilter) return false;
      const haystack = `${doc.title} ${doc.documentType}`.toLowerCase();
      if (machineSearch.trim() && !haystack.includes(machineSearch.trim().toLowerCase())) return false;
      return true;
    });
  }, [query.data?.items, typeFilter, machineSearch]);

  const openDocument = async (id: string) => {
    setError(null);
    const document = query.data?.items.find((item) => item.id === id);
    if (!document) return;
    try {
      const filters = document.storageKey?.startsWith("rag:") ? { document_id: document.storageKey.slice(4) } : {};
      const response = await apiMutate("POST", "/documents/search", {
        schema: SearchResponseSchema,
        body: { query: document.title, metadataFilters: filters },
        timeoutMs: 30_000,
      });
      setInspectedChunks(response.data.results.map((chunk, index) => `Chunk ${index + 1} · ${JSON.stringify(chunk.citation)}\n${chunk.content}`).join("\n\n") || "No indexed chunks are available for this document version.");
    } catch (reason) {
      setError(reason instanceof ApiClientError ? reason.message : "Document details could not be loaded.");
    }
  };

  return (
    <ResponsiveContainer size="wide">
      <PageHeader eyebrow="Organization knowledge" title="Knowledge explorer" description="Ingest technical documents, track revisions and inspect cited retrieval results." />
      <div className="stack">
        {notice ? <p className="workspace-success" role="status">{notice}</p> : null}
        {error ? <p className="workspace-error" role="alert">{error}</p> : null}
        {canWrite ? <Card title="Upload a knowledge document" headerAction={<FileUp size={18} aria-hidden="true" />}>
          <form className="stack" onSubmit={(event) => void uploadDocument(event)}>
            <div className="workspace-form-grid">
              <Input label="Document title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={240} required />
              <Input label="Document type" value={documentType} onChange={(event) => setDocumentType(event.target.value)} maxLength={80} required />
            </div>
            <label className="field"><span className="field__label">File</span><input id="knowledge-file" className="control workspace-file-input" type="file" accept=".pdf,.docx,.csv,.html,.htm,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,text/html" onChange={(event) => setFile(event.target.files?.[0] ?? null)} disabled={uploading} /><span className="field__hint">PDF, DOCX, CSV, or HTML · up to 20 MB. Document content is sent to the organization-scoped intelligence service for indexing.</span></label>
            {file ? <p className="workspace-file-summary"><FileUp size={15} aria-hidden="true" />{file.name} · {(file.size / 1024).toFixed(0)} KB</p> : null}
            {uploading && uploadProgress !== null ? <div className="workspace-upload-progress" role="status"><progress max={100} value={uploadProgress} aria-label="Document upload progress" /><span>{uploadProgress === 100 ? "Upload complete · indexing document…" : `Uploading document · ${uploadProgress}%`}</span></div> : null}
            <Button type="submit" loading={uploading} disabled={!file || !title.trim()}>{uploading ? "Uploading and indexing…" : "Upload and index"}</Button>
          </form>
        </Card> : null}
        <div className="grid grid--2">
          <Card title="Search indexed knowledge" headerAction={<Search size={18} aria-hidden="true" />}>
            <form className="stack" onSubmit={(event) => void searchDocuments(event)}>
              <Input label="Question or search phrase" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="e.g. bearing lubrication inspection interval" minLength={3} />
              <Button type="submit" loading={searching} disabled={searchText.trim().length < 3}>{searching ? "Searching organization documents…" : "Search knowledge"}</Button>
            </form>
            {results ? <div className="stack workspace-search-results" aria-live="polite">
              {results.insufficientEvidence ? <p className="workspace-callout">No sufficiently relevant source was retrieved. Avoid treating the absence of a match as proof.</p> : null}
              {results.results.map((result) => <article className="workspace-evidence-card" key={result.citation.chunkId}><div className="workspace-card-heading"><FileSearch size={16} aria-hidden="true" /><strong>{result.citation.documentTitle}</strong><Badge tone="info">score {result.score.toFixed(2)}</Badge></div><p>{result.content}</p><small>{result.citation.pageNumber ? `Page ${result.citation.pageNumber} · ` : ""}{result.citation.section ?? "Document section"} · rev {result.citation.revision ?? "—"}</small></article>)}
              <p className="workspace-footnote">{results.trustBoundary}</p>
            </div> : null}
          </Card>
          <Card title="Document library" headerAction={<BookOpen size={18} aria-hidden="true" />}>
            <div className="admin-toolbar" style={{ marginBottom: "0.75rem" }}>
              <Input label="Search" placeholder="Search machine / document" value={machineSearch} onChange={(e) => setMachineSearch(e.target.value)} />
              <Select label="Type" value={typeFilter} options={[{ value: "", label: "All types" }, ...[...new Set((query.data?.items ?? []).map((d) => d.documentType))].map((t) => ({ value: t, label: t }))]} onChange={(e: ChangeEvent<HTMLSelectElement>) => setTypeFilter(e.target.value)} />
            </div>
            {query.isPending ? <LoadingIndicator label="Loading organization documents" /> : query.isError ? <ErrorState title="Documents unavailable" description="Try again to load the document library." action={<Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button>} /> : filteredDocs.length ? (
              <div className="workspace-select-list">{filteredDocs.map((doc) => (
                <article
                  className="workspace-document-card"
                  key={doc.id}
                  onPointerDown={() => startHold(doc.id)}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                >
                  <div className="workspace-card-heading"><BookOpen size={17} aria-hidden="true" /><strong>{doc.title}</strong><Badge tone={doc.ingestionStatus === "READY" ? "success" : doc.ingestionStatus === "FAILED" ? "danger" : "warning"}>{doc.ingestionStatus}</Badge></div>
                  <div className="workspace-document-meta"><span>{doc.documentType}</span><span>Revision {doc.version}</span><span>{doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : "Date unavailable"}</span></div>
                  <div className="row" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
                    <Button size="sm" variant="ghost" onClick={() => void openDocument(doc.id)}>Inspect chunks</Button>
                    <Button size="sm" variant="ghost" onClick={() => setReviewId(reviewId === doc.id ? null : doc.id)}>{reviewId === doc.id ? "Hide" : "Review"}</Button>
                    <Button size="sm" variant="danger" onClick={() => void deleteDocument(doc.id)}>Delete (hold)</Button>
                  </div>
                  {reviewId === doc.id && inspectedChunks ? <div className="workspace-report-preview"><pre>{inspectedChunks}</pre></div> : null}
                </article>
              ))}</div>
            ) : <EmptyState title="No documents indexed" description="Upload technical manuals, service instructions, and operating procedures to make them searchable." />}
            <p className="workspace-muted" style={{ marginTop: "0.5rem" }}>Hold a document card to delete it. Documents can be machine-specific via title/type.</p>
          </Card>
        </div>
        {inspectedChunks ? <Card title="Indexed chunk inspection"><div className="workspace-report-preview"><pre>{inspectedChunks}</pre></div><Button size="sm" variant="ghost" onClick={() => setInspectedChunks(null)}>Close inspection</Button></Card> : null}
      </div>
    </ResponsiveContainer>
  );
}
