#!/usr/bin/env node
// Verifies a running MaintIQ stack end to end through the application API.
// Usage: npm run verify:infra   (API on API_PORT, intelligence on INTELLIGENCE_PORT)
const api = process.env.API_URL ?? `http://localhost:${process.env.API_PORT ?? 4000}`;
const intel = process.env.INTELLIGENCE_URL ?? `http://localhost:${process.env.INTELLIGENCE_PORT ?? 8000}`;

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  return { status: res.status, body: await res.json() };
}

let failed = false;
for (const [label, url] of [
  ["api", `${api}/api/v1/health/ready`],
  ["intelligence", `${intel}/health/ready`],
]) {
  try {
    const { status, body } = await get(url);
    console.log(`\n${label}: HTTP ${status} -> ${body.data?.status}`);
    for (const c of body.data?.checks ?? []) {
      console.log(`  ${c.status.padEnd(4)} ${c.name}${c.latencyMs != null ? ` (${c.latencyMs} ms)` : ""}${c.error ? ` - ${c.error}` : ""}`);
    }
    if (status !== 200) failed = true;
  } catch (err) {
    console.log(`\n${label}: unreachable - ${err.message}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
