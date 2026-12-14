import { defineConfig } from 'astro/config';
import fs from 'node:fs';
import { pagePaths } from './src/lib/sofa.js';

// SOFA 2.0 URLs (VitePress, clean URLs) -> 3.0 pages, so old bookmarks, docs and
// relative links in notifications.json (e.g. "/macos/goldengate") keep working.
// Version pages are derived from the feed data, so new releases map automatically.
function legacyRedirects() {
  const data = JSON.parse(fs.readFileSync(new URL('./public/data.json', import.meta.url), 'utf8'));
  const pages = pagePaths(data); // same order as data.platforms[].versions[]
  const out = {};
  let i = 0;
  for (const p of data.platforms) {
    const latest = `/${p.key}/${pages[i].version}/`;
    for (const v of p.versions) {
      const to = `/${pages[i++].version}`;
      const major = String(v.latest.v).split('.')[0];
      // 2.0 slugs: macOS by name ("goldengate"), the others by platform + major ("ios27")
      const old = p.key === 'macos' ? v.name.replace(/\s*\d+$/, '').replace(/\s+/g, '').toLowerCase() : `${p.key}${major}`;
      out[`/${p.key}/${old}`] = `/${p.key}${to}/`;
      // name-based macOS URLs from the 3.0 preview (/macos/golden-gate-27/)
      if (p.key === 'macos') out[`/macos/${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`] = `/${p.key}${to}/`;
    }
    // 2.0 pages for versions the feed no longer lists go to the platform's latest page
    for (const old of { ios: ['ios17'], tvos: ['tvos18', 'tvos17'], watchos: ['watchos11'] }[p.key] ?? []) {
      out[`/${p.key}/${old}`] ??= latest;
    }
  }
  const macLatest = `/macos/${pages.find(x => x.platform === 'macos').version}/`;
  Object.assign(out, {
    '/cve-search': '/cves/', '/cve-details': '/cves/',
    '/model-identifier': '/devices/',
    '/getting-started': '/start/', '/use-cases': '/start/', '/how-it-works': '/feed/', '/scheduled-process': '/feed/',
    '/macos-installer-info': macLatest, '/release-timeline': macLatest, '/release-deferrals': macLatest,
    '/beta-releases': '/', '/signed-versions': '/', '/essential-resources': '/', '/team': '/', '/community': '/',
  });
  return out;
}

// Static site: every platform/version page is pre-rendered at build time.
export default defineConfig({
  // absolute URLs in robots.txt, sitemap.xml and llms.txt; production sets SITE_URL=https://sofa.macadmins.io
  site: process.env.SITE_URL || 'https://sofa-beta.macadmin.me',
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
  redirects: legacyRedirects(),
  // plain code blocks, styled by the site theme (follows Cobalt/Amethyst, light/dark)
  markdown: { syntaxHighlight: false },
});
