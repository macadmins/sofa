// Update planner (/updates/): for a target macOS release, the DDM declarations and the
// install-tonight (AutoInstallProductKeys) commands, built from the feed snapshot.
// planIndex() runs at build time; the page embeds the small result and renders in the browser.
import { esc } from './sofa.js';

const KEY_RX = /^MSU_UPDATE_([0-9A-Za-z]+)_(patch|full)_([0-9.]+)_(minor|major)$/;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return `${MON[m - 1]} ${d}, ${y}`; };
const vdesc = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (y[i] || 0) - (x[i] || 0); if (d) return d; } return 0; };

export function planIndex(D) {
  const p = D.platforms.find(x => x.key === 'macos');
  if (!p || !p.pk) return { releases: [] };
  const dev = p.devices || {};
  const entries = [];
  for (const [from, keys] of Object.entries(p.pk)) for (const k of keys) {
    const m = k.match(KEY_RX);
    if (m) entries.push({ k, b: m[1], t: m[2], v: m[3], path: m[4], from });
  }
  const releases = [...new Set(entries.map(e => e.v))].sort(vdesc).map(ver => {
    const maj = ver.split('.')[0];
    const v = p.versions.find(x => String(x.latest.v).split('.')[0] === maj);
    if (!v) return null;
    const r = v.rel.find(x => x.v === ver) || (v.latest.v === ver ? v.latest : {});
    const bd = r.bd || {}, top = Math.max(0, ...Object.values(bd));
    const narrowLists = { ...(v.latest.v === ver ? v.latest.bdl || {} : {}), ...(r.bds || {}) };
    const builds = [...new Set(entries.filter(e => e.v === ver).map(e => e.b))].map(b => {
      const keys = { minor: {}, major: {} }; let from = {};
      for (const e of entries.filter(e => e.v === ver && e.b === b)) { keys[e.path][e.t] = e.k; from[e.path] = e.from; }
      const n = bd[b];
      let who = n == null ? '' : `${n} ${n === 1 ? 'Mac' : 'Macs'}`;
      if (n != null && n < top && narrowLists[b]) {
        const names = new Map();
        for (const id of narrowLists[b]) { const nm = (dev[id] && (dev[id][1] || dev[id][0])) || id; names.set(nm, (names.get(nm) || 0) + 1); }
        who += `: ${[...names].map(([nm, c]) => `${nm}${c > 1 ? ` ×${c}` : ''}`).join(', ')}`;
      } else if (n != null && n === top && Object.values(bd).some(x => x < top)) who += ': all other supported Macs';
      return { b, n: n ?? null, narrow: n != null && n < top, who, keys, from };
    }).sort((a, b) => (b.n ?? 0) - (a.n ?? 0) || a.b.localeCompare(b.b));
    return {
      v: ver, maj, name: v.name, d: r.d || null, til: r.til || null, roll: !!r.roll, u: r.u || null,
      latest: v.latest.v === ver, newer: v.latest.v === ver ? null : v.latest.v, builds,
    };
  }).filter(Boolean);
  return { releases };
}

// ---- rendering (browser) ----
const json = o => JSON.stringify(o, null, 2);
const DEFER_PRESETS = [7, 14, 30, 60, 90];
// same default as the platform pages ("Default 14 days") when no deferral is saved
const DEFAULT_DEFER = 14;
// days between the end of the deferral (when Macs are offered the update) and the deadline
const DEADLINE_GRACE = 7;
// deadline from the deferral: offered on release date + deferral, deadline DEADLINE_GRACE days
// later at 18:00 device time; never sooner than DEADLINE_GRACE days from today
export function autoDue(r, defer, now = Date.now()) {
  const rel = r && r.d ? Date.parse(r.d.slice(0, 10)) : now;
  const t = new Date(Math.max(rel + ((defer || 0) + DEADLINE_GRACE) * 864e5, now + DEADLINE_GRACE * 864e5));
  const pad = n => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T18:00:00`;
}
const codeBlock = (title, text, note = '', extra = '') => `<div class="up-code"><div class="up-code-h"><b>${esc(title)}</b><button class="btn-quiet" data-copy="${esc(text)}" data-label="Copy">Copy</button></div><pre><code>${esc(text)}</code></pre>${note ? `<p class="fb-note">${note}</p>` : ''}${extra}</div>`;
// small info piece for the background-check trigger
const NOTIFYUTIL = `<details class="up-info"><summary>What's <code>notifyutil</code>?</summary>
  <p class="up-info-lede">A tool built into macOS that sends a named signal to other processes, through the Darwin notification system (<code>notify(3)</code>, <code>notifyd</code>).</p>
  <dl class="up-info-list">
    <dt>In this command</dt><dd><code>-p</code> posts <code>com.apple.SoftwareUpdate.TriggerBackgroundCheck</code>. <code>softwareupdated</code> listens for it and checks for updates right away, so it sees the new keys within minutes instead of at its next check (about every 6 hours).</dd>
    <dt>Safe?</dt><dd>Yes, at any time, even with an update armed. It carries no data. Unlike <code>softwareupdate -l</code>, it doesn't cancel an armed install.</dd>
    <dt>Watch it fire</dt><dd><div class="up-info-cmd"><pre><code>notifyutil -w com.apple.SoftwareUpdate.TriggerBackgroundCheck</code></pre><button class="btn-quiet" type="button" data-copy="notifyutil -w com.apple.SoftwareUpdate.TriggerBackgroundCheck" data-label="Copy">Copy</button></div></dd>
    <dt>More</dt><dd><div class="up-info-cmd"><pre><code>man notifyutil</code></pre><button class="btn-quiet" type="button" data-copy="man notifyutil" data-label="Copy">Copy</button></div></dd>
  </dl></details>`;

function plan(ix, st) {
  const r = ix.releases.find(x => x.v === st.rel) || ix.releases[0];
  const build = r.builds.find(x => x.b === st.build) || r.builds[0];
  const canMajor = !!(build.keys.major.patch || build.keys.major.full);
  const path = st.path === 'major' && canMajor ? 'major' : 'minor';
  return { r, build, path, canMajor, from: build.from[path] };
}

export function plannerHTML(ix, st) {
  if (!ix.releases.length) return '<p class="mute">No macOS product keys in the feed right now.</p>';
  const { r, build, path, canMajor, from } = plan(ix, st);
  const byMajor = [...new Set(ix.releases.map(x => x.name))];
  // every build's patch and full key: a key that doesn't match the Mac is ignored, so one list covers all hardware
  const keys = [...new Set(r.builds.flatMap(x => [x.keys[path].patch, x.keys[path].full]).filter(Boolean))];
  const nBuilds = r.builds.filter(x => x.keys[path].patch || x.keys[path].full).length;
  const defer = st.defer;
  // DDM takes any whole number of days, 1 to 90; the presets are only shortcuts
  const custom = st.custom || (defer != null && !DEFER_PRESETS.includes(defer));
  const seen = defer != null && r.d ? (() => { const t = new Date(Date.parse(r.d.slice(0, 10)) + defer * 864e5); return day(t.toISOString()); })() : null;
  const til = r.til ? (r.roll ? `Installable for 90+ days (now ${day(r.til)}); the date moves forward until a newer release ships.` : `Installable until ${day(r.til)}.`) : 'Installable-until date not known.';
  const warn = [];
  if (r.newer) warn.push(`<b>${esc(r.v)} has been replaced by ${esc(r.newer)}.</b> Install-tonight keys for a replaced release never arm, and a declaration for it pins Macs to it once removed. <button class="link" data-uprel="${esc(r.newer)}">Plan ${esc(r.newer)} instead</button>`);
  if (build.narrow) { const uni = r.builds.find(x => !x.narrow); warn.push(`Build <b>${esc(build.b)}</b> is only for specific hardware${uni ? `; most Macs get <button class="link" data-upb="${esc(uni.b)}">${esc(uni.b)}</button>` : ''}. The install-tonight command below already includes every build's keys.`); }
  if (st.due && seen && st.dueSet && st.due.slice(0, 10) < new Date(Date.parse(r.d.slice(0, 10)) + defer * 864e5).toISOString().slice(0, 10)) warn.push(`Your deadline is before ${seen}, when the ${defer}-day deferral ends: Macs install at the deadline, so the deferral has no effect.`);
  if (st.due && Date.parse(st.due) < Date.now()) warn.push('Your deadline is in the past: Macs below the target would install right away.');
  if (st.due && r.til && !r.roll && st.due.slice(0, 10) > r.til) warn.push(`Your deadline is after ${day(r.til)}, when Apple stops offering ${esc(r.v)}.`);

  const enforcement = { Type: 'com.apple.configuration.softwareupdate.enforcement.specific', Payload: { TargetOSVersion: r.v, TargetLocalDateTime: st.due || 'YYYY-MM-DDTHH:MM:SS', ...(r.u ? { DetailsURL: r.u } : {}) } };
  const settings = { Type: 'com.apple.configuration.softwareupdate.settings', Payload: { ...(defer ? { Deferrals: { [path === 'major' ? 'MajorPeriodInDays' : 'MinorPeriodInDays']: defer } } : {}), AutomaticActions: { Download: 'AlwaysOn' } } };
  const writeKeys = `sudo defaults write /Library/Preferences/com.apple.SoftwareUpdate AutoInstallProductKeys -array \\\n  ${keys.join(' \\\n  ')}\nsudo notifyutil -p com.apple.SoftwareUpdate.TriggerBackgroundCheck`;
  const check = `# what's queued\ndefaults read /Library/Preferences/com.apple.SoftwareUpdate AutoInstallProductKeys\n# a pin left by a removed declaration (should not exist without an active one)\ndefaults read /Library/Preferences/com.apple.SoftwareUpdate ManagedProductMarketingVersion\n# did it arm, fire or get canceled?\nlog show --last 1d --style compact --predicate 'process IN {"softwareupdated","SoftwareUpdateNotificationManager"}' | grep -E 'auto-install-tonight|ARMED|DISARMED|Tonight activity fired'`;

  return `
  <div class="up-controls">
    <label>Target release<select id="uprel">${byMajor.map(nm => `<optgroup label="${esc(nm)}">${ix.releases.filter(x => x.name === nm).map(x => `<option value="${esc(x.v)}" ${x.v === r.v ? 'selected' : ''}>${esc(x.v)}${x.latest ? ' · latest' : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label>Macs start on<span class="seg" role="group"><button data-uppath="minor" aria-pressed="${path === 'minor'}">${esc(r.maj)}.x</button>${canMajor ? `<button data-uppath="major" aria-pressed="${path === 'major'}">${esc(build.from.major)}.x (upgrade)</button>` : ''}</span></label>
    <label>Build<span class="seg" role="group">${r.builds.map(x => `<button class="mono" data-upb="${esc(x.b)}" aria-pressed="${x.b === build.b}">${esc(x.b)}</button>`).join('')}</span></label>
    <label>Deferral<span class="up-def"><select id="updef"><option value="">None</option>${DEFER_PRESETS.map(n => `<option value="${n}" ${!custom && defer === n ? 'selected' : ''}>${n} days</option>`).join('')}<option value="custom" ${custom ? 'selected' : ''}>Custom…</option></select><input id="updef-n" type="number" min="1" max="90" step="1" inputmode="numeric" placeholder="days" aria-label="Custom deferral in days, 1 to 90" value="${custom && defer ? defer : ''}" ${custom ? '' : 'hidden'}></span></label>
    <label>Deadline (device local time)<input type="datetime-local" id="updue" value="${esc((st.due || '').slice(0, 16))}"></label>
  </div>
  <div class="up-status">
    <p><b>macOS ${esc(r.v)}</b> (${esc(r.name)})${r.d ? `, released ${day(r.d)}` : ''}. ${esc(til)}</p>
    <p>Build <span class="mono">${esc(build.b)}</span> is for ${esc(build.who || 'these Macs')}. ${path === 'major' ? `These keys upgrade Macs on ${esc(from)}.x to ${esc(r.v)}.` : `These keys update Macs already on ${esc(from)}.x.`}</p>
    ${seen ? `<p>With a ${defer}-day deferral, Macs are offered it from <b>${seen}</b>. Install-tonight scripts key what the Mac is offered, so they pick it up from then; a deadline overrides the deferral.</p>` : ''}
    ${st.due && !st.dueSet ? `<p>The deadline is set ${DEADLINE_GRACE} days after ${seen ? 'the deferral ends' : 'release'}${Date.parse(autoDue(r, defer, 0)) < Date.now() + DEADLINE_GRACE * 864e5 ? ' (or a week from today, if that is later)' : ''}. Change it if you need a different date; it then stays as you set it.</p>` : ''}
    ${warn.map(w => `<p class="up-warn">${w}</p>`).join('')}
  </div>
  <div class="up-grid">
    ${codeBlock('1 · DDM: enforce the update', json(enforcement), 'Payload for your MDM; it adds Identifier and ServerToken. <span class="mono">TargetBuildVersion</span> is optional and only needed for a specific build.')}
    ${codeBlock('2 · DDM: deferral and downloads', json(settings), `Defers only ${path === 'major' ? 'major upgrades' : 'minor updates'}. <span class="mono">SystemPeriodInDays</span> would also hold back Safari, XProtect and Command Line Tools, so it's left out. On macOS the keys are Minor, Major and System (macOS 15+); <span class="mono">CombinedPeriodInDays</span> is for iOS, iPadOS, tvOS and visionOS. Install tonight needs downloads on.`)}
    ${codeBlock('3 · Install tonight (run as root)', writeKeys, `${nBuilds === 1 ? `Covers ${esc(r.v)}'s only build here` : `Covers all ${nBuilds} builds of ${esc(r.v)}: a key that doesn't match the Mac is ignored`}. Not a profile setting: root writes it, and <span class="mono">-array</span> replaces the list, dropping keys for replaced releases.${path === 'major' ? ' Only for Macs you want upgraded: with a minor and a major key, a 26.x Mac only prepares the major, and adding a major key to a Mac already armed for the minor costs a night.' : ''}`, NOTIFYUTIL)}
    ${codeBlock('4 · Check a Mac', check, 'Read <span class="mono">RecommendedUpdates</span> for what the Mac is offered; avoid <span class="mono">softwareupdate -l</span> as root, which can cancel an armed install.')}
  </div>`;
}

export function bootUpdates() {
  const $ = s => document.querySelector(s);
  const el = $('#planner'); if (!el) return;
  const ix = JSON.parse($('#updata').textContent);
  const pad = n => String(n).padStart(2, '0');
  // due: the deadline; dueSet: the reader typed one, so it no longer follows the deferral
  const st = { rel: ix.releases[0]?.v, build: null, path: 'minor', defer: DEFAULT_DEFER, custom: false, due: '', dueSet: false };
  const q = new URLSearchParams(location.search);
  if (q.get('v')) st.rel = q.get('v'); if (q.get('b')) st.build = q.get('b'); if (q.get('from') === 'major') st.path = 'major';
  // deferral: ?d= from a shared link, else "Your deferral" saved on the platform pages (0 means none),
  // else the site default of 14 days
  const okDays = n => Number.isInteger(n) && n >= 1 && n <= 90;
  const qd = Number(q.get('d'));
  if (q.get('d') === '0') st.defer = null;
  else if (okDays(qd)) st.defer = qd;
  else { try { const s = JSON.parse(localStorage.getItem('sofa-proto') || '{}'); if (s.defer === 0) st.defer = null; else if (okDays(s.defer)) st.defer = s.defer; } catch (e) {} }
  const draw = () => {
    if (!st.dueSet) st.due = autoDue(plan(ix, st).r, st.defer);
    el.innerHTML = plannerHTML(ix, st);
    $('#uprel').onchange = e => { st.rel = e.target.value; st.build = null; draw(); };
    $('#updef').onchange = e => {
      const x = e.target.value;
      if (x === 'custom') { st.custom = true; draw(); $('#updef-n').focus(); return; }
      st.custom = false; st.defer = x ? Number(x) : null; draw();
    };
    $('#updef-n').onchange = e => {
      const n = Math.round(Number(e.target.value));
      if (okDays(n)) { st.defer = n; draw(); } else e.target.setAttribute('aria-invalid', 'true');
    };
    $('#updue').onchange = e => { st.due = e.target.value ? `${e.target.value.slice(0, 16)}:00` : ''; st.dueSet = true; draw(); };
    for (const b of el.querySelectorAll('[data-upb]')) b.onclick = () => { st.build = b.dataset.upb; draw(); };
    for (const b of el.querySelectorAll('[data-uppath]')) b.onclick = () => { st.path = b.dataset.uppath; draw(); };
    for (const b of el.querySelectorAll('[data-uprel]')) b.onclick = () => { st.rel = b.dataset.uprel; st.build = null; draw(); };
    const u = new URLSearchParams(); u.set('v', st.rel); if (st.build) u.set('b', st.build); if (st.path === 'major') u.set('from', 'major'); u.set('d', st.defer || 0);
    history.replaceState(null, '', `${location.pathname}?${u}`);
  };
  draw();
}
