#!/usr/bin/env node
// Build public/data.json for the SOFA site: the one file every page is built from.
//
// It reads the six SOFA v2 feeds plus GDMF, betas, What's new links, notifications and
// metrics (about 2 MB in many shapes) and writes one compact data.json (about 0.5 MB)
// shaped for the pages: short keys, GDMF per-build devices and "installable until" dates,
// MDM product keys, CVE details, What's new links, betas and banners.
//
//   node scripts/build-data.mjs --repo ..        build from a macadmins/sofa checkout (the site build)
//   node scripts/build-data.mjs                  download the published feeds instead
//   node scripts/build-data.mjs --from DIR       read <key>.json and <extra>.json files from DIR
//   node scripts/build-data.mjs --dry-run        report only, write nothing
//   node scripts/build-data.mjs --force          write even if the safety check fails
//   node scripts/build-data.mjs --out FILE       write somewhere else (default public/data.json)
//
// --repo reads v2/ and data/resources/ (read only). Only the GitHub star count is fetched
// online; offline, the previous value is kept (or the count is left out).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', 'public', 'data.json');
// optional local banners in notifications.json format, merged over the upstream ones
const LOCAL_NOTICES = path.join(HERE, '..', 'notifications.local.json');

const FEED_URL = key => `https://sofafeed.macadmins.io/v2/${key}_data_feed.json`;
const EXTRAS = {
  beta: 'https://sofa.macadmins.io/resources/apple_beta_feed.json',
  metrics: 'https://sofa.macadmins.io/resources/metrics.json',
  notifications: 'https://sofa.macadmins.io/resources/notifications.json',
  github: 'https://api.github.com/repos/macadmins/sofa',
  gdmf: 'https://sofa.macadmins.io/resources/gdmf_cached.json',
  links: 'https://sofa.macadmins.io/resources/essential_links.json',
};
// --repo: where each input lives inside a macadmins/sofa checkout
const REPO_FEED = key => `v2/${key}_data_feed.json`;
const REPO_EXTRAS = {
  beta: 'data/resources/apple_beta_feed.json',
  metrics: 'data/resources/metrics.json',
  notifications: 'data/resources/notifications.json',
  gdmf: 'data/resources/gdmf_cached.json',
  links: 'data/resources/version_links.json',
};
const PLATFORMS = [['macos', 'macOS'], ['ios', 'iOS & iPadOS'], ['safari', 'Safari'], ['tvos', 'tvOS'], ['watchos', 'watchOS'], ['visionos', 'visionOS']];
// Apple's per-version "What's new" articles from SOFA's essential_links.json
const WHATS_NEW = ["What's new for enterprise", "What's new in the updates"];
const LINK_SECTION = { macos: 'macOS', ios: 'iOS', tvos: 'tvOS', watchos: 'watchOS', visionos: 'visionOS' };
const UA = { 'User-Agent': 'sofa-site-build' };

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const get = (o, k, dflt = null) => (isObj(o) && k in o ? o[k] : dflt);
const truthy = x => !(x === null || x === undefined || x === false || x === 0 || x === '' || (Array.isArray(x) && !x.length) || (isObj(x) && !Object.keys(x).length));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const say = (...a) => console.log(...a);
const warn = (...a) => console.error(...a);

// ---- reading -----------------------------------------------------------------------
let REPO = null;
let SOURCE = null;
const readJSON = p => JSON.parse(fs.readFileSync(p, 'utf8'));

async function download(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function loadFeed(key) {
  if (REPO) return readJSON(path.join(REPO, REPO_FEED(key)));
  if (SOURCE) return readJSON(path.join(SOURCE, `${key}.json`));
  return download(FEED_URL(key));
}

// optional inputs: null when unavailable (the caller keeps old data)
async function loadExtra(name) {
  try {
    if (REPO && name in REPO_EXTRAS) {
      const p = path.join(REPO, REPO_EXTRAS[name]);
      return fs.existsSync(p) ? readJSON(p) : null;
    }
    if (SOURCE) {
      const p = path.join(SOURCE, `${name}.json`);
      return fs.existsSync(p) ? readJSON(p) : null;
    }
    return await download(EXTRAS[name]);
  } catch (e) {
    warn(`note: ${name} unavailable (${e.message}); keeping previous`);
    return null;
  }
}

// ---- small helpers ------------------------------------------------------------------
// drop empty values (null, "", [], false and 0), like the 2.0 helpers did
function compact(d) {
  return Object.fromEntries(Object.entries(d).filter(([, v]) => !(v === null || v === undefined || v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length))));
}

// numbers the page prints must be whole; anything else is dropped
function asInt(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return Number.isFinite(value) ? Math.trunc(value) : null;
  if (typeof value === 'string' && /^\s*[+-]?\d+\s*$/.test(value)) return parseInt(value, 10);
  return null;
}

// keep only https:// URLs from upstream data
const https = url => (typeof url === 'string' && url.startsWith('https://') ? url : null);
const str = x => (x === null || x === undefined ? '' : String(x));

// ---- notices (SOFA's notifications.json, same fields as the 2.0 banner) ---------------
const escapeHTML = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const ALLOWED_TAG = /&lt;(\/?)(strong|b|em|i)&gt;|&lt;br\s*\/?&gt;/gi;
// escape a banner message, then restore only <strong>, <b>, <em>, <i> and <br>
const noticeHTML = text => escapeHTML(str(text || '')).replace(ALLOWED_TAG, (_, slash, tag) => `<${slash || ''}${(tag || 'br').toLowerCase()}>`);
const SITE_PATH = /^\/(?!\/)[A-Za-z0-9/_.~%#?=&-]*$/;
// https links as they are; site paths ("/macos/goldengate") stay relative
const noticeLink = url => (typeof url === 'string' && SITE_PATH.test(url) ? url : https(url));

function notices(feed) {
  const out = [];
  for (const n of get(feed, 'notifications') || []) {
    if (!isObj(n) || !truthy(n.id) || !truthy(n.message)) continue;
    out.push(compact({
      id: String(n.id),
      msg: noticeHTML(n.message),
      link: noticeLink(n.link),
      lt: str(n.linkText || '') || null,
      exp: str(n.expiresAt || '') || null,
      pri: asInt(n.priority) || 0,
      once: !!n.showOnce,
      dt: str(n.dismissText || '') || null,
    }));
  }
  return out;
}

// add notices from notifications.local.json; a local id replaces the upstream one
function mergeLocalNotices(upstream, file = LOCAL_NOTICES) {
  if (!fs.existsSync(file)) return upstream;
  let local;
  try { local = notices(readJSON(file)); } catch (e) {
    warn(`note: ${path.basename(file)} unreadable (${e.message}); ignoring it`);
    return upstream;
  }
  const ids = new Set(local.map(n => n.id));
  return [...upstream.filter(n => !ids.has(n.id)), ...local];
}

// ---- betas, metrics, What's new -----------------------------------------------------
function betas(feed) {
  const items = [...(get(feed, 'items') || [])].sort((a, b) => cmp(get(b, 'released') || '', get(a, 'released') || ''));
  const item = i => compact({ t: get(i, 'title'), p: get(i, 'platform'), v: get(i, 'version'), b: get(i, 'build'), d: get(i, 'released'), u: https(get(i, 'release_notes_url')) });
  const latest = new Map();
  for (const i of items) if (!latest.has(get(i, 'platform'))) latest.set(get(i, 'platform'), i);
  return { created: get(feed, 'created_at'), latest: [...latest.values()].map(item), recent: items.slice(0, 21).map(item) };
}

function metrics(m) {
  const vol = m.volume.metrics;
  const daily = [...(m.trend.daily || [])].sort((a, b) => cmp(a.date, b.date));
  return {
    updated: get(m, 'timestamp'),
    start: m.periods.volume.start.slice(0, 10),
    end: m.periods.volume.end.slice(0, 10),
    requests: asInt(vol.totalRequests.value),
    cached: asInt(vol.cachedRequests.value),
    bytes: asInt(vol.bandwidth.bytes),
    ratio: Number(vol.cacheRatio.value),
    daily_avg: asInt(m.volume.calculated.dailyAverage.requests),
    daily: daily.map(x => ({ d: x.date, r: asInt(x.requests) })),
  };
}

// short label: "What's new for enterprise" plus (iOS)/(iPadOS) when Apple splits them
function whatsNewLabel(title) {
  const base = WHATS_NEW.find(w => title.startsWith(w));
  if (!title.includes('iOS/iPadOS')) {
    if (title.includes('iPadOS')) return `${base} (iPadOS)`;
    if (`${title} `.includes(' iOS ')) return `${base} (iOS)`;
  }
  return base;
}

// attach v.wn = [{t, u}] to versions that have Apple "What's new" articles
// version_links.json (config/essential_links.toml): {platform: {major: {enterprise, updates, …}}}
const WN_TYPES = [['enterprise', "What's new for enterprise"], ['enterprise_ipados', "What's new for enterprise (iPadOS)"], ['updates', "What's new in the updates"]];
const isVersionLinks = feed => isObj(feed) && Object.keys(LINK_SECTION).some(k => k in feed);
function whatsNewByVersion(feed, data) {
  let n = 0;
  for (const p of data.platforms) {
    const rows = get(feed, p.key);
    if (!isObj(rows)) continue;
    for (const v of p.versions) {
      const row = get(rows, String(get(v.latest, 'v') || '').split('.')[0]);
      if (!isObj(row)) continue;
      const split = typeof row.enterprise_ipados === 'string';
      const wn = WN_TYPES
        .filter(([k]) => typeof row[k] === 'string' && row[k].startsWith('https://support.apple.com/'))
        .map(([k, t]) => ({ t: k === 'enterprise' && split ? `${t} (iOS)` : t, u: row[k] }));
      if (wn.length) { v.wn = wn; n++; }
    }
  }
  return n;
}

// essential_links.json, the older layout (titles as keys); still what the published file uses
function whatsNew(feed, data) {
  let n = 0;
  for (const p of data.platforms) {
    const section = get(feed, LINK_SECTION[p.key] || '');
    const versions = isObj(section) ? get(section, 'versions') : null;
    if (!isObj(versions)) continue;
    for (const v of p.versions) {
      // macOS is keyed by name ("Golden Gate"), the rest by label ("iOS 27")
      let links = get(versions, v.name);
      if (!truthy(links)) links = (p.key === 'macos' ? Object.entries(versions).find(([k]) => v.name.startsWith(`${k} `))?.[1] : null) ?? null;
      if (!isObj(links)) continue;
      const wn = Object.entries(links)
        .filter(([t, u]) => typeof u === 'string' && u.startsWith('https://support.apple.com/') && WHATS_NEW.some(w => t.startsWith(w)))
        .map(([t, u]) => ({ t: whatsNewLabel(t), u }));
      if (wn.length) { v.wn = wn; n++; }
    }
  }
  return n;
}

// ---- releases ---------------------------------------------------------------------
// CVEs of a release that Apple's advisory says may have been actively exploited.
// ActivelyExploitedCVEs follows CISA's KEV catalog, which also lists third-party flaws
// Apple never flagged; the site marks the two differently.
function appleExploited(r) {
  return Object.entries(get(r, 'CVEs') || {})
    .filter(([, c]) => c && typeof c === 'object' && !Array.isArray(c) && truthy(c.AppleExploitationNotes))
    .map(([cid]) => cid);
}

// Compact release; with refs, also keep device lists (latest releases only). With small,
// keep the device lists of builds narrower than the release's widest build
// (hardware-specific builds), so every release can name the devices they are for.
// A release newer than the feed's Latest: a different version, released later.
function newerThanLatest(r, latest) {
  return get(r, 'ProductVersion') !== get(latest, 'ProductVersion')
    && (get(r, 'ReleaseDate') || '').slice(0, 10) > (get(latest, 'ReleaseDate') || '').slice(0, 10);
}

function release(r, used, { refs = null, small = null } = {}) {
  const summary = get(r, 'UpdateSummary') || {};
  const ids = Object.keys(get(r, 'CVEs') || {}).sort();
  for (const i of ids) used.add(i);
  const out = {
    n: get(r, 'UpdateName'),
    v: get(r, 'ProductVersion'),
    d: (get(r, 'ReleaseDate') || '').slice(0, 10),
    b: truthy(get(r, 'AllBuilds')) ? r.AllBuilds : (truthy(get(r, 'Build')) ? [r.Build] : []),
    c: ids,
    // Apple's flag counts too, before CISA adds the CVE to KEV
    x: [...new Set([...(get(r, 'ActivelyExploitedCVEs') || []), ...appleExploited(r)])],
    k: asInt('UniqueCVEsCount' in r ? r.UniqueCVEsCount : ids.length),
    g: asInt(get(r, 'DaysSincePreviousRelease')),
    p: get(summary, 'Priority'),
    s: get(summary, 'Summary'),
    r: get(summary, 'Recommendation'),
    u: https(get(r, 'SecurityInfo')),
    t: get(r, 'SecurityInfoContext'),
  };
  const builds = truthy(get(r, 'Builds')) ? r.Builds : null;
  if (refs && builds) {
    out.bdl = Object.fromEntries(builds.map(b => [b.Build, get(b, 'SupportedDevices') || []]));
    for (const list of Object.values(out.bdl)) for (const d of list) refs.add(d);
  }
  if (refs && truthy(get(r, 'SupportedDevices')) && (!('bdl' in out) || truthy(get(r, '_gdmf')))) {
    out.dvl = [...r.SupportedDevices];
    for (const d of out.dvl) refs.add(d);
  }
  if (builds) {
    out.bd = Object.fromEntries(builds.map(b => [b.Build, (get(b, 'SupportedDevices') || []).length]));
    if (small && Object.keys(out.bd).length > 1) {
      const top = Math.max(...Object.values(out.bd));
      const narrow = Object.fromEntries(builds.filter(b => { const n = (get(b, 'SupportedDevices') || []).length; return n > 0 && n < top; }).map(b => [b.Build, get(b, 'SupportedDevices') || []]));
      if (Object.keys(narrow).length) {
        out.bds = narrow;
        for (const list of Object.values(narrow)) for (const d of list) small.add(d);
      }
    }
  } else if (truthy(get(r, 'SupportedDevices'))) {
    out.dv = r.SupportedDevices.length;
  }
  // keep a 0 CVE count and a 0-day gap: only drop truly empty values
  return Object.fromEntries(Object.entries(out).filter(([, v]) => !(v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length))));
}

function cveDetail(c) {
  const apple = get(c, 'Apple') || {}, kev = get(c, 'KEV') || {};
  return compact({
    m: get(apple, 'Component'),
    i: get(apple, 'Impact'),
    e: get(c, 'Exploited'),
    de: get(apple, 'Description'),
    kp: [get(kev, 'VendorProject'), get(kev, 'Product')].filter(truthy).join(' '),
    ka: get(kev, 'DateAdded'),
    kd: get(kev, 'DueDate'),
  });
}

const PRODUCT_KEY = /^MSU_UPDATE_[0-9A-Za-z]+_(patch|full)_[0-9.]+_(minor|major|rsr)$/;
// MDM ScheduleOSUpdate product keys, by the major version a Mac starts from
function productKeys(pk) {
  if (!isObj(pk)) return {};
  const out = {};
  for (const [major, groups] of Object.entries(pk)) {
    if (!isObj(groups)) continue;
    const keys = Object.values(groups).filter(Array.isArray).flat().filter(k => typeof k === 'string' && PRODUCT_KEY.test(k));
    if (keys.length) out[String(major)] = keys;
  }
  return out;
}

function macosExtras(f) {
  const plist = f.XProtectPlistConfigData, payloads = f.XProtectPayloads, apps = f.InstallationApps;
  const uma = u => ({ t: u.Title, v: u.Version, b: u.Build, d: u.PostingDate.slice(0, 10), sz: asInt(get(u, 'Size')), u: https(u.URL) });
  const ipsw = apps.LatestMacIPSW;
  return {
    pk: productKeys(get(f, 'ProductKeys')),
    xp: {
      def: get(plist, 'com.apple.XProtect'),
      date: plist.ReleaseDate.slice(0, 10),
      fw: get(payloads, 'com.apple.XProtectFramework.XProtect'),
      ps: get(payloads, 'com.apple.XprotectFramework.PluginService'),
      pdate: payloads.ReleaseDate.slice(0, 10),
    },
    inst: {
      latest: uma(apps.LatestUMA),
      prev: apps.AllPreviousUMA.map(uma),
      ipsw: { v: ipsw.MacOSIPSWVersion, b: ipsw.MacOSIPSWBuild, u: https(ipsw.MacOSIPSWURL) },
    },
  };
}

// ---- GDMF ---------------------------------------------------------------------------
// FEED GAP (fix upstream in SOFA's feed build): macOS releases carry Builds[] with
// per-build SupportedDevices; iOS, tvOS, watchOS and visionOS releases only have
// AllBuilds plus one release-wide SupportedDevices list. Until the feed adds Builds[]
// for them, fill it from Apple's GDMF catalog (data/resources/gdmf_cached.json).
// GDMF only lists builds Apple currently offers, so older releases stay release-wide.
const ROLLING_DAYS = 90; // GDMF lead time for releases that are still the newest
const GDMF_PREFIX = { ios: ['iPhone', 'iPad', 'iPod'], tvos: ['AppleTV'], watchos: ['Watch'], visionos: ['RealityDevice'] };
const vb = (v, b) => `${v}\u0000${b}`;
const startsAny = (s, pre) => pre.some(p => s.startsWith(p));

// (version, build) -> device ids, merged across GDMF asset sets
function gdmfBuilds(gdmf) {
  const out = new Map();
  for (const sets of Object.values(get(gdmf, 'data') || {})) {
    if (!isObj(sets)) continue;
    for (const entries of Object.values(sets)) {
      for (const e of Array.isArray(entries) ? entries : []) {
        const v = get(e, 'ProductVersion'), b = get(e, 'Build'), d = get(e, 'SupportedDevices');
        if (truthy(v) && truthy(b) && Array.isArray(d)) {
          const k = vb(v, b);
          if (!out.has(k)) out.set(k, new Set());
          for (const x of d) if (typeof x === 'string') out.get(k).add(x);
        }
      }
    }
  }
  return out;
}

// add Builds[] from GDMF when the feed lacks it and GDMF covers every build
function fillBuilds(r, key, gb) {
  const builds = get(r, 'AllBuilds') || [];
  if (truthy(get(r, 'Builds')) || !(key in GDMF_PREFIX) || builds.length < 2) return r;
  const pre = GDMF_PREFIX[key];
  const lists = {};
  for (const b of builds) {
    const ids = [...(gb.get(vb(get(r, 'ProductVersion'), b)) || [])].filter(d => startsAny(d, pre)).sort();
    if (!ids.length) return r; // partial coverage would mislead; keep the release-wide list
    lists[b] = ids;
  }
  return { ...r, Builds: Object.entries(lists).map(([b, ids]) => ({ Build: b, SupportedDevices: ids })), _gdmf: true };
}

// (version, build) -> [[GDMF platform, ExpirationDate, devices]] from AssetSets,
// the releases Apple still offers and MDM can target
function gdmfOffers(gdmf) {
  const out = new Map();
  const sets = get(get(gdmf, 'data') || {}, 'AssetSets') || {};
  for (const [plat, entries] of isObj(sets) ? Object.entries(sets) : []) {
    for (const e of Array.isArray(entries) ? entries : []) {
      const v = get(e, 'ProductVersion'), b = get(e, 'Build'), x = get(e, 'ExpirationDate');
      if (truthy(v) && truthy(b) && typeof x === 'string') {
        const k = vb(v, b);
        if (!out.has(k)) out.set(k, []);
        out.get(k).push([plat, x, get(e, 'SupportedDevices') || []]);
      }
    }
  }
  return out;
}

// latest GDMF expiration over the release's builds; null when no longer offered
function offeredUntil(r, key, offers) {
  const builds = truthy(get(r, 'AllBuilds')) ? r.AllBuilds : (truthy(get(r, 'Build')) ? [r.Build] : []);
  const pre = GDMF_PREFIX[key] || null;
  const dates = [];
  for (const b of builds) {
    for (const [plat, x, devs] of offers.get(vb(get(r, 'ProductVersion'), b)) || []) {
      const ok = key === 'macos' ? plat === 'macOS' : plat !== 'macOS' && pre && devs.some(d => startsAny(String(d), pre));
      if (ok) dates.push(x);
    }
  }
  return dates.length ? dates.reduce((a, b) => (b > a ? b : a)).slice(0, 10) : null;
}

// whole days from today (local date) to an ISO date
function daysUntil(iso) {
  const [y, m, d] = iso.split('-').map(Number), t = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
}

// ---- build ---------------------------------------------------------------------------
function build(feeds, gdmf) {
  const gb = gdmfBuilds(gdmf), offers = gdmfOffers(gdmf);
  const cves = new Map(), used = new Set(), apple = new Set(), platforms = [];
  const rel = (r, key, { newest = true, ...kw } = {}) => {
    const out = release(fillBuilds(r, key, gb), used, kw);
    // "installable until": only when GDMF loaded, so a missing file never hides dates
    const til = offers.size && key !== 'safari' ? offeredUntil(r, key, offers) : null;
    if (til) {
      out.til = til;
      // GDMF keeps the newest release of each line at today + 90 days, moving daily; the date
      // only freezes once a newer release ships (checked against 447 days of archived
      // gdmf_cached.json). A replaced release is about to freeze even while GDMF still shows a
      // rolling date, so only the newest of a line is marked: the page says "90+ days".
      if (newest && daysUntil(til) >= ROLLING_DAYS - 1) out.roll = true;
    }
    return out;
  };
  for (const [key, label] of PLATFORMS) {
    const f = feeds[key];
    for (const [cid, c] of Object.entries(get(f, 'CVEDetails') || {})) if (!cves.has(cid)) cves.set(cid, cveDetail(c));
    const versions = [], refs = new Set();
    for (const ov of get(f, 'OSVersions') || get(f, 'AppVersions') || []) {
      let name = get(ov, 'OSVersion') || get(ov, 'AppVersion');
      // any Unicode decimal digits, like Python's str.isdigit() in the original script
      if (key === 'ios' && /^\p{Nd}+$/u.test(name)) name = `iOS ${name}`;
      for (const r of [ov.Latest, ...(get(ov, 'SecurityReleases') || [])]) for (const cid of appleExploited(r)) apple.add(cid);
      const v = {
        name,
        latest: rel(ov.Latest, key, { refs }),
        // a newer release than Latest that only some devices get (e.g. iOS 26.7.4 for 14 iPads)
        // keeps its full device lists, so the page can name them
        rel: (get(ov, 'SecurityReleases') || []).map((r, i) => (i === 0 && newerThanLatest(r, ov.Latest)
          ? rel(r, key, { newest: true, refs })
          : rel(r, key, { newest: i === 0, small: refs }))),
      };
      const exp = get(ov.Latest, 'ExpirationDate');
      if (truthy(exp)) v.exp = exp;
      const models = get(ov, 'SupportedModels');
      if (truthy(models)) v.models = models.map(m => ({ f: m.Model, ids: m.Identifiers }));
      versions.push(v);
    }
    const p = { key, label, hash: get(f, 'UpdateHash'), check: get(f, 'LastCheck'), versions };
    if (refs.size) {
      // id -> [model identifier, marketing name]; macOS ids are board IDs
      const known = get(f, 'Devices') || {};
      p.devices = Object.fromEntries([...refs].sort().map(i => { const k = get(known, i, {}); return [i, [get(k, 'DeviceID', i), get(k, 'MarketingName', '')]]; }));
    }
    if (key === 'macos') Object.assign(p, macosExtras(f));
    platforms.push(p);
  }
  // a: Apple says exploited (red on the site); exploited without it is CISA KEV only (orange)
  for (const cid of [...apple].filter(c => used.has(c)).sort()) {
    if (!cves.has(cid)) cves.set(cid, {});
    cves.get(cid).a = true;
  }
  return {
    check: platforms.map(p => p.check || '').reduce((a, b) => (b > a ? b : a), ''),
    platforms,
    cves: Object.fromEntries([...cves].filter(([k]) => used.has(k))),
    // GDMF loaded: releases without "til" are no longer offered by Apple
    gdmf: offers.size > 0,
  };
}

const releaseCount = data => data.platforms.reduce((n, p) => n + p.versions.reduce((m, v) => m + v.rel.length, 0), 0);

// guard against a half-broken upstream feed wiping good data
function shouldReplace(old, next) {
  if (!old) return [true, 'no existing data.json'];
  if (next.check < old.check) return [false, `feed is older than current data (${next.check} < ${old.check})`];
  if (releaseCount(next) < releaseCount(old) * 0.9) return [false, `release count dropped from ${releaseCount(old)} to ${releaseCount(next)}`];
  return [true, 'ok'];
}

// ---- main ------------------------------------------------------------------------------
function parseArgs(argv) {
  const a = { out: OUT, dryRun: false, force: false, repo: null, source: null };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--repo') a.repo = argv[++i];
    else if (k === '--from') a.source = argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--dry-run') a.dryRun = true;
    else if (k === '--force') a.force = true;
    else if (k === '-h' || k === '--help') { say(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(0); }
    else { warn(`unknown option ${k}`); process.exit(1); }
  }
  if (a.repo && a.source) { warn('use --repo or --from, not both'); process.exit(1); }
  return a;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.repo) {
    REPO = path.resolve(args.repo.replace(/^~(?=$|\/)/, process.env.HOME || '~'));
    if (!fs.existsSync(path.join(REPO, 'v2')) || !fs.existsSync(path.join(REPO, 'data', 'resources'))) {
      warn(`${REPO} is not a SOFA checkout (no v2/ or data/resources/)`);
      return 1;
    }
  }
  if (args.source) SOURCE = path.resolve(args.source);

  let feeds;
  try {
    feeds = Object.fromEntries(await Promise.all(PLATFORMS.map(async ([key]) => [key, await loadFeed(key)])));
  } catch (e) {
    warn(`Could not load the feeds: ${e.message}`);
    return 1;
  }

  const data = build(feeds, await loadExtra('gdmf'));
  const old = fs.existsSync(args.out) ? readJSON(args.out) : null;
  const [betaFeed, metricFeed] = [await loadExtra('beta'), await loadExtra('metrics')];
  try {
    if (truthy(betaFeed)) data.betas = betas(betaFeed);
    if (truthy(metricFeed)) data.metrics = metrics(metricFeed);
    const nf = await loadExtra('notifications');
    if (nf !== null) data.notices = notices(nf);
    const repo = await loadExtra('github');
    if (truthy(repo)) data.github = { stars: asInt(repo.stargazers_count), url: 'https://github.com/macadmins/sofa' };
    const links = await loadExtra('links');
    if (links !== null) (isVersionLinks(links) ? whatsNewByVersion : whatsNew)(links, data);
    else if (old) { // keep last known links when the file is unavailable
      const prev = new Map();
      for (const p of old.platforms) for (const v of p.versions) if ('wn' in v) prev.set(`${p.key}\u0000${v.name}`, v.wn);
      for (const p of data.platforms) for (const v of p.versions) { const w = prev.get(`${p.key}\u0000${v.name}`); if (w) v.wn = w; }
    }
  } catch (e) {
    warn(`note: extras malformed (${e.message}); keeping previous`);
  }
  for (const key of ['betas', 'metrics', 'github', 'notices']) if (!(key in data) && old && key in old) data[key] = old[key];
  data.notices = mergeLocalNotices(data.notices || []);
  const [ok, why] = shouldReplace(old, data);
  const payload = JSON.stringify(data);

  say(`feed check   ${data.check}`);
  say(`releases     ${releaseCount(data)}${old ? ` (was ${releaseCount(old)})` : ''}`);
  say(`CVE details  ${Object.keys(data.cves).length}`);
  if (data.betas) say(`betas        ${data.betas.latest.length} platforms, newest ${data.betas.latest[0]?.t}`);
  if (data.github) say(`github       ${data.github.stars} stars`);
  if (data.metrics) say(`metrics      ${data.metrics.requests?.toLocaleString('en-US')} requests, ${data.metrics.ratio}% cached`);
  say(`size         ${Buffer.byteLength(payload).toLocaleString('en-US')} bytes`);
  for (const p of data.platforms) say(`  ${p.label.padEnd(13)} ${p.versions.map(v => `${v.name} ${v.latest.v}`).join(', ')}`);

  if (args.dryRun) { say('dry run: data.json not written'); return 0; }
  if (!ok && !args.force) { warn(`Not writing data.json: ${why}. Use --force to override.`); return 2; }
  fs.mkdirSync(path.dirname(args.out), { recursive: true });
  fs.writeFileSync(args.out, payload);
  say(`wrote ${args.out}`);
  return 0;
}

process.exitCode = await main();
