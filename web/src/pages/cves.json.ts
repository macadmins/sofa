// Static endpoint: /cves.json, built once at build time for the CVE search page.
import { loadCves } from '../lib/cves-data.js';

export async function GET() {
  const { generated, list } = await loadCves();
  // an empty list is still valid JSON; the page explains it
  return new Response(JSON.stringify({ generated, list }), {
    headers: { 'Content-Type': 'application/json' },
  });
}
