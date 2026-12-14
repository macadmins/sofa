// 404 page: the logo is the zero. Quick links come from the feed snapshot, so they always
// point at each platform's current release. A small script reads the missed URL and offers
// the most likely page (a CVE search, or the platform's latest release).
import { esc, picon, link } from './sofa.js';

export function pageHTML(data) {
  const plats = data.platforms.map(p => {
    const v = p.versions[0];
    return `<a class="nf-plat" href="${esc(link(p, v))}">${picon(p.key)}<span>${esc(p.label)}</span><b>${esc(v.latest.v)}</b></a>`;
  }).join('');
  const latest = Object.fromEntries(data.platforms.map(p => [p.key, [p.label, link(p, p.versions[0])]]));
  return `<section class="hero-sec nf"><div class="wrap nf-in">
    <h1 class="nf-code" aria-label="404"><span aria-hidden="true">4</span><img src="/logo.png" alt="" width="192" height="192"><span aria-hidden="true">4</span></h1>
    <p class="nf-title">This page isn't in the feed.</p>
    <p class="nf-lede">It may have moved when SOFA was redesigned, or it covered a version Apple no longer lists.</p>
    <p class="nf-hint" id="nfhint" hidden></p>
    <div class="nf-actions"><a class="btn-primary" href="/">Go to the overview</a><a class="btn-quiet" href="/cves/">Search CVEs</a></div>
  </div></section>
  <section class="nf-more"><div class="wrap">
    <h2 class="nf-h">Latest releases</h2>
    <div class="nf-plats">${plats}</div>
    <h2 class="nf-h">Tools</h2>
    <div class="nf-tools">
      <a href="/devices/">${picon('devices')}<span><b>Device lookup</b>Find the newest OS a device runs</span></a>
      <a href="/cves/">${picon('cves')}<span><b>CVE search</b>Which release fixes a CVE</span></a>
      <a href="/updates/"><span><b>Update planner</b>Deferrals, deadlines and install tonight</span></a>
      <a href="/start/"><span><b>Tour of SOFA</b>Seven things you can do here</span></a>
    </div>
  </div></section>
  <script type="application/json" id="nfdata">${JSON.stringify(latest).replace(/</g, '\\u003c')}</script>
  <script>
  (function () {
    var hint = document.getElementById('nfhint'), path = location.pathname, latest = {};
    try { latest = JSON.parse(document.getElementById('nfdata').textContent); } catch (e) {}
    var show = function (text, href, label) {
      hint.textContent = text + ' ';
      var a = document.createElement('a'); a.href = href; a.textContent = label;
      hint.appendChild(a); hint.hidden = false;
    };
    var cve = path.match(/cve-\\d{4}-\\d{4,}/i);
    var plat = path.split('/')[1];
    if (cve) show('Looking for ' + cve[0].toUpperCase() + '?', '/cves/?q=' + encodeURIComponent(cve[0].toUpperCase()), 'Search for it →');
    else if (latest[plat]) show('Looking for ' + latest[plat][0] + '?', latest[plat][1], 'Open the latest release →');
  })();
  </script>`;
}
