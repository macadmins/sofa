// /llms.txt: a short guide for AI agents (llmstxt.org format). Platforms and feed URLs
// come from the data, so it stays current with every build.
import { loadData } from '../lib/data.js';

const FEED = 'https://sofafeed.macadmins.io';

export function GET({ site }: { site: URL }) {
  const base = site.href.replace(/\/$/, '');
  const data = loadData();
  const feeds = data.platforms
    .map(p => `- [${p.label} feed](${FEED}/v2/${p.key}_data_feed.json): every release of ${p.label} still listed, with builds, CVEs and actively exploited CVEs`)
    .join('\n');
  const body = `# SOFA

> SOFA (Simple Organized Feed for Apple Software Updates) tracks every Apple software update: versions, builds, CVEs and actively exploited vulnerabilities for ${data.platforms.map(p => p.label).join(', ')}. Read the JSON feed rather than the web pages: it has the same data, updated several times a day.

Send a User-Agent that names your tool, and use ETag or v2/index.json to download a feed only when it changed.

## Feeds

- [Summary](${FEED}/v2/summary.json): latest release per platform and major version, actively exploited CVEs and betas, in one small file
- [Index](${FEED}/v2/index.json): every feed with a content hash and the time it last changed
${feeds}
- [RSS](${FEED}/v1/rss_feed.xml): new releases, betas, XProtect updates and exploited CVEs

## Examples (curl and jq)

Latest macOS version:

    curl -s -A "my-tool/1.0" ${FEED}/v2/macos_data_feed.json | jq -r '.OSVersions[0].Latest.ProductVersion'

Latest release of every macOS major version still listed:

    curl -s -A "my-tool/1.0" ${FEED}/v2/macos_data_feed.json | jq -r '.OSVersions[] | "\\(.OSVersion): \\(.Latest.ProductVersion)"'

Actively exploited CVEs fixed by the newest release:

    curl -s -A "my-tool/1.0" ${FEED}/v2/macos_data_feed.json | jq -r '.OSVersions[0].SecurityReleases[0].ActivelyExploitedCVEs | join(", ")'

## Docs

- [Using the feed](${base}/feed/): URLs, schemas and more examples
- [Source and schemas](https://github.com/macadmins/sofa): feeds are built in the open by Mac Admins Open Source
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
