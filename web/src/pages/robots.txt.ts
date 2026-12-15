// /robots.txt: allow everything, and point scripts and agents at the feed instead of the pages.
export function GET({ site }: { site: URL }) {
  const base = site.href.replace(/\/$/, '');
  const body = `# SOFA: Apple software updates, versions, builds and CVEs.
# Scripts and agents: read the JSON feed, not these pages.
#   Latest per platform:  https://sofafeed.macadmins.io/v2/summary.json
#   What changed:         https://sofafeed.macadmins.io/v2/index.json
#   How to use the feed:  ${base}/llms.txt

User-agent: *
Content-Signal: search=yes, ai-input=yes
Allow: /

Sitemap: ${base}/sitemap.xml
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
