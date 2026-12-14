# AGENTS.md

Guidance for coding agents working in this repository.

## What lives here

SOFA (Simple Organized Feed for Apple Software Updates): a pipeline that builds JSON feeds
of Apple OS releases, CVEs and actively exploited vulnerabilities, and the website at
sofa.macadmins.io that shows them.

| Path | What | Edit? |
|---|---|---|
| `v1/`, `v2/` | the published feeds | **never by hand**: built by the pipeline |
| `data/resources/` | pipeline outputs (GDMF, CVEs, KEV, betas, metrics, links…) | **never by hand** |
| `config/` | pipeline settings, `essential_links.toml`, model overrides | yes |
| `scripts/` | pipeline (`sofa_pipeline.py`) and helpers | yes |
| `bin/` | downloaded `sofa-*` tools, not committed | no |
| `web/` | the website (Astro) | yes |
| `tool-scripts/` | Jamf, swiftDialog and Google Sheets examples; linked by GitHub path | keep paths stable |
| `docs/` | maintainer docs | yes |

To change data, change the pipeline or `config/`, never `v1/`, `v2/` or `data/resources/`.

## Feed contract

- The v2 feeds are a public API used by MDMs and scripts. Add fields freely; renaming or
  removing one is a breaking change and needs an entry in `v2/schema_changelog.json`.
- v1 is frozen: `tool-scripts/` and many existing scripts read it.
- Feeds are published at `https://sofafeed.macadmins.io/v1/` and `/v2/` (workflows 02 and
  03) and served on the website at `/v1/`, `/v2/` and `/resources/`.

## Website

- Every page is built from `web/public/data.json`, which `web/scripts/build-data.mjs`
  writes from this repo's feeds. It is generated: do not commit it.
- Version pages are generated per feed version; there are no per-version page files. See
  `docs/os_maintenance.md` and `docs/markdown-formatting-guide.md`.
- Values from the feeds are text, never markup: escape them (`esc()` in `web/src/lib/sofa.js`).
- Cloudflare Workers Builds deploys `web/` (Worker `sofa-20-web`) on every push to main.

## Workflows

`.github/workflows/` runs the pipeline (01), uploads feeds (02, 03), purges the cache (04),
pulls metrics (05), enriches CVEs (06) and updates CSAF (07). Their commits to main trigger
the website build; none of them builds the site.
