// CVE search page: one search page with a detail panel.
// pageHTML() renders at build time (first rows included, so the page is never empty);
// bootCves() runs in the browser, loads /cves.json and handles search, filters and the panel.
import { esc, safeUrl, csvCell, picon } from './sofa.js';

const ICON = { macOS: 'macos', iOS: 'ios', Safari: 'safari', tvOS: 'tvos', watchOS: 'watchos', visionOS: 'visionos' };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PAGE = 50;
const day = s => { if (!s) return '—'; const [y, m, d] = s.split('-').map(Number); return `${MON[m - 1]} ${d}, ${y}`; };

// "2026-111497" or "111497" style input becomes a CVE id prefix
const normQ = q => { q = (q || '').trim(); return /^\d{4}-\d+$/.test(q) ? `CVE-${q}` : q; };

export function filterCves(list, st) {
  const Q = normQ(st.q).toUpperCase();
  let out = list.filter(r =>
    (!st.x || r.x) &&
    (!st.p || (r.p || []).includes(st.p)) &&
    (!Q || r.i.includes(Q) || (r.v || []).some(v => v.toUpperCase().includes(Q)) ||
      (r.m || '').toUpperCase().includes(Q) || (r.im || '').toUpperCase().includes(Q)));
  if (st.s === 'kev') out = [...out].sort((a, b) => (b.x ? 1 : 0) - (a.x ? 1 : 0));
  return out;
}

const rowHTML = r => `<button class="cv-row" data-cv="${esc(r.i)}">
  <span class="cv-id mono">${esc(r.i)}</span>
  <span class="cv-tag">${r.x ? (r.a ? '<span class="kev" title="Apple: may have been actively exploited">KEV</span>' : '<span class="kev kev-o" title="CISA KEV only: Apple&#39;s advisory doesn&#39;t say exploited">KEV</span>') : ''}</span>
  <span class="cv-plat" aria-label="${esc((r.p || []).join(', '))}">${(r.p || []).map(p => picon(ICON[p])).join('')}</span>
  <span class="cv-what">${esc(r.m || (r.v || []).slice(0, 3).join(' · ') || '—')}</span>
  <span class="cv-date mono">${day(r.l)}</span></button>`;

export function listHTML(rows, limit) {
  if (!rows.length) return '<p class="mute cv-empty">No CVEs match. Try a CVE number like <span class="mono">2026-1114</span>, an OS version like <span class="mono">macOS 15.6</span>, or a component.</p>';
  const more = rows.length - limit;
  return rows.slice(0, limit).map(rowHTML).join('') +
    (more > 0 ? `<button class="btn-quiet cv-more" id="cvmore">Show ${Math.min(more, PAGE)} more · ${more.toLocaleString('en-US')} left</button>` : '');
}

export function panelHTML(r) {
  const links = [
    ['NVD', `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(r.i)}`],
    ['CVE.org', `https://www.cve.org/CVERecord?id=${encodeURIComponent(r.i)}`],
    ['Cloudflare Radar', `https://radar.cloudflare.com/zero-wire/cves/${encodeURIComponent(r.i)}`],
    ...(r.x ? [['CISA KEV', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog']] : []),
  ];
  return `<button class="x" id="cvex" aria-label="Close">×</button>
    <div class="eyebrow">${r.x ? (r.a ? '<span class="kev">Actively exploited</span>' : '<span class="kev kev-o">CISA KEV</span>') : 'CVE'}</div>
    <h3 style="font:800 24px var(--disp);margin:10px 0 6px">${esc(r.i)}</h3>
    ${r.m ? `<div class="kv"><span>Component</span><span>${esc(r.m)}</span></div>` : ''}
    ${r.im ? `<p style="margin:10px 0"><b>${esc(r.im)}</b></p>` : ''}${r.de ? `<p class="mute" style="margin:0 0 10px">${esc(r.de)}</p>` : ''}
    <div class="kv"><span>First fixed</span><span>${day(r.f)}</span></div>
    ${r.l && r.l !== r.f ? `<div class="kv"><span>Last fixed</span><span>${day(r.l)}</span></div>` : ''}
    ${r.kp ? `<div class="kv mono"><span>CISA KEV</span><span>${esc(r.kp)}</span></div><div class="kv mono"><span>Added · due</span><span>${esc(r.ka || '')} · ${esc(r.kd || '')}</span></div>` : ''}
    ${(r.v || []).length ? `<h4 class="cv-h">Fixed in</h4><div class="cv-vers">${r.v.map(v => `<span class="chip">${esc(v)}</span>`).join('')}</div>` : ''}
    ${(r.e || []).length ? `<h4 class="cv-h">Evidence</h4><ul class="cv-ev">${r.e.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
    ${(r.b || []).length ? `<h4 class="cv-h">Apple security notes</h4><ul class="cv-ev">${r.b.map(u => { const s = safeUrl(u, ''); return s ? `<li><a class="link" href="${esc(s)}" target="_blank" rel="noopener">${esc(s.replace(/^https:\/\//, ''))} ↗</a></li>` : ''; }).join('')}</ul>` : ''}
    <p class="cv-links">${links.map(([t, u]) => `<span><a class="link" href="${esc(u)}" target="_blank" rel="noopener">${t} ↗</a>${t === 'Cloudflare Radar' ? ' <span class="cv-hint">(CVSS, EPSS)</span>' : ''}</span>`).join('')}</p>`;
}

// Headline numbers, Radar style. Counted by first fix date, as of the build.
export function statsHTML(list, today = new Date()) {
  const iso = d => d.toISOString().slice(0, 10), DAY = 864e5;
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const y = today.getUTCFullYear(), md = iso(new Date(t)).slice(4);
  const count = (a, b) => list.filter(r => r.f && r.f >= a && r.f <= b).length;
  const ytd = count(`${y}-01-01`, `${y}${md}`), lytd = count(`${y - 1}-01-01`, `${y - 1}${md}`);
  const newest = list.reduce((m, r) => (r.l && r.l > m ? r.l : m), '');
  // the release wave: CVEs first fixed in the week up to the newest fix
  const wave = newest ? list.filter(r => r.f && r.f <= newest && r.f >= iso(new Date(Date.parse(newest) - 6 * DAY))) : [];
  const waveX = wave.filter(r => r.x).length;
  const since = list.reduce((m, r) => (r.f && r.f < m ? r.f : m), '9999').slice(0, 4);
  const kev = list.filter(r => r.x).length, kevA = list.filter(r => r.x && r.a).length, kevY = list.filter(r => r.x && (r.f || '').startsWith(String(y))).length, kevP = list.filter(r => r.x && (r.l || '').startsWith(String(y))).length;
  const pct = lytd ? Math.round(((ytd - lytd) / lytd) * 1000) / 10 : null;
  const ago = newest ? Math.round((t - Date.parse(newest)) / DAY) : null;
  const n = v => v.toLocaleString('en-US');
  const tile = (label, big, sub) => `<div class="cv-tile"><small>${label}</small><b>${big}</b><span>${sub}</span></div>`;
  return `<div class="cv-stats">
    ${tile('Apple CVEs', n(list.length), `Total since ${since}`)}
    ${tile('Fixed this year', n(ytd), pct == null ? `${y - 1}: none` : `<em>${pct >= 0 ? '+' : ''}${pct}%</em> vs ${n(lytd)} by this date in ${y - 1}`)}
    ${newest ? tile('Latest fixes', newest.startsWith(String(y)) ? day(newest).replace(`, ${y}`, '') : day(newest), `${ago === 0 ? 'Today' : `${ago} ${ago === 1 ? 'day' : 'days'} ago`}<br>${n(wave.length)} new ${wave.length === 1 ? 'CVE' : 'CVEs'} that week${waveX ? `, ${n(waveX)} exploited` : ''}`) : ''}
    ${tile('Exploited in the wild', n(kev), `Since ${since}: ${n(kevA)} Apple · ${n(kev - kevA)} CISA KEV<br>${n(kevP)} patched in ${y}${kevY ? ` (${n(kevY)} new)` : ''}`)}
  </div>`;
}

export function pageHTML(cv) {
  const n = cv.list.length, x = cv.list.filter(r => r.x).length;
  const plats = Object.keys(ICON);
  return `<section><div class="wrap cvpage">
    <div class="secthead"><h2>CVE search</h2></div>
    ${cv.error ? '' : statsHTML(cv.list)}
    <div class="tools cv-tools">
      <input type="search" id="cvq" placeholder="CVE, OS version or component" aria-label="Search CVEs" autocomplete="off">
      <div class="seg" role="group" aria-label="Show"><button data-cvx="0" aria-pressed="true">All</button><button data-cvx="1" aria-pressed="false">Exploited</button></div>
      <select id="cvp" aria-label="Platform"><option value="">All platforms</option>${plats.map(p => `<option>${p}</option>`).join('')}</select>
      <select id="cvs" aria-label="Sort"><option value="new">Newest fix first</option><option value="kev">Exploited first</option></select>
      <button class="btn-quiet" id="cvcsv">Export CSV</button>
    </div>
    ${cv.error ? `<div class="cv-down" role="status"><b>CVE search is offline for the moment.</b> ${esc(cv.error)} Look up a CVE directly on <a class="link" href="https://nvd.nist.gov/vuln/search" target="_blank" rel="noopener">NVD ↗</a>.</div>` : ''}
    ${cv.stale ? '<p class="fb-note">Showing the last published CVE list while SOFA\'s file is unavailable.</p>' : ''}
    <p class="cv-stat mute" id="cvstat" role="status">${cv.error ? '' : `Newest ${Math.min(PAGE, n)} of ${n.toLocaleString('en-US')}`}</p>
    <div class="cv-list" id="cvlist">${cv.error ? '' : listHTML(cv.list, PAGE)}</div>
    <p class="fb-note cv-src">Source: SOFA's <span class="mono">apple_cves_with_context.ndjson</span>${cv.generated ? `, generated ${esc(cv.generated.slice(0, 10))}` : ''}. Details such as component and impact appear for CVEs in the current platform feeds.</p>
  </div></section>`;
}

// ---- browser ----
export function bootCves() {
  const $ = s => document.querySelector(s);
  if (document.querySelector('.cv-down')) { for (const el of document.querySelectorAll('.cv-tools input, .cv-tools select, .cv-tools button')) el.disabled = true; return; }
  const params = new URLSearchParams(location.search);
  const st = { q: params.get('q') || '', x: params.get('x') === '1', p: params.get('p') || '', s: params.get('s') || 'new', limit: PAGE };
  let all = null, pending = params.get('cve');
  const panel = $('#cve');

  const syncControls = () => {
    $('#cvq').value = st.q; $('#cvp').value = st.p; $('#cvs').value = st.s;
    for (const b of document.querySelectorAll('[data-cvx]')) b.setAttribute('aria-pressed', String((b.dataset.cvx === '1') === st.x));
  };
  const saveURL = () => {
    const u = new URLSearchParams();
    if (st.q) u.set('q', st.q); if (st.x) u.set('x', '1'); if (st.p) u.set('p', st.p); if (st.s !== 'new') u.set('s', st.s);
    if (!panel.hidden && panel.dataset.cv) u.set('cve', panel.dataset.cv);
    history.replaceState(null, '', `${location.pathname}${u.toString() ? `?${u}` : ''}`);
  };
  const draw = () => {
    if (!all) return;
    const rows = filterCves(all, st);
    $('#cvlist').innerHTML = listHTML(rows, st.limit);
    $('#cvstat').textContent = `${rows.length.toLocaleString('en-US')} of ${all.length.toLocaleString('en-US')} CVEs${rows.length > st.limit ? ` · showing ${st.limit}` : ''}`;
    const m = $('#cvmore'); if (m) m.onclick = () => { st.limit += PAGE; draw(); };
    saveURL();
  };
  const open = id => {
    panel.dataset.cv = id; panel.hidden = false;
    for (const x of document.querySelectorAll('[data-cv]')) x.setAttribute('aria-pressed', String(x.dataset.cv === id));
    const r = all && all.find(c => c.i === id);
    panel.innerHTML = r ? panelHTML(r)
      : all ? `<button class="x" id="cvex" aria-label="Close">×</button><h3>${esc(id)}</h3><p class="mute">Not in SOFA's CVE list.</p>`
      : `<button class="x" id="cvex" aria-label="Close">×</button><div class="eyebrow">CVE</div><h3 style="font:800 24px var(--disp);margin:10px 0 6px">${esc(id)}</h3><div class="sk-stack" role="status" aria-busy="true" aria-label="Loading CVE details"><span class="sk" style="width:55%"></span><span class="sk" style="width:96%"></span><span class="sk" style="width:88%"></span><span class="sk" style="width:40%"></span></div>`;
    if (!all) pending = id;
    $('#cvex').onclick = () => { panel.hidden = true; pending = null; saveURL(); };
    saveURL();
  };

  syncControls();
  let t;
  $('#cvq').addEventListener('input', e => { st.q = e.target.value; st.limit = PAGE; clearTimeout(t); t = setTimeout(draw, 120); });
  $('#cvp').onchange = e => { st.p = e.target.value; st.limit = PAGE; draw(); };
  $('#cvs').onchange = e => { st.s = e.target.value; draw(); };
  for (const b of document.querySelectorAll('[data-cvx]')) b.onclick = () => { st.x = b.dataset.cvx === '1'; st.limit = PAGE; syncControls(); draw(); };
  $('#cvlist').addEventListener('click', e => { const b = e.target.closest('[data-cv]'); if (b) open(b.dataset.cv); });
  $('#cvcsv').onclick = () => {
    if (!all) return;
    const rows = filterCves(all, st);
    const csv = ['cve,exploited,platforms,first_fixed,last_fixed,fixed_in,component', ...rows.map(r => [r.i, r.x ? 'yes' : 'no', (r.p || []).join(' '), r.f, r.l, (r.v || []).join('; '), r.m].map(csvCell).join(','))].join('\n') + '\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `sofa-cves${st.q ? `-${st.q.replace(/[^\w.-]+/g, '_')}` : ''}.csv`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  if (pending) open(pending);

  if (st.q || st.x || st.p || st.s !== 'new') { $('#cvstat').innerHTML = '<span class="sk" style="width:180px;display:inline-block"></span>'; $('#cvlist').classList.add('cv-loading'); }
  fetch('/cves.json').then(r => r.json()).then(j => {
    all = j.list || [];
    $('#cvlist').classList.remove('cv-loading');
    draw();
    if (pending && !panel.hidden) open(pending);
  }).catch(() => { $('#cvstat').textContent = 'Could not load the CVE list. The newest CVEs are shown above.'; });
}
