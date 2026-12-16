---
layout: ../layouts/Doc.astro
title: Using the feed
page: feed
description: "SOFA's JSON feed for scripts and tools: feed URLs for every Apple platform, schemas, and curl and jq examples."
---

# Using the SOFA feed

SOFA publishes a machine-readable JSON feed for every Apple platform. MDM scripts,
Nudge, osquery and compliance checks read it to answer one question: *is this device
on the latest release, and how urgent is the update?* This page has the URLs, what's
in a feed, and how to fetch it politely.

## Feed URLs

All feeds live under **`https://sofafeed.macadmins.io/`**. Use **v2** for anything new;
v1 stays online for existing scripts, for macOS and iOS only.

| Platform | v2 (current) | v1 (legacy) |
|---|---|---|
| macOS | `v2/macos_data_feed.json` | `v1/macos_data_feed.json` |
| iOS & iPadOS | `v2/ios_data_feed.json` | `v1/ios_data_feed.json` |
| Safari | `v2/safari_data_feed.json` | – |
| tvOS | `v2/tvos_data_feed.json` | – |
| watchOS | `v2/watchos_data_feed.json` | – |
| visionOS | `v2/visionos_data_feed.json` | – |

Two smaller files help when you don't need a whole platform feed:

- **`v2/summary.json`**: the latest release per platform and major version, exploited
  CVEs and betas, in one small file.
- **`v2/index.json`**: every feed with a content hash and the time it last changed.
  Poll this to find out *whether* anything changed before downloading a feed.

Prefer RSS? `https://sofafeed.macadmins.io/v1/rss_feed.xml` lists new releases, betas,
XProtect updates and exploited CVEs.

## Fetch it politely

SOFA is free and community-run, served from a cache. A few habits keep it that way:

- **Send a User-Agent** that names your tool, so the maintainers can see what's using
  the feed: `-A "my-compliance-check/1.2"`. It identifies the software, not you:
  no account or key is needed, so keep names and email addresses out of it
  ([privacy](/privacy/)).
- **Use the ETag.** Feeds carry an `ETag` and `Cache-Control: max-age=14400` (4 hours).
  Send the ETag back in `If-None-Match` and you get a tiny `304 Not Modified` when
  nothing changed.
- **Poll every few hours, not every minute.** The pipeline runs every 6 hours and more
  often on weekday evenings (UTC) when Apple usually ships. Nudge, for example, checks
  once a day by default.

## What's in a v2 feed

| Key | What it holds |
|---|---|
| `OSVersions[]` | One entry per major version, newest first: `Latest`, all `SecurityReleases`, and supported models |
| `OSVersions[].Latest` | `ProductVersion`, `Build`, `AllBuilds`, `ReleaseDate`, `ExpirationDate` (the latest date a deferral can hold this release back), `SecurityInfo` and the Apple advisory |
| `SecurityReleases[]` | Every release with its `CVEs`, `ActivelyExploitedCVEs`, `UniqueCVEsCount` and `DaysSincePreviousRelease` |
| `Models` / `Devices` | Model identifiers and board IDs with their names |
| `XProtectPlistConfigData`, `XProtectPayloads` | Current XProtect versions (macOS) |
| `InstallationApps` | macOS installers (UMA) and the latest IPSW |
| `ProductKeys` | `MSU_UPDATE_…` keys for `AutoInstallProductKeys` (install tonight) and the legacy MDM `ScheduleOSUpdate` command (macOS) |
| `UpdateHash`, `LastCheck` | Change detection and freshness |

The JSON Schema for each feed is in the repository under
[`v2/`](https://github.com/macadmins/sofa/tree/main/v2) (for example
`macos_data_feed.schema.json`), and `schema_changelog.json` records schema changes.

## Examples

Latest macOS version:

```bash
curl -s -A "my-tool/1.0" https://sofafeed.macadmins.io/v2/macos_data_feed.json \
  | jq -r '.OSVersions[0].Latest.ProductVersion'
```

Latest release of every macOS major version still listed:

```bash
curl -s -A "my-tool/1.0" https://sofafeed.macadmins.io/v2/macos_data_feed.json \
  | jq -r '.OSVersions[] | "\(.OSVersion): \(.Latest.ProductVersion)"'
```

Actively exploited CVEs fixed by the newest release:

```bash
curl -s -A "my-tool/1.0" https://sofafeed.macadmins.io/v2/macos_data_feed.json \
  | jq -r '.OSVersions[0].SecurityReleases[0].ActivelyExploitedCVEs | join(", ")'
```

Download only when the feed changed:

```bash
curl -s -A "my-tool/1.0" --etag-compare etag.txt --etag-save etag.txt \
  -o macos_data_feed.json https://sofafeed.macadmins.io/v2/macos_data_feed.json
```

## Tools that already use it

- **[Nudge](https://github.com/macadmins/nudge/wiki/v2.0-features)** reads the feed to
  decide when to remind users to update, and flags devices that can't run the latest macOS.
- **[MacAdmins osquery extension](https://github.com/macadmins/osquery-extension)** adds
  `sofa_info` and `sofa_unpatched_cves` tables to find unpatched and exploited CVEs across a fleet.
- **Jamf Pro extension attributes** and more scripts are in the repository's
  [`tool-scripts`](https://github.com/macadmins/sofa/tree/main/tool-scripts) folder.

Questions or ideas? Open an [issue on GitHub](https://github.com/macadmins/sofa/issues)
or ask in **#macadmins-opensource** on the MacAdmins Slack.
