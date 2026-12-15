// /sitemap.xml: every page the build makes, from the same page list as the routes.
import { loadData } from '../lib/data.js';
import { pagePaths } from '../lib/sofa.js';

const STATIC = ['/', '/start/', '/updates/', '/cves/', '/devices/', '/feed/', '/privacy/'];

export function GET({ site }: { site: URL }) {
  const base = site.href.replace(/\/$/, '');
  const pages = [...STATIC, ...pagePaths(loadData()).map(p => `/${p.platform}/${p.version}/`)];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(u => `  <url><loc>${base}${u}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
