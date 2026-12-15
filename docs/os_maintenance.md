# SOFA OS version maintenance

The website builds its pages from the feeds. There are no page files per OS version:
when the pipeline publishes a version, the site has a page for it.

## When Apple ships a new major (for example macOS 28, iOS 28)

1. **Pipeline:** follow the usual pipeline steps ([build-pipeline.md](build-pipeline.md))
   so the version appears in `v2/<platform>_data_feed.json` under `OSVersions`.
2. **Website:** nothing to do. On the next build (every commit to main triggers one),
   the site creates:
   - the version page `/<platform>/<major>/` (for example `/macos/28/`), named after the
     feed's `OSVersion` ("Golden Gate 27");
   - its tab in the version bar and its row on the front page;
   - its entries in the device lookup, the update planner (macOS) and `sitemap.xml`.
3. **What's new links:** add a `[<platform>.<major>]` table to `config/essential_links.toml`
   (`enterprise`, `updates`, `compatibility`, `release_notes`, `security`, `about`; `_ipados`
   for a separate iPadOS article). The pipeline's `transform_links` stage writes
   `data/resources/version_links.json`, which the version page reads.
4. **Check:** build locally (below) and open the new page, the front page and, for macOS,
   `/updates/`.

## When a major leaves the feed

Its page goes away on the next build. Old 2.0 URLs redirect for every version the feed
lists. For one it no longer lists, add the 2.0 slug to the "no longer listed" map in
`web/astro.config.mjs` (for example `ios: ['ios17']`), so the URL lands on the platform's
latest page instead of the 404 page.

## Betas

The front page's "In beta" section comes from `data/resources/apple_beta_feed.json`.
There is nothing to maintain on the site.

## Labels the site sets by itself

| Label | Rule |
|---|---|
| Latest, Recommended | the newest major in the feed |
| Older major release | every other major the feed lists |
| Installable until, 90+ days | from GDMF (`data/resources/gdmf_cached.json`): the newest release of a line rolls ("90+ days"), a replaced one shows its fixed date |
| KEV | the release fixes a CVE in CISA's Known Exploited Vulnerabilities catalog |

## Build and check locally

```bash
cd web
pnpm install
pnpm build      # builds public/data.json from ../v2 and ../data/resources, then the site
pnpm preview    # serves dist/ on http://localhost:4321
```

## Troubleshooting

| Symptom | Where to look |
|---|---|
| A version has no page | `OSVersions` in the platform's v2 feed |
| No What's new links | `config/essential_links.toml`, then `data/resources/version_links.json` |
| A device shows only its identifier | the feed's `Devices` map (marketing names) |
| No "installable until" dates | `data/resources/gdmf_cached.json` |
| The build stops at the data step | the message from `web/scripts/build-data.mjs`: it refuses to replace data with an older or much smaller feed (`--force` overrides) |
