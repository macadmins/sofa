// Device lookup: "what does this device support?"
// deviceIndex() runs at build time from the feed snapshot; the index is small (about 250
// devices), so the page embeds it and filters in the browser without another download.
import { esc, picon, link, modelsOf } from './sofa.js';

const PLAT = { macos: 'Mac', ios: 'iPhone & iPad', tvos: 'Apple TV', watchos: 'Apple Watch', visionos: 'Vision Pro' };
const ORDER = Object.keys(PLAT);

export function deviceIndex(D) {
  const out = new Map(), cover = {};
  for (const p of D.platforms) {
    if (!PLAT[p.key]) continue;
    const boards = {};
    for (const [b, v] of Object.entries(p.devices || {})) if (v && v[0] && b !== v[0]) (boards[v[0]] ??= []).push(b);
    const covered = [];
    p.versions.forEach(v => {
      const mods = modelsOf(p, v);
      if (!mods) return;
      const major = String(v.latest.v).split('.')[0];
      covered.push(major);
      const ver = { m: major, n: v.name, u: link(p, v), lv: v.latest.v };
      for (const g of mods) for (const [id, name] of Object.entries(g.ids)) {
        const key = `${p.key}|${id}`;
        let r = out.get(key);
        if (!r) { r = { id, n: name, k: p.key, f: g.f, b: boards[id] || [], s: [] }; out.set(key, r); }
        if (r.n === id && name && name !== id) r.n = name;
        r.s.push(ver);
      }
    });
    cover[p.key] = { label: p.label, newest: String(p.versions[0].latest.v).split('.')[0], majors: covered };
  }
  const list = [...out.values()].sort((a, b) =>
    ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || Number(b.s[0].m) - Number(a.s[0].m) || a.n.localeCompare(b.n, 'en', { numeric: true }));
  return { list, cover };
}

const words = q => (q || '').toLowerCase().split(/[\s()]+/).filter(Boolean);
export function filterDevices(list, st) {
  const w = words(st.q);
  return list.filter(r => (!st.k || r.k === st.k) &&
    (!w.length || w.every(x => `${r.n} ${r.id} ${r.f} ${r.b.join(' ')}`.toLowerCase().includes(x))));
}

const osName = (cover, r, s) => `${cover[r.k].label} ${s.m}`;
const rowHTML = (cover, r) => {
  const top = r.s[0], current = top.m === cover[r.k].newest;
  return `<button class="dv-row" data-dv="${esc(`${r.k}|${r.id}`)}">
    <span class="dv-name">${picon(r.k)}<b>${esc(r.n)}</b></span>
    <span class="dv-id mono">${esc(r.id)}</span>
    <span class="dv-top">${current ? '' : '<span class="dv-old">Older OS</span>'}${esc(osName(cover, r, top))}</span></button>`;
};

export function listHTML(cover, rows) {
  if (!rows.length) return '<p class="mute cv-empty">No device matches. Try a model identifier like <span class="mono">Mac14,2</span>, a name like <span class="mono">MacBook Air M2</span>, or a board ID like <span class="mono">J413AP</span>.</p>';
  return rows.map(r => rowHTML(cover, r)).join('');
}

export function panelHTML(cover, r) {
  const c = cover[r.k], top = r.s[0], current = top.m === c.newest;
  return `<button class="x" id="cvex" aria-label="Close">×</button>
    <div class="eyebrow">${esc(r.f)}</div>
    <h3 style="font:800 22px var(--disp);margin:10px 0 6px">${esc(r.n)}</h3>
    <div class="kv mono"><span>Model identifier</span><span>${esc(r.id)}</span></div>
    ${r.b.length ? `<div class="kv mono"><span>Board ID${r.b.length > 1 ? 's' : ''}</span><span>${r.b.map(esc).join(', ')}</span></div>` : ''}
    <p class="dv-verdict ${current ? 'ok' : 'old'}">${current
      ? `Runs the newest ${esc(c.label)}: <b>${esc(c.label)} ${esc(top.m)}</b>.`
      : `Not supported by ${esc(c.label)} ${esc(c.newest)}. The newest it runs is <b>${esc(c.label)} ${esc(top.m)}</b>.`}</p>
    <h4 class="cv-h">Supported versions</h4>
    <div class="dv-vers">${r.s.map(s => `<a href="${esc(s.u)}"><span>${esc(c.label)} ${esc(s.m)}${r.k === 'macos' ? ` <em>${esc(s.n.replace(/\s*\d+$/, ''))}</em>` : ''}</span><span class="mono">${esc(s.lv)}</span></a>`).join('')}</div>
    <p class="fb-note">Based on the device lists in the SOFA feed, which cover ${esc(c.label)} ${c.majors.map(esc).join(', ')}.</p>`;
}

export function pageHTML(ix) {
  const counts = Object.fromEntries(ORDER.map(k => [k, ix.list.filter(r => r.k === k).length]));
  return `<section><div class="wrap cvpage">
    <div class="secthead"><h2>Device lookup</h2><span class="mono mute">${ix.list.length} devices</span></div>
    <p class="dv-lede">Find a Mac, iPhone, iPad, Apple TV, Apple Watch or Vision Pro and see the newest OS it runs.</p>
    <div class="tools cv-tools">
      <input type="search" id="dvq" placeholder="Model identifier, name or board ID" aria-label="Search devices" autocomplete="off">
      <select id="dvk" aria-label="Device type"><option value="">All devices</option>${ORDER.map(k => `<option value="${k}">${PLAT[k]} (${counts[k]})</option>`).join('')}</select>
    </div>
    <p class="cv-stat mute" id="dvstat" role="status">${ix.list.length} devices</p>
    <div class="cv-list" id="dvlist">${listHTML(ix.cover, ix.list)}</div>
    <script type="application/json" id="dvdata">${JSON.stringify(ix).replace(/</g, '\\u003c')}</script>
  </div></section>`;
}

// ---- browser ----
export function bootDevices() {
  const $ = s => document.querySelector(s);
  const ix = JSON.parse($('#dvdata').textContent);
  const params = new URLSearchParams(location.search);
  const st = { q: params.get('q') || '', k: params.get('k') || '' };
  const panel = $('#cve');
  const save = () => {
    const u = new URLSearchParams();
    if (st.q) u.set('q', st.q); if (st.k) u.set('k', st.k);
    if (!panel.hidden && panel.dataset.dv) u.set('d', panel.dataset.dv);
    history.replaceState(null, '', `${location.pathname}${u.toString() ? `?${u}` : ''}`);
  };
  const draw = () => {
    const rows = filterDevices(ix.list, st);
    $('#dvlist').innerHTML = listHTML(ix.cover, rows);
    $('#dvstat').textContent = rows.length === ix.list.length ? `${rows.length} devices` : `${rows.length} of ${ix.list.length} devices`;
    save();
  };
  const open = key => {
    const r = ix.list.find(x => `${x.k}|${x.id}` === key);
    if (!r) return;
    panel.dataset.dv = key; panel.hidden = false;
    panel.innerHTML = panelHTML(ix.cover, r);
    for (const b of document.querySelectorAll('[data-dv]')) b.setAttribute('aria-pressed', String(b.dataset.dv === key));
    $('#cvex').onclick = () => { panel.hidden = true; save(); };
    save();
  };
  $('#dvq').value = st.q; $('#dvk').value = st.k;
  let t;
  $('#dvq').addEventListener('input', e => { st.q = e.target.value; clearTimeout(t); t = setTimeout(draw, 100); });
  $('#dvk').onchange = e => { st.k = e.target.value; draw(); };
  $('#dvlist').addEventListener('click', e => { const b = e.target.closest('[data-dv]'); if (b) open(b.dataset.dv); });
  if (st.q || st.k) draw();
  const d = params.get('d'); if (d) open(d);
}
