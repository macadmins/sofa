---
layout: ../layouts/Doc.astro
title: Privacy
page: privacy
description: "SOFA sets no cookies and tracks nothing. Your theme and deferral settings stay in your browser."
---

# Privacy

**Nothing is tracked.** This site sets no cookies and has no analytics, ads, or
third-party scripts or fonts. Every file it loads comes from this site, except the
tour and explainer videos, which come from `sofa-media.macadmins.io`: SOFA's own
media storage, also on Cloudflare, with no cookies or tracking either.

## Your settings stay in your browser

Your theme (Cobalt or Amethyst, light or dark), *Your deferral*, and banners you
dismissed are saved in your browser's local storage (`sofa-proto` and
`sofa-notification-…`). They never leave your device and aren't sent to anyone.
To reset them, clear this site's data in your browser settings.

## Hosting

The site is served by Cloudflare. Like any web host, it handles your IP address to
deliver the pages. Your browser may send Cloudflare a report if a page fails to
load; normal visits aren't reported. *Feed health* on the front page shows request
counts in total, never individual visitors.

## Links to other sites

Links to Apple, NVD, CVE.org, CISA, Cloudflare Radar and GitHub open those sites
under their own privacy policies. Nothing loads from them until you click.

## Using the feed

The JSON feeds need no account or API key. Tools that fetch them should send a
**User-Agent** naming the tool, like `my-compliance-check/1.2`. It identifies the
software, not you, so keep names and email addresses out of it.
See [Using the feed](/feed/).
