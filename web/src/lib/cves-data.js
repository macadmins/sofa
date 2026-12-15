// Build-time CVE data for the search page.
// Source: SOFA's data/resources/apple_cves_with_context.ndjson, read from this repo
// (the build runs in web/, so ../data/resources) or from SOFA_REPO when set; without a
// local file, from the live site. Details we already have from the platform feeds
// (component, impact, description, KEV dates) are merged in.
import fs from 'node:fs';
import path from 'node:path';
import { loadData } from './data.js';

// Overridable for testing: CVE_URL (SOFA's file), CVE_FALLBACK_URL (our last published /cves.json).
const URL = process.env.CVE_URL || 'https://sofa.macadmins.io/resources/apple_cves_with_context.ndjson';
const FALLBACK = process.env.CVE_FALLBACK_URL ?? 'https://sofa.macadmins.io/cves.json';
const REPO = process.env.SOFA_REPO || path.resolve(process.cwd(), '..');
const REPO_FILE = path.join(REPO, 'data/resources/apple_cves_with_context.ndjson');
// Apple's own "may have been actively exploited" statements, per CVE
const APPLE_FILE = path.join(REPO, 'data/resources/apple_security_releases.json');
const APPLE_URL = process.env.CVE_APPLE_URL || 'https://sofa.macadmins.io/resources/apple_security_releases.json';
const PLATS = ['macOS', 'iOS', 'Safari', 'tvOS', 'watchOS', 'visionOS'];

async function get(url, tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'sofa-site-build' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) { last = e; }
  }
  throw last;
}

// Never fails the build: SOFA's data, else our last published list, else an empty list
// with a note on the page. Every other page builds either way.
let cache;
export async function loadCves() {
  if (cache) return cache;
  let text = null, source = URL;
  try {
    if (fs.existsSync(REPO_FILE)) {
      source = 'SOFA repo';
      text = fs.readFileSync(REPO_FILE, 'utf8');
    } else {
      text = await get(URL);
    }
  } catch (e) {
    console.warn(`[cves] SOFA CVE data unavailable (${e.message})`);
    return (cache = await fallback());
  }
  const details = loadData().cves || {};
  const apple = await appleExploited();
  let generated = null;
  const list = [];
  for (const line of (text || '').split('\n')) {
    if (!line.trim()) continue;
    let o;
    try { o = JSON.parse(line); } catch { continue; }
    if (o._metadata) { generated = o._metadata.generated_at || null; continue; }
    if (!/^CVE-\d{4}-\d+$/.test(o.cve_id || '')) continue;
    const d = details[o.cve_id] || {};
    list.push(strip({
      i: o.cve_id,
      p: (o.platforms_with_fix || []).filter(x => PLATS.includes(x)),
      v: o.os_versions_with_fix || [],
      f: o.first_fix_date || null,
      l: o.last_fix_date || null,
      // a: Apple says exploited (red); x without a: CISA KEV only (orange)
      a: apple.has(o.cve_id) || !!d.a,
      x: !!(o.is_actively_exploited || o.is_in_kev_catalog || apple.has(o.cve_id) || d.a),
      b: (o.apple_security_bulletin_urls || []).filter(u => /^https:\/\//.test(u)),
      e: o.exploitation_evidence || [],
      m: d.m, im: d.i, de: d.de, kp: d.kp, ka: d.ka, kd: d.kd,
    }));
  }
  // newest fix first, then by id
  list.sort((a, b) => (b.l || '').localeCompare(a.l || '') || b.i.localeCompare(a.i, 'en', { numeric: true }));
  if (!list.length) {
    console.warn('[cves] SOFA CVE data parsed to zero CVEs');
    return (cache = await fallback());
  }
  cache = { generated, source, stale: false, error: null, list };
  return cache;
}

// CVE ids that Apple's advisories say may have been actively exploited. Optional: without
// the file, the platform feeds' flags (data.json) still mark the CVEs they cover.
async function appleExploited() {
  const ids = new Set();
  try {
    const text = fs.existsSync(APPLE_FILE) ? fs.readFileSync(APPLE_FILE, 'utf8') : await get(APPLE_URL);
    for (const r of JSON.parse(text).releases || []) {
      for (const [id, c] of Object.entries(r.cve_context || {})) if (c && c.apple_statement) ids.add(id);
    }
  } catch (e) { console.warn(`[cves] Apple exploitation statements unavailable (${e.message})`); }
  return ids;
}

// Our last published list, else an empty list with a note on the page.
async function fallback() {
  if (FALLBACK) {
    try {
      const prev = JSON.parse(await get(FALLBACK, 1));
      if (Array.isArray(prev.list) && prev.list.length) {
        console.warn(`[cves] using the last published list (${prev.list.length} CVEs)`);
        return { generated: prev.generated || null, source: FALLBACK, stale: true, error: null, list: prev.list };
      }
    } catch (e) { console.warn(`[cves] fallback unavailable (${e.message})`); }
  }
  return { generated: null, source: null, stale: false, error: 'CVE data is temporarily unavailable. The rest of SOFA is up to date; try again later.', list: [] };
}

function strip(o) {
  for (const k of Object.keys(o)) if (o[k] == null || o[k] === '' || (Array.isArray(o[k]) && !o[k].length) || o[k] === false) delete o[k];
  return o;
}
