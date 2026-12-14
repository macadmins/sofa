# SOFA site pages and Markdown

The site in `web/` is built with Astro. Platform and version pages are generated from the
feeds and have no Markdown files (see [os_maintenance.md](os_maintenance.md)). Markdown is
only used for prose pages.

## Where pages come from

| Page | Source |
|---|---|
| `/` overview | `web/src/pages/index.astro`, rendered by `web/src/lib/sofa.js` |
| `/<platform>/<major>/` version pages | `web/src/pages/[platform]/[version]/index.astro`, one per feed version |
| `/cves/` CVE search | `web/src/pages/cves/`, `web/src/lib/cves.js` ([cve-detailed-info.md](cve-detailed-info.md)) |
| `/devices/` device lookup | `web/src/pages/devices/`, `web/src/lib/devices.js` |
| `/updates/` macOS update planner | `web/src/pages/updates/`, `web/src/lib/updates.js` |
| `/start/` tour | `web/src/pages/start.astro`, clips in `web/public/videos/` |
| `/feed/`, `/privacy/` | Markdown: `web/src/pages/feed.md`, `web/src/pages/privacy.md` |
| 404 | `web/src/pages/404.astro` |

## A Markdown page

```markdown
---
layout: ../layouts/Doc.astro
title: Using the feed
page: feed
description: "One or two sentences for search results and link previews."
---

# Using the SOFA feed

Text, lists, tables and links as usual.
```

- `title`: the browser tab and link-preview title (" · SOFA" is added).
- `page`: marks the page; use the file name.
- `description`: shown in search results and link previews.
- Code blocks get a Copy button automatically.
- Link to site pages with paths (`/cves/`) and to the feed with full URLs.

New Markdown pages go in `web/src/pages/`; the file name is the URL (`about.md` becomes
`/about/`).

## The 2.0 components

The VitePress components are gone. Their content is on the generated pages:

| 2.0 component | Now |
|---|---|
| LatestFeatures | version page: latest release, builds, devices, deferral dates, What's new links |
| SecurityInfo | version page: security history with CVEs and KEV markers |
| BetaFeatures | front page: In beta |
| CveSearch, CveDetails | `/cves/` |
| Model identifier | `/devices/` |

Old 2.0 URLs redirect to their new pages (`web/astro.config.mjs`).
