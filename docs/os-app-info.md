# Platform and Version Pages

The site has one page for each version of each platform the feeds list, such as `/macos/26/`,
`/ios/18/` or `/safari/26/`. Nobody writes these pages by hand. `pnpm build` turns the feeds into
`web/public/data.json`, and Astro renders every version page from that file. A new major release
gets its own page on the next build.

## Where the pages come from

| Part | File | What it does |
|---|---|---|
| Data | `web/scripts/build-data.mjs` | Reads `v2/*_data_feed.json` and `data/resources/` (GDMF, version links, betas, notifications, metrics) and writes `web/public/data.json` |
| Routes | `web/src/pages/[platform]/[version]/index.astro` | One page per platform version, from `pagePaths()` |
| Platform index | `web/src/pages/[platform]/index.astro` | `/macos/` and the others redirect to the platform's latest version |
| Rendering | `web/src/lib/sofa.js` | `ssr()` renders the page at build time. In the browser, `boot()` fetches `/data.json` again, so the page is current even before the next build |
| Layout | `web/src/layouts/Base.astro` | Header, navigation, theme, link-preview text |

## Platforms and URLs

| Platform | Key | Version URL | Feed |
|---|---|---|---|
| macOS | `macos` | `/macos/26/` | `/v2/macos_data_feed.json` |
| iOS and iPadOS | `ios` | `/ios/18/` | `/v2/ios_data_feed.json` |
| Safari | `safari` | `/safari/26/` | `/v2/safari_data_feed.json` |
| tvOS | `tvos` | `/tvos/26/` | `/v2/tvos_data_feed.json` |
| watchOS | `watchos` | `/watchos/26/` | `/v2/watchos_data_feed.json` |
| visionOS | `visionos` | `/visionos/26/` | `/v2/visionos_data_feed.json` |

The URL slug is the number at the end of the version's name ("Tahoe 26" becomes `26`). Which
versions exist depends on the feed, not on this table.

## What a version page shows

- **Readout**: the latest release with its builds, release date, CVEs fixed and actively exploited
  CVEs (red when Apple's advisory says so, orange when only CISA's KEV catalog lists them, as with
  many third-party components; the same colours mark them everywhere), the release's age and
  when deferred devices will see it, the Apple security advisory, and Apple's "What's new"
  articles (from `data/resources/version_links.json`).
- **Deferral**: dates for 14, 30, 60 and 90 days, plus a deferral of the reader's own choosing.
  Safari and watchOS have no deferral section, because Apple's software update declaration does
  not cover them.
- **Security history**: every release of the version, with its CVEs, filters (All, Exploited, With
  CVEs) and a search. A click on a CVE opens its details, with CISA KEV dates when present.
- **Supported devices**: the models that can run the version, by family, from the feed. Safari has
  none.
- **MDM product keys** for the `ScheduleOSUpdate` command, with a link to the update planner.
- **Feed**: the platform's feed URL, its last check and hash.
- **macOS only**: XProtect versions and installer downloads (installer apps and IPSW).

## Old URLs

The 2.0 site used other paths: `/macos/sequoia`, `/ios/ios18`, `/safari/safari18`. `legacyRedirects()`
in `web/astro.config.mjs` builds redirects for these from the same data, so old bookmarks and links
in `notifications.json` keep working. 2.0 pages for versions the feed no longer lists go to the
platform's latest page.

## Changing a page

- **Content or layout**: `detailHTML()` in `web/src/lib/sofa.js`. The same code runs at build time
  and in the browser, so check both: `pnpm build`, then `pnpm preview`.
- **"What's new" links**: `config/essential_links.toml` (see `os_maintenance.md`).
- **A new platform**: it needs a feed in `v2/` and an entry in `PLATFORMS` in
  `web/scripts/build-data.mjs`. The pages and redirects follow from the data.

---
Last updated: 2026-12-15
