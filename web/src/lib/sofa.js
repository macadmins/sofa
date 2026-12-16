/* SOFA redesign: shared render logic for build time (Astro) and the browser.
   */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* Feed-derived links: only https:// is allowed; anything else (javascript:, data:, …) falls back */
const safeUrl=(u,fallback='https://sofa.macadmins.io/')=>{try{const x=new URL(String(u??''));return x.protocol==='https:'?x.href:fallback}catch(e){return fallback}};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};
const fd=t=>{const d=new Date(t);return `${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2,'0')}, ${d.getUTCFullYear()}`};
const DAY=864e5;
const localToday=()=>{const n=new Date();return Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
let D,ui={cveAll:new Set(),myDefer:null,pal:'amethyst',mode:'auto',dir:'c',filter:'all',q:'',open:new Set(),rel:0,build:null,from:'feed',inst:0,fam:'',recent:12,rfilter:'all'};
const save=()=>{try{localStorage.setItem('sofa-proto',JSON.stringify({pal:ui.pal,mode:ui.mode,defer:ui.myDefer}))}catch(e){}};
// URLs use the version number on every platform: /macos/27/, /ios/27/, /visionos/2/
const vslug=v=>{const m=String(v.name).match(/(\d+)\s*$/);return m?m[1]:slug(v.name)};
// device counts: "4 Macs" on macOS (board IDs are Mac models), "4 device types" elsewhere
const devN=(p,n)=>p.key==='macos'?`${n} Mac${n===1?'':'s'}`:`${n} device type${n===1?'':'s'}`;
const link=(p,v)=>`/${p.key}/${vslug(v)}/`;
const vkey=(p,v)=>p.key+'-'+slug(v.name.replace(/^(iOS|Safari|tvOS|watchOS|visionOS)\s*/i,''));
const now=()=>localToday();
/* Your deferral: null = not set, 0 = no deferral, 1-90 days */
const DEFER_PRESETS=[0,7,14,30,60,90];
const myDefer=()=>ui.myDefer;
const deferName=n=>n===0?'devices without deferral':`${n}-day deferral`;
const staleDays=()=>Math.floor((now()-pd(D.check.slice(0,10)))/DAY);
const DEFAULT_DEFER=14;
function yourLine(rd,ver,n=myDefer(),dflt=false){ // rd = release date string
  if(n==null)return '';
  const at=pd(rd)+n*DAY, dd=Math.round((at-now())/DAY);
  if(dflt)return dd<=0?`With a ${n}-day deferral, devices have had ${esc(ver)} since <b>${short(new Date(at).toISOString().slice(0,10))}</b>${dd===0?' (today)':` (${-dd} ${dd===-1?'day':'days'} ago)`}.`
                      :`With a ${n}-day deferral, devices get ${esc(ver)} on <b>${short(new Date(at).toISOString().slice(0,10))}</b>, in <b>${dd} ${dd===1?'day':'days'}</b>.`;
  return dd<=0?`Your ${deferName(n)} has had ${esc(ver)} since <b>${short(new Date(at).toISOString().slice(0,10))}</b>${dd===0?' (today)':` (${-dd} ${dd===-1?'day':'days'} ago)`}.`
             :`Your ${deferName(n)} gets ${esc(ver)} on <b>${short(new Date(at).toISOString().slice(0,10))}</b>, in <b>${dd} ${dd===1?'day':'days'}</b>.`;
}
function deferPicker(){
  const n=myDefer(), custom=n!=null&&!DEFER_PRESETS.includes(n);
  return `<div class="mydef"><label for="mydefer">Your deferral</label>
    <select id="mydefer">${[['','Not set'],...DEFER_PRESETS.map(d=>[String(d),d===0?'None':`${d} days`]),['custom','Custom…']].map(([val,t])=>`<option value="${val}" ${(val===''&&n==null)||(val==='custom'&&custom)||(val!==''&&val!=='custom'&&+val===n&&!custom)?'selected':''}>${t}</option>`).join('')}</select>
    <input id="mydefer-n" type="number" min="1" max="90" inputmode="numeric" aria-label="Custom deferral in days" value="${custom?n:''}" ${custom?'':'hidden'} placeholder="days"></div>`;
}

let sysDark=null;
function applyTheme(){const b=document.body;b.dataset.pal=ui.pal;b.dataset.mode=ui.mode==='auto'?(sysDark&&sysDark.matches?'dark':'light'):ui.mode;
  const pt=$('#pal-toggle');if(pt){const other=ui.pal==='cobalt'?'Amethyst':'Cobalt';pt.setAttribute('aria-label',`Switch to ${other} theme`);pt.dataset.tip=`Switch to ${other} theme`}
  const t=$('#mode-toggle');if(t){const next=b.dataset.mode==='dark'?'light':'dark';t.setAttribute('aria-label',`Switch to ${next} mode`);t.dataset.tip=`Switch to ${next} mode`}}
function setDir(d){ui.dir=d;document.body.dataset.dir=d;for(const b of document.querySelectorAll('.dirs button'))b.setAttribute('aria-pressed',b.dataset.d===d);save()}

function useData(j){D=j;route()}
// Small original platform glyphs (not SF Symbols, whose license excludes the web). currentColor follows the theme.
const PICON={
  macos:'<rect x="4" y="5" width="16" height="11" rx="1.6"/><path d="M2 19h20"/>',
  ios:'<rect x="2.5" y="3.5" width="11.5" height="16" rx="2"/><rect x="15.5" y="8" width="6" height="12" rx="1.5"/>',
  safari:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2.3 4.7-4.7 2.3 2.3-4.7z"/>',
  tvos:'<rect x="2.5" y="4" width="19" height="12.5" rx="1.6"/><path d="M8 20h8"/>',
  watchos:'<rect x="6.5" y="6" width="11" height="12" rx="3"/><path d="M9 6l.6-3h4.8l.6 3M9 18l.6 3h4.8l.6-3"/>',
  devices:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  cves:'<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  visionos:'<path d="M3.5 9c0-1.7 1.3-3 3-3h11c1.7 0 3 1.3 3 3v3.2c0 2.1-1.7 3.8-3.8 3.8h-1.3c-1 0-1.9-.6-2.3-1.5l-.2-.5c-.2-.4-.5-.6-.9-.6h-.1c-.4 0-.7.2-.9.6l-.2.5c-.4.9-1.3 1.5-2.3 1.5H7.3c-2.1 0-3.8-1.7-3.8-3.8z"/>'
};
const picon=k=>PICON[k]?`<svg class="picon pi-${k}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${PICON[k]}</svg>`:'';
const navHTML=hp=>D.platforms.map(p=>`<a href="${link(p,p.versions[0])}" ${hp===p?'aria-current="page"':''}>${picon(p.key)}${esc(p.label)}</a>`).join('')+`<a href="/devices/" class="nav-cves" ${hp==='devices'?'aria-current="page"':''}>${picon('devices')}Devices</a><a href="/cves/" ${hp==='cves'?'aria-current="page"':''}>${picon('cves')}CVEs</a>`;
function findPage(page){if(!page||page==='overview')return null;for(const p of D.platforms)for(const v of p.versions)if(`${p.key}/${vslug(v)}`===page)return {p,v};return null}
function route(){
  const pg=$('#app').dataset.page;if(pg!=='overview'&&!findPage(pg)){$('#plats').innerHTML=navHTML(pg);return} // standalone pages (CVEs, devices, docs) keep their own content
  const hit=findPage($('#app').dataset.page);
  $('#plats').innerHTML=navHTML(hit&&hit.p);
  $('#cve').hidden=true;
  if(hit)detail(hit.p,hit.v);else{$('#app').innerHTML=overviewHTML();bindOverview()}
}

// Exploited CVEs come in two kinds: Apple's advisory says "may have been actively exploited"
// (cves[id].a, red), or only CISA's KEV catalog lists it, often third-party code (orange).
const KEV_A='Apple: may have been actively exploited',KEV_O="CISA KEV only: Apple's advisory doesn't say exploited";
const appleX=id=>!!(D&&D.cves&&D.cves[id]&&D.cves[id].a);
function kevSplit(x){x=x||[];const a=x.filter(appleX).length;return [a,x.length-a]}
function kevBadges(x){const [a,o]=kevSplit(x);return (a?`<span class="kev" title="${KEV_A}">${a} KEV</span>`:'')+(o?`<span class="kev kev-o" title="${esc(KEV_O)}">${o} KEV</span>`:'')}
function kevTag(r){return r.x&&r.x.length?kevBadges(r.x):'<span class="mute mono">—</span>'}

const ago=d=>{const n=Math.round((now()-pd(d))/DAY);return n<=0?'today':n===1?'yesterday':`${n} days ago`};
const short=d=>{const t=new Date(pd(d)),y=t.getUTCFullYear();return `${MON[t.getUTCMonth()]} ${t.getUTCDate()}${y!==new Date(now()).getUTCFullYear()?`, ${y}`:''}`}; // year only when not this year
const fmtN=n=>n>=1e9?(n/1e9).toFixed(2)+'B':n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e3?(n/1e3).toFixed(1)+'K':String(n);
const fmtTB=b=>(b/2**40).toFixed(2)+' TB';
const BETA_ORDER=['macOS','iOS','iPadOS','watchOS','tvOS','visionOS','Xcode'];
const feedURL=k=>`https://sofafeed.macadmins.io/v2/${k}_data_feed.json`; // Cloudflare-cached v2 feed
const FEEDS=['macos','ios','safari','tvos','watchos','visionos'].map(k=>({k,u:feedURL(k)}));
function betaSection(){
  const b=D.betas; if(!b||!b.latest||!b.latest.length)return '';
  const items=[...b.latest].sort((x,y)=>BETA_ORDER.indexOf(x.p)-BETA_ORDER.indexOf(y.p));
  return `<section class="betas"><div class="wrap">
    <div class="secthead"><h2>In beta</h2><span class="mute sh-note">Apple developer releases${items[0]&&items[0].d?` · newest ${ago(items[0].d)}`:''}</span></div>
    <div class="bgrid">${items.map(i=>`<a class="bcard" href="${esc(safeUrl(i.u,'https://developer.apple.com/news/releases/'))}" target="_blank" rel="noopener">
      <small>${esc(i.p)}</small><b>${esc(i.v)}</b><span class="mono">${esc(i.b||'')}</span><em>${i.d?`${short(i.d)} · ${ago(i.d)}`:''}</em><span class="bnote">Release notes ↗</span></a>`).join('')}</div>
  </div></section>`;
}
function statsSection(){
  const m=D.metrics;
  const max=m&&m.daily&&m.daily.length?Math.max(...m.daily.map(x=>x.r)):0;
  const dname=d=>{const t=new Date(pd(d));return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][t.getUTCDay()]+' '+t.getUTCDate()};
  return `<section class="stats"><div class="wrap">
    <div class="secthead"><h2>Feed health</h2>${m?`<span class="mute sh-note">Cloudflare, 30 days to ${short(m.end)}</span>`:''}</div>
    ${m?`<div class="sgrid">
      <div class="sfig"><small>Requests</small><b>${fmtN(m.requests)}</b><em>${fmtN(m.daily_avg)} a day on average</em></div>
      <div class="sfig"><small>Served from cache</small><b>${esc(m.ratio)}%</b><div class="sbar" role="img" aria-label="${esc(m.ratio)}% served from cache"><i style="width:${Math.min(100,+m.ratio)}%"></i></div></div>
      <div class="sfig"><small>Bandwidth</small><b>${fmtTB(m.bytes)}</b><em>${fmtN(m.cached)} cached requests</em></div>
      <div class="schart"><small>Requests per day, last ${m.daily.length} days</small>
        <div class="bars">${m.daily.map(x=>`<div class="dbar" title="${dname(x.d)}: ${fmtN(x.r)}"><span>${fmtN(x.r)}</span><i style="height:${max?Math.max(4,x.r/max*100):0}%"></i><em>${dname(x.d)}</em></div>`).join('')}</div></div>
    </div>`:'<p class="mute">Stats are not in this snapshot.</p>'}
    <div class="feeds"><small>Data feeds (v2) · <a class="link" href="/feed/">How to use them →</a></small>${FEEDS.map(f=>`<div class="feed"><a class="mono feed-open" href="${f.u}" target="_blank" rel="noopener">${f.k}_data_feed.json ↗</a><button class="link" data-copy="${f.u}">Copy URL</button></div>`).join('')}<div class="feed"><a class="mono feed-open" href="https://sofafeed.macadmins.io/v1/rss_feed.xml" target="_blank" rel="noopener">rss_feed.xml ↗</a><button class="link" data-copy="https://sofafeed.macadmins.io/v1/rss_feed.xml">Copy URL</button></div>${''}</div>
  </div></section>`;
}
const allReleases=()=>D.platforms.flatMap(p=>p.versions.flatMap(v=>v.rel.map(r=>({p,v,r})))).sort((a,b)=>b.r.d.localeCompare(a.r.d));
const rfilt=all=>all.filter(({r})=>ui.rfilter==='all'||(ui.rfilter==='x'?r.x&&r.x.length:r.k>0));
function recentHTML(all){return rfilt(all).slice(0,ui.recent).map(({p,v,r})=>`<a class="item" href="${link(p,v)}"><span class="mono">${fd(pd(r.d))}</span><span><b>${esc(r.n)}</b> <span class="mute">· ${esc(r.k??0)} CVEs</span>${r.x&&r.x.length?` ${kevBadges(r.x)}`:''}</span></a>`).join('')}
const COMMUNITY=[
  {t:'GitHub Repository',n:'macadmins/sofa',d:gh=>gh?`${gh.stars} stars • Open source`:'Open source',cta:'View on GitHub',u:'https://github.com/macadmins/sofa'},
  {t:'MacAdmins Slack',n:'#macadmins-opensource',d:()=>'Join the conversation',cta:'Open Slack',u:'https://macadmins.slack.com/'},
  {t:'Mac Admins Open Source',n:'Sponsor SOFA',d:()=>'Support SOFA hosting & devs',cta:'Join as sponsor on GitHub',u:'https://github.com/sponsors/macadmins?o=esb'},
  {t:'MacAdmins Foundation',n:'MacAdmins.org',d:()=>'Support the community with a donation',cta:'Donate',u:'https://www.macadmins.org/donate'}];
function communitySection(){
  return `<section class="community-band"><div class="wrap cb-inner">
    <div class="cb-copy"><span class="cb-eye">MacAdmins Community</span>
      <h2>SOFA is built by Mac admins, for Mac admins.</h2>
      <p>Free and open source, kept running by people like you. Say hello, share feedback, or help keep it going.</p></div>
    <div class="cb-tiles">${COMMUNITY.map(c=>`<a class="cb-tile" href="${esc(c.u)}" target="_blank" rel="noopener"><small>${esc(c.t)}</small><b>${esc(c.n)}</b><em>${esc(c.d(D.github))}</em><span>${esc(c.cta)} →</span></a>`).join('')}</div>
  </div></section>`;
}
function overviewHTML(){
  const all=allReleases();
  const seen=new Set(), uniq=all.filter(({r})=>!seen.has(r.n)&&seen.add(r.n));
  const latest=D.platforms.map(p=>({p,v:p.versions[0],l:p.versions[0].latest}));
  const urgent=latest.filter(x=>x.l.x&&x.l.x.length);
  // Apple-reported (red, update first) or only on CISA's KEV list (orange, update soon)
  const nA=urgent.filter(x=>kevSplit(x.l.x)[0]>0).length, nO=urgent.length-nA;
  const say=!urgent.length?`platforms' latest releases fix an actively exploited vulnerability. <strong>Nothing urgent right now.</strong>`
    :!nA?`platforms' latest releases fix a flaw CISA lists as exploited, often in other products. Apple reports no attacks on its platforms. <strong>Update soon.</strong>`
    :!nO?`platforms' latest releases fix a vulnerability Apple says may have been actively exploited. <strong>Update these first.</strong>`
    :`platforms' latest releases fix an actively exploited vulnerability: ${nA} reported by Apple, ${nO} listed by CISA only. <strong>Update the Apple-reported ones first.</strong>`;
  const plKev=x=>{const [a,o]=kevSplit(x);return (a?` · <span class="pl-kev" title="${KEV_A}">${a} KEV</span>`:'')+(o?` · <span class="pl-kev kev-o" title="${esc(KEV_O)}">${o} KEV</span>`:'')};
  const newest=uniq[0];
  const hrs=Math.max(0,Math.round((Date.now()-Date.parse(D.check))/36e5));
  const fresh=hrs<1?'less than an hour ago':hrs===1?'1 hour ago':hrs<48?`${hrs} hours ago`:`${Math.round(hrs/24)} days ago`;
  const gh=D.github;
  const pulse=`<div class="pulse">
      <div class="pl-big${urgent.length?nA?'':' kev-o':' calm'}"><b>${urgent.length}<span> of ${latest.length}</span></b><p>${say}</p></div>
      <div class="pl-list">${(urgent.length?urgent:latest).map(({p,v,l})=>{const row=`<a href="${link(p,v)}"><span>${picon(p.key)}<b>${esc(p.label)}</b> ${esc(l.v)}</span><em>${esc(l.k??0)} CVE${l.k===1?'':'s'}${l.x&&l.x.length?plKev(l.x):''} · ${short(l.d)}</em></a>`;
        // the install guide (/updates/) covers macOS only, so its link sits on the macOS row
        return p.key==='macos'?`<div class="pl-mac">${row}<a class="pl-install" href="/updates/">Update your Macs tonight →</a></div>`:row}).join('')}</div>
      <div class="pl-foot"><span><i></i>Feed checked ${fresh}${newest?` · newest release ${ago(newest.r.d)}`:''}</span></div>
    </div>`;
  const keep=p=>p.key==='macos'?3:2;
  const rows=D.platforms.flatMap(p=>p.versions.slice(0,keep(p)).map((v,i)=>({p,v,i})));
  return `
  <section class="hero-sec"><div class="wrap hero">
    <div class="copy"><img class="hero-logo" src="/logo.png" alt="SOFA" width="88" height="88"><div class="eyebrow"><span class="sq"></span>Simple Organized Feed for Apple Software Updates</div>
      <h1>Every Apple update.<br>One feed.</h1>
      <p>Versions, builds, CVEs and actively exploited vulnerabilities for every Apple platform, straight from the SOFA feed. Pick any row to open its full history.</p>
      <div class="hero-gh-row"><span class="hero-gh-note">We're thrilled to have you here! 👋</span>${gh?`<a class="hero-gh" href="${esc(safeUrl(gh.url,'https://github.com/macadmins/sofa'))}" target="_blank" rel="noopener"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg><span>Star us on GitHub</span><span class="hero-gh-count" aria-label="${esc(gh.stars)} stars">★ ${esc(gh.stars)}</span></a>`:''}</div>
      <p class="hero-start">New to SOFA? <a href="/start/">Getting started →</a></p></div>
    <div class="status">
      <div class="kv"><span>Last check</span><span>${esc(D.check.slice(0,16).replace('T',' '))} UTC</span></div>
      ${D.platforms.map(p=>`<div class="kv"><span>${esc(p.label)}</span><span>${esc((p.hash||'').slice(0,8))}</span></div>`).join('')}
    </div>
    ${pulse}
  </div></section>
  <div class="wrap gwrap"><nav class="gauges" aria-label="Latest per platform">${D.platforms.map(p=>{const v=p.versions[0],l=v.latest;return `<a href="${link(p,v)}"><small>${picon(p.key)}${esc(p.label)}</small><b>${esc(l.v)}</b><span class="g-when" title="${l.d?fd(pd(l.d)):''}">${l.d?ago(l.d):''}</span><span class="g-cves">${esc(l.k??0)} CVEs${l.x&&l.x.length?` ${kevBadges(l.x)}`:''}</span></a>`}).join('')}</nav></div>
  <section><div class="wrap board">
    <div class="secthead"><h2>Current releases</h2><span class="eyebrow"><span class="sq"></span>Latest major &nbsp; <span class="kev" title="${KEV_A}">KEV</span> Apple &nbsp; <span class="kev kev-o" title="${esc(KEV_O)}">KEV</span> CISA</span></div>
    ${rows.map(({p,v,i})=>{const l=v.latest;return `${i?'':`<div class="grp"><b>${picon(p.key)}${esc(p.label)}</b>${['Version','Build','Released','CVEs closed'].map(t=>`<span class="gl" aria-hidden="true">${t}</span>`).join('')}${p.versions.length>keep(p)?`<a href="${link(p,p.versions[0])}" class="grp-all">All ${p.versions.length} versions →</a>`:'<span></span>'}</div>`}<a class="row ${i?'':'first'}" href="${link(p,v)}">
      <span>${i?'':'<span class="sq"></span>'}</span>
      <span class="plat"><b>${esc(p.label)}</b><small>${esc(v.name)}</small></span>
      <span class="verc"><span class="ver">${esc(l.v)}</span>${(nw=>nw?`<span class="ver-newer" title="${esc(nw.r.v)} is out for ${nw.n?`${nw.n} devices`:'some devices'} only (${fd(pd(nw.r.d))})">${esc(nw.r.v)}${nw.n?` · ${nw.n} devices`:''}</span>`:'')(newerRel(v))}</span>
      <span class="mono c-b">${esc((l.b||[])[0]||'')}${l.b&&l.b.length>1?` <span class="mute">+${l.b.length-1}</span>`:''}</span>
      <span class="mono c-d">${l.d?fd(pd(l.d)):''}</span>
      <span class="mono c-n">${esc(l.k??0)} CVEs</span>
      <span class="end">${kevTag(l)}</span></a>`}).join('')}
  </div></section>
  ${betaSection()}
  <section><div class="wrap">
    <div class="secthead"><h2>Security releases, all platforms</h2>
      <div class="seg" role="group" aria-label="Filter releases">${[['all','All'],['x','Exploited'],['c','With CVEs']].map(([k,t])=>`<button data-rf="${k}" aria-pressed="${ui.rfilter===k}">${t}</button>`).join('')}</div></div>
    <div class="log" id="recent">${recentHTML(all)}</div>
    <div class="tools"><button class="link" id="more">Show 12 more</button></div>
  </div></section>
  ${statsSection()}
  ${communitySection()}`;
}
function bindOverview(){
  const all=allReleases();
  const draw=()=>{$('#recent').innerHTML=recentHTML(all);$('#more').hidden=rfilt(all).length<=ui.recent};
  draw();
  for(const b of document.querySelectorAll('[data-rf]'))b.onclick=()=>{ui.rfilter=b.dataset.rf;ui.recent=12;for(const x of document.querySelectorAll('[data-rf]'))x.setAttribute('aria-pressed',x===b);draw()};
  $('#more').onclick=()=>{ui.recent+=12;draw()};
}

function deferral(v){
  const r=v.rel[ui.rel]||v.latest, t0=pd(r.d), today=now(), age=Math.round((today-t0)/DAY);
  const segs=Array.from({length:30},(_,i)=>`<i class="${(i+1)*3<=age?'on':''}${Math.ceil(age/3)===i+1?' now':''}"></i>`).join('');
  const marks=[14,30,60,90].map(n=>`<span class="tick ${age>=n?'on':''}" style="left:${n/90*100}%"></span>`).join('');
  const pos=Math.min(Math.max(age/90*100,0),100);
  const mine=myDefer();
  const stop=(lbl,n)=>{const at=t0+n*DAY,dd=Math.round((at-today)/DAY),on=dd<=0,me=mine===n;
    return `<div class="${on?'on':''}${me?' mine':''}"><small>${lbl}${on&&n?' ✓':''}${me?' <span class="mine-tag">Your fleet</span>':''}</small><b>${fd(at).slice(0,6)}</b><span class="mute">${n===0?'No deferral':on?(dd===0?'Visible today':`Visible ${-dd} ${dd===-1?'day':'days'} ago`):`in ${dd} ${dd===1?'day':'days'}`}</span></div>`};
  const ths=[0,14,30,60,90]; if(mine!=null&&!ths.includes(mine))ths.push(mine); ths.sort((a,b)=>a-b);
  const stale=staleDays();
  const newer=v.rel[ui.rel-1], n=v.rel.length;
  const pf=D.platforms.find(p=>p.versions.includes(v));
  const guide=pf&&pf.key==='macos'
    ?`<p class="defer-guide"><a href="/updates/?v=${esc(r.v)}">Deferrals, deadlines and install tonight →</a></p>`
    :'';
  return `<div class="secthead"><h2>When deferred devices see ${esc(r.v)}</h2>
    ${deferPicker()}</div>
    ${guide}
    ${stale>1?`<p class="stale">Feed data from ${fd(pd(D.check.slice(0,10)))}, ${stale} days ago: dates may be out of date.</p>`:''}
    <div class="relpick">
      <span class="mute tf">Timeline for</span>
      <button class="step" data-step="1" ${ui.rel>=n-1?'disabled':''} aria-label="Older release">‹<span class="dn"> Older</span></button>
      <select id="relsel" aria-label="Release shown on the timeline">${v.rel.map((x,i)=>`<option value="${i}" ${i===ui.rel?'selected':''}>${esc(x.v)} · ${fd(pd(x.d))}${i?'':' · latest'}</option>`).join('')}</select>
      <button class="step" data-step="-1" ${ui.rel<=0?'disabled':''} aria-label="Newer release"><span class="dn">Newer </span>›</button>
      <span class="cap">${ui.rel===0?'<b>Latest release</b>':`<b>Superseded</b> by ${esc(newer.v)} on ${fd(pd(newer.d))}`} · ${n?`${ui.rel+1} of ${n}`:''} · ${esc(r.k??0)} CVEs${r.x&&r.x.length?` ${kevBadges(r.x)}`:''} <button class="link cap-jump" data-jump="${ui.rel}">Show in history ↓</button></span>
    </div>
    <div class="track">${segs}${marks}${age<=90&&age>=0?`<div class="today${pos>55?' flip':''}" style="left:${pos}%"><span>Today · day ${age}</span></div>`:''}${mine>0&&mine<=90?`<span class="mine-mark" style="left:${mine/90*100}%" title="Your ${mine}-day deferral"></span>`:''}</div>
    ${age>90?`<p class="mono mute">This release is ${age} days old; every deferral window has passed.</p>`:''}
    <div class="stops" style="--n:${ths.length}">${ths.map(n=>stop(n===0?'Released':`${n}-day`,n)).join('')}</div>`;
}

/* CVE tags: exploited first, even grid, long lists collapsed */
const CVE_PREVIEW=24;
function cveListHTML(r,i,hits=[]){
  const x=new Set(r.x||[]), h=new Set(hits), ids=[...r.c].sort((a,b)=>(h.has(b)-h.has(a))||(x.has(b)-x.has(a))||a.localeCompare(b,undefined,{numeric:true}));
  const all=ui.cveAll.has(i), shown=all||ids.length<=CVE_PREVIEW?ids:ids.slice(0,Math.max(CVE_PREVIEW,h.size));
  return `<div class="cves-wrap"><div class="cves-head"><span>${ids.length} CVE${ids.length===1?'':'s'}${(([a,o])=>(a?` · <b class="kev-n" title="${KEV_A}">${a+o} exploited</b>`:'')+(o?` · <b class="kev-n kev-o" title="${esc(KEV_O)}">${o} CISA KEV</b>`:''))(kevSplit([...x]))} addressed in this release${h.size?` · <b class="hit-n">${h.size} match${h.size===1?'':'es'}</b>`:''}</span></div>
    <div class="cves">${shown.map(c=>`<button class="chip ${x.has(c)?appleX(c)?'x':'x kev-o':''}${h.has(c)?' hit':''}" data-cve="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    ${ids.length>CVE_PREVIEW?`<button class="link cve-more" data-cveall="${i}">${all?'Show fewer':`Show all ${ids.length} CVEs`}</button>`:''}</div>`;
}
// "Installable until": GDMF expiration (Apple still offers the release, so MDM can install it)
// Max deferral date (feed ExpirationDate): for the newest release of a line GDMF rolls it daily,
// so it reads "90+ days" until a newer release ships and the date freezes.
const maxDefer=v=>v.latest&&v.latest.roll
  ?{t:'90+ days',tip:`The newest release in its line: a deferral can hold it at least 90 more days (now ${fd(pd(v.exp))}), and that date moves forward until a newer release ships.`}
  :{t:fd(pd(v.exp)),tip:''};
// Newest release of a line ("roll"): GDMF keeps its date at today + 90 and moves it daily, so it
// isn't a deadline yet; the date freezes once a newer release ships.
const tilDays=r=>r&&r.til?Math.round((pd(r.til)-now())/DAY):null;
const tilSoon=r=>!r.roll&&tilDays(r)<=21;
const tilText=r=>{const d=tilDays(r);return d==null||d<0?'':r.roll?'Installable for 90+ days':d===0?'Installable until today':`Installable until ${short(r.til)}`};
const tilTip=r=>r.roll?`Newest release in its line: Apple keeps it installable for at least 90 more days (currently ${fd(pd(r.til))}) and moves that date forward until a newer release ships.`:`Apple still offers this release until ${fd(pd(r.til))}, so MDM can install it until then.`;
const tilLine=r=>{const t=tilText(r);return t?`<small class="til-l${tilSoon(r)?' soon':''}" title="${esc(tilTip(r))}">${t}</small>`:''};
// a CVE matches by id, or by the component / impact the feed gives for it
const cveHit=(c,q)=>{if(c.toLowerCase().includes(q))return true;const d=D.cves&&D.cves[c];return !!d&&((d.m||'').toLowerCase().includes(q)||(d.i||'').toLowerCase().includes(q))};
// the devices of a release whose own device list is in the data (a newer release only some devices
// get, e.g. iOS 26.7.4 for 14 iPads), with CSV copies per build and a download of all builds
function relDevHTML(p,r,i){
  const ids=p&&relIds(r);if(!ids||!ids.length)return '';
  return `<details class="rel-devs" id="rel-devs-${i}"><summary>Supported devices <em>${ids.length}</em></summary>
    <div class="models rel-models">${famGroups(p,ids).map(m=>`<h4><span>${esc(m.f)}</span><em>${Object.keys(m.ids).length}</em></h4>${Object.entries(m.ids).map(([id,n])=>`<div><span>${esc(n)}</span><span class="mono">${esc(id)}</span></div>`).join('')}`).join('')}</div>
    <div class="rel-csv">${Object.keys(r.bdl||{}).map(b=>`<button class="link" data-relcsv="${i}" data-b="${esc(b)}">Copy CSV (${esc(b)})</button>`).join('')}<button class="link" data-reldl="${i}">Download CSV${r.bdl?' (all builds)':''}</button></div></details>`;
}
function rowsHist(v){
  const p=D.platforms.find(x=>x.versions.includes(v));
  const q=ui.q.trim().toLowerCase();
  const rows=v.rel.map((r,i)=>({r,i,hits:q?(r.c||[]).filter(c=>cveHit(c,q)):[]})).filter(({r,hits})=>(ui.filter==='all'||(ui.filter==='x'?r.x&&r.x.length:r.k>0))&&(!q||r.v.toLowerCase().includes(q)||hits.length));
  if(!rows.length)return `<p class="mute">No releases match${q?`. <a class="link" href="/cves/?q=${encodeURIComponent(ui.q.trim())}">Search all Apple CVEs for “${esc(ui.q.trim())}” →</a>`:'.'}</p>`;
  return rows.map(({r,i,hits})=>{const crit=r.p==='critical';return `<details id="rel-${i}" data-i="${i}" class="${!ui.noDefer&&i===ui.rel?'ontl':''}" ${ui.open.has(i)||hits.length?'open':''}><summary>
    <span class="v">${esc(r.v)}${!ui.noDefer&&i===ui.rel?'<span class="tl">On timeline</span>':''}${tilLine(r)}</span><span class="mono c-d">${fd(pd(r.d))}</span><span class="mono c-n">${esc(r.k??0)} CVEs</span>
    <span class="meta">${r.x&&r.x.length?kevBadges(r.x):''}${r.g===0&&i===v.rel.length-1?'<span class="mute">First release</span>':r.g!=null?`<span class="mute">${esc(r.g)} days after previous</span>`:''}</span></summary>
    <div class="body">
      ${r.r||r.s?`<div class="note ${crit?'crit':''}"><b>${esc(r.r||'')}</b><span class="mute">${esc(r.s||'')}</span></div>`:''}
      ${r.t?`<p style="margin:0;color:var(--soft)">${esc(r.t)}</p>`:''}
      ${r.u?`<div class="rel-actions"><a class="adv-btn" href="${esc(safeUrl(r.u,'https://support.apple.com/en-us/100100'))}" target="_blank" rel="noopener">Apple security advisory <svg class="ext" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a><span class="mute">support.apple.com</span></div>`:''}
      ${(r.b||[]).length?`<div class="mono mute" style="font-size:13px">Builds ${esc(r.b.join(' · '))}</div>`:''}
      ${relDevHTML(p,r,i)}
      ${(r.c||[]).length?cveListHTML(r,i,hits):'<span class="mute">No published CVE entries.</span>'}
      ${ui.noDefer||i===ui.rel?'':`<button class="link" data-tl="${i}" style="align-self:flex-start">Show ${esc(r.v)} on the deferral timeline ↑</button>`}
    </div></details>`}).join('');
}

/* Device lists as CSV: build, device id (board ID on macOS), model identifier, marketing name */
const csvCell=x=>{let t=String(x??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t; /* no spreadsheet formulas */return /[",\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
function deviceCSV(p,l,build){
  const dev=p.devices||{}, row=(b,id)=>[b,id,(dev[id]||[id])[0],(dev[id]||[])[1]||''].map(csvCell).join(',');
  const head='build,device_id,model_identifier,marketing_name';
  if(l.bdl){const bs=build?[build]:Object.keys(l.bdl);return [head,...bs.flatMap(b=>(l.bdl[b]||[]).map(id=>row(b,id)))].join('\n')+'\n'}
  if(l.dvl)return ['release,device_id,model_identifier,marketing_name',...l.dvl.map(id=>row(l.v,id))].join('\n')+'\n';
  return '';
}
const hasDevices=l=>!!(l.bdl||l.dvl);
// the newest release when it is newer than the feed's Latest (a release only some devices get,
// e.g. iOS 26.7.4 for 14 iPads), with how many devices get it; null otherwise
function newerRel(v){
  const l=v.latest, r=v.rel[0];
  if(!(r&&r.v!==l.v&&pd(r.d)>pd(l.d)))return null;
  return {r,n:r.dv??(r.bd?Math.max(...Object.values(r.bd)):null)};
}
function dlCSV(text,name){
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv'}));
  const a=Object.assign(document.createElement('a'),{href:url,download:name});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Platforms without MDM/DDM update deferrals: Safari has none, and Apple's SoftwareUpdateSettings
// declaration (where Deferrals live) covers iOS, iPadOS, macOS, tvOS and visionOS, not watchOS.
const NO_DEFER=new Set(['safari','watchos']);
function detailHTML(p,v){
  ui.noDefer=NO_DEFER.has(p.key);
  const l=v.latest, first=p.versions[0]===v, age=Math.round((now()-pd(l.d))/DAY);
  const bsel=ui.build||(l.b||[])[0];
  const bdev=l.bd?l.bd[bsel]:l.dv;
  const mods=modelsOf(p,v),fams=mods?mods.map(m=>m.f):[],nmod=mods?mods.reduce((n,m)=>n+Object.keys(m.ids).length,0):0;
  const kevN=(l.x||[]).length, crit=kevN>0||l.p==='critical';
  const next=ui.noDefer?null:[14,30,60,90].map(n=>({n,dd:n-age})).find(t=>t.dd>0);
  const mineLine=ui.noDefer?'':myDefer()!=null?yourLine(l.d,l.v):yourLine(l.d,l.v,DEFAULT_DEFER,true);
  const nextLine=ui.noDefer?'':mineLine?mineLine:next?`${next.n}-day deferred devices get it in <b>${next.dd} ${next.dd===1?'day':'days'}</b>.`:'Every deferral window has passed: all managed devices can see it.';
  // a newer release only some devices get (feed DeviceScope "device-specific", e.g. iOS 26.7.4 for
  // iPads that can't run iOS 27) is not the feed's Latest; say it exists, next to the Latest
  const nw=newerRel(v), newer=nw&&nw.r, nDev=nw&&nw.n;
  const newerLine=newer?`<div class="ro-newer" role="note"><i aria-hidden="true"></i><div><span><b>${esc(newer.v)}</b> is out for ${nDev?`${nDev} ${nDev===1?'device':'devices'}`:'some devices'} only · ${fd(pd(newer.d))}</span>${relIds(newer)?`<button class="link" data-jump="0" data-to="rel-devs-0">See which ${nDev?`${nDev} `:''}devices ↓</button>`:'<button class="link" data-jump="0">See it in the history ↓</button>'}</div></div>`:'';
  const say=[l.s,l.r].filter(Boolean).map(t=>esc(t.replace(/ - /,': '))+'.').join(' ');
  const readout=`<section class="readout"><div class="wrap"><div class="ro">
    <div class="ro-main">
      <div class="ro-eye"><span>${esc(p.label)} · ${esc(v.name)} · ${first?'Latest':'Current for this version'}</span>${first?'<span class="ro-badge">Recommended</span>':''}</div>
      <div class="ro-ver">${picon(p.key)}<span>${esc(l.v)}</span></div>
      ${newerLine}
      <div class="ro-facts">
        ${(l.b||[]).length?`<div class="ro-bld"><small>${l.b.length===1?'Build':`Builds (${l.b.length})`}</small><span class="builds ro-builds">${l.b.map(b=>`<button class="chip" data-build="${esc(b)}" aria-pressed="${b===bsel}">${esc(b)}</button>`).join('')}</span>${bdev!=null?`<em>${esc(bsel)} · ${devN(p,+bdev)}</em>`:''}${hasDevices(l)?`<span class="ro-csv"><button class="link" data-csv="${l.bdl?esc(bsel):''}">${l.bdl?`Copy CSV (${esc(bsel)})`:'Copy CSV'}</button><button class="link" data-csvdl>${l.bdl&&l.b.length>1?'Download CSV (all builds)':'Download CSV'}</button></span>`:''}</div>`:''}
        <div><small>Released</small><b>${fd(pd(l.d))}</b></div>
        <div><small>CVEs fixed</small><b>${esc(l.k??0)}</b>${kevN?(([a,o])=>(a?`<em class="ro-kev" title="${KEV_A}">${kevN} actively exploited</em>`:'')+(o?`<em class="ro-kev kev-o" title="${esc(KEV_O)}">${o} CISA KEV</em>`:''))(kevSplit(l.x)):''}</div>
        ${v.exp&&!ui.noDefer?(m=>`<div${m.tip?` title="${esc(m.tip)}"`:''}><small>Max deferral date</small><b>${m.t}</b></div>`)(maxDefer(v)):''}
      </div>
    </div>
    <aside class="ro-side">
      <small>Release age</small>
      <div class="ro-age"><b>${age}</b><span>${age===1?'day':'days'}</span></div>
      <p class="ro-since">since ${fd(pd(l.d))}</p>
      ${nextLine?`<p class="ro-next ${mineLine?'mine':''}">${nextLine}</p>`:''}
      ${!ui.noDefer&&myDefer()==null?`<p class="ro-hint">Default 14 days. <a href="#defer">Set your deferral</a> to match your managed devices' DDM settings.</p>`:''}
      ${say?`<div class="ro-status ${crit?'crit':''}"><i></i><p>${say}</p></div>`:''}
      ${l.u?`<a class="adv-btn" href="${esc(safeUrl(l.u,'https://support.apple.com/en-us/100100'))}" target="_blank" rel="noopener">Apple security advisory <svg class="ext" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3 9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`:''}
      ${(v.wn||[]).length?`<p class="wn">${v.wn.map(x=>`<a href="${esc(safeUrl(x.u,'https://support.apple.com/'))}" target="_blank" rel="noopener">${esc(x.t)} ↗</a>`).join('')}</p>`:''}
    </aside>
  </div></div></section>`;
  return `
  <div class="wrap"><nav class="vtabs" aria-label="Versions">${p.versions.map(x=>`<a href="${link(p,x)}" ${x===v?'aria-current="page"':''}>${esc(x.name)}</a>`).join('')}</nav></div>
  ${readout}
  <section class="dsect"><div class="wrap dhead">
    <div class="copy"><div class="eyebrow"><span class="sq"></span>${esc(p.label)} · ${first?'Latest major release':'Older major release'}</div>
      <h1>${esc(v.name)}</h1>
      <p>${[l.r,l.s].filter(Boolean).map(t=>esc(t.replace(/ - /,': '))+'.').join(' ')}</p></div>
    <div class="facts">
      <div class="kv"><span>Latest</span><span class="big">${esc(l.v)}</span></div>
      ${(l.b||[]).length?`<div class="kv"><span>Builds</span><span class="builds">${l.b.map(b=>`<button class="chip" data-build="${esc(b)}" aria-pressed="${b===bsel}">${esc(b)}</button>`).join('')}</span></div>`:''}
      ${bdev!=null?`<div class="kv"><span>${esc(bsel)}</span><span>${devN(p,+bdev)}</span></div>`:''}
      <div class="kv"><span>Released</span><span>${fd(pd(l.d))} · ${age} days</span></div>
      <div class="kv"><span>CVEs fixed</span><span>${esc(l.k??0)} ${l.x&&l.x.length?kevBadges(l.x):''}</span></div>
      ${v.exp&&!ui.noDefer?(m=>`<div class="kv"${m.tip?` title="${esc(m.tip)}"`:''}><span>Max deferral date</span><span>${m.t}</span></div>`)(maxDefer(v)):''}
    </div>
  </div></section>
  ${ui.noDefer?'':`<section><div class="wrap" id="defer">${deferral(v)}</div></section>`}
  <section><div class="wrap grid2">
    <div class="hist" id="history">
      <div class="secthead"><h2>Security history</h2><span class="mono mute">${v.rel.length} releases</span></div>
      <div class="tools">
        <div class="seg" role="group" aria-label="Filter">${[['all','All'],['x','Exploited'],['c','With CVEs']].map(([k,t])=>`<button data-f="${k}" aria-pressed="${ui.filter===k}">${t}</button>`).join('')}</div>
        <input type="search" id="q" placeholder="Version, CVE or component" value="${esc(ui.q)}" aria-label="Search releases">
        <button class="link" id="exp">Expand all</button><button class="link" id="col">Collapse all</button>
      </div>
      <div id="hist">${rowsHist(v)}</div>
    </div>
    <div class="side">
      ${p.xp?`<div class="box"><h3>XProtect</h3>
        <div class="kv"><span>Definitions</span><span class="big" style="font-size:40px">${esc(p.xp.def)}</span></div>
        <div class="kv mono"><span>Framework</span><span>${esc(p.xp.fw)}</span></div>
        <div class="kv mono"><span>Plugin service</span><span>${esc(p.xp.ps)}</span></div>
        <div class="kv mono"><span>Released</span><span>${fd(pd(p.xp.date))} · ${Math.round((now()-pd(p.xp.date))/DAY)}d</span></div></div>`:''}
      ${mods?`<div class="box"><h3>${p.key==='macos'?'Supported Macs':'Supported devices'} <span class="h-count">${nmod}</span></h3>
        <div class="tools" style="padding:4px 0 10px"><select id="fam" aria-label="Model family"><option value="">All families (${nmod})</option>${fams.map(f=>`<option ${f===ui.fam?'selected':''}>${esc(f)}</option>`).join('')}</select><button class="btn-quiet" id="mcsv">Copy CSV</button></div>
        <div class="models" id="models">${modelsHTML(p,v)}</div></div>`:''}
      ${pkHTML(p,v)}
      <div class="box feedbox"><h3>Feed</h3>
        <a class="fb-url mono" href="${feedURL(p.key)}" target="_blank" rel="noopener" title="${feedURL(p.key)}">${p.key}_data_feed.json</a>
        <div class="ic-actions"><button class="btn-primary" data-copy="${feedURL(p.key)}" data-label="Copy feed URL">Copy feed URL</button><a class="btn-quiet" href="${feedURL(p.key)}" target="_blank" rel="noopener">Open ↗</a></div>
        <p class="fb-note">Served from SOFA's Cloudflare cache. Point your tooling at this URL.</p><a class="fb-doc" href="/feed/">How to use the feed →</a>
        ${p.check?`<div class="kv mono"><span>Last check</span><span>${esc(p.check.slice(0,10))}</span></div>`:''}
        <div class="kv mono"><span>Hash</span><span>${esc((p.hash||'').slice(0,12))}…</span></div></div>
      ${p.inst?`<div class="box" id="inst">${instHTML(p,v)}</div>`:''}
    </div>
  </div></section>`;
}
function detail(p,v){$('#app').innerHTML=detailHTML(p,v);bindDetail(p,v)}

function instState(p,v){
  const major=s=>String(s).split('.')[0], here=major(v.latest.v);
  const all=[{...p.inst.latest,lat:1},...p.inst.prev.filter(u=>u.b!==p.inst.latest.b)];
  const devs=b=>{for(const x of p.versions)for(const r of [x.latest,...x.rel])if(r.bd&&r.bd[b]!=null)return {n:r.bd[b],of:Object.keys(r.bd).length};return null};
  const list=ui.instAll?all:all.filter(u=>major(u.v)===here);
  const u=list.find(x=>x.b===ui.instB)||list[0];
  return {major,here,all,list,u,dv:u&&devs(u.b),ipswHere:ui.instAll||major(p.inst.ipsw.v)===here};
}
function instHTML(p,v){
  if(!p.inst)return '';
  const {major,here,all,list,u,dv,ipswHere}=instState(p,v);
  const appName=u?`Install ${u.t.replace(/^macOS \d+ /,'macOS ')}.app`:'';
  const hw=dv?(dv.of>1?`${devN(p,dv.n)} · one of ${dv.of} builds`:'All supported Macs'):'Not listed';
  return `<h3>Installers</h3>
    <div class="seg" role="group" aria-label="Which installers">${[[false,`${esc(v.name)} (${all.filter(x=>major(x.v)===here).length})`],[true,`All macOS (${all.length})`]].map(([k,t])=>`<button data-ia="${k}" aria-pressed="${ui.instAll===k}">${t}</button>`).join('')}</div>
    ${list.length?`<div class="ilist" role="listbox" aria-label="Installers">${list.map(x=>`<button role="option" data-ib="${esc(x.b)}" aria-selected="${x===u}"><span class="il-text"><b>${esc(x.v)}</b><span class="il-sub"><span class="mono">${esc(x.b)}</span> · ${fd(pd(x.d))}</span></span>${x.lat?'<span class="tl">Latest</span>':''}</button>`).join('')}</div>`
      :'<p class="mute il-empty">The feed has no full installer for this version.</p>'}
    ${u?`<div class="icard">
      <div class="ic-head"><b>macOS ${esc(u.v)}</b><span class="mono">${esc(u.b)}</span>${u.lat?'<span class="tl">Latest</span>':''}</div>
      <dl class="ic-facts"><div><dt>Hardware</dt><dd>${esc(hw)}</dd></div><div><dt>Posted</dt><dd>${fd(pd(u.d))}</dd></div><div><dt>Size</dt><dd>${u.sz?(u.sz/1e9).toFixed(2)+' GB':'—'}</dd></div></dl>
      <p class="what">InstallAssistant.pkg puts <b>${esc(appName)}</b> in /Applications. Use it to upgrade, erase and install (<span class="mono">startosinstall</span>) or make a bootable USB (<span class="mono">createinstallmedia</span>).</p>
      <div class="ic-actions"><a class="btn-primary" href="${esc(safeUrl(u.u,'https://support.apple.com/en-us/102662'))}" target="_blank" rel="noopener">Download installer</a><button class="btn-quiet" id="icopy">Copy URL</button></div>
    </div>`:''}
    ${ipswHere?`<div class="ipsw-card"><div class="ip-head"><span>Restore image (IPSW)</span><a class="link" href="${esc(safeUrl(p.inst.ipsw.u,'https://support.apple.com/en-us/102662'))}" target="_blank" rel="noopener">Download ↗</a></div><b class="mono">${esc(p.inst.ipsw.v)} · ${esc(p.inst.ipsw.b)}</b><p class="what">Apple silicon only. Restores a Mac in DFU mode with Apple Configurator, or creates a macOS virtual machine.</p></div>`:''}`;
}
const FAM_RX=[[/^iPhone/,'iPhone'],[/^iPad mini/,'iPad mini'],[/^iPad Air/,'iPad Air'],[/^iPad Pro/,'iPad Pro'],[/^iPad/,'iPad'],[/^iPod/,'iPod touch'],[/^Apple Watch Ultra/,'Apple Watch Ultra'],[/^Apple Watch SE/,'Apple Watch SE'],[/^Apple Watch/,'Apple Watch Series'],[/^Apple TV/,'Apple TV'],[/^Vision Pro/,'Vision Pro']];
const ID_FAM={iPhone:'iPhone',iPad:'iPad',iPod:'iPod touch',AppleTV:'Apple TV',Watch:'Apple Watch',RealityDevice:'Vision Pro'};
// v.models exists for macOS; other platforms get the same shape from the release's device list
function modelsOf(p,v){
  if(v.models)return v.models;
  const ids=v.latest&&v.latest.dvl;if(!ids||!ids.length)return null;
  return famGroups(p,ids);
}
// device ids grouped by model family (iPad Pro, iPhone …), for any release's device list
const relIds=r=>r.dvl||(r.bdl?[...new Set(Object.values(r.bdl).flat())]:null);
function famGroups(p,ids){
  const dev=p.devices||{},groups=new Map();
  for(const id of ids){const n=(dev[id]||[])[1]||id,f=(FAM_RX.find(([rx])=>rx.test(n))||[])[1]||ID_FAM[id.replace(/[\d,]+$/,'')]||'Other';
    if(!groups.has(f))groups.set(f,{});groups.get(f)[id]=n}
  const rank=f=>{const i=FAM_RX.findIndex(([,n])=>n===f);return i<0?99:i};
  return [...groups].sort((a,b)=>rank(a[0])-rank(b[0])).map(([f,ids])=>({f,ids}));
}
// macOS product keys, for AutoInstallProductKeys (install tonight) and the legacy MDM
// ScheduleOSUpdate command. The card has its own release and build pickers,
// so older releases of this major stay reachable after a newer one ships.
const PK_RX=/^MSU_UPDATE_([0-9A-Za-z]+)_(patch|full)_([0-9.]+)_(minor|major)$/;
const vdesc=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){const d=(y[i]||0)-(x[i]||0);if(d)return d}return 0};
function pkAll(p,v){
  const major=String(v.latest.v).split('.')[0],out=[];
  for(const [from,keys] of Object.entries(p.pk||{}))for(const k of keys){const m=k.match(PK_RX);if(m&&m[3].split('.')[0]===major)out.push({k,b:m[1],t:m[2],v:m[3],path:m[4],from})}
  return out;
}
// which Macs a build is for: hardware-specific builds are named, the widest build is "all other"
function pkWho(p,v,rel,b){
  const rr=v.rel.find(x=>x.v===rel), bd=rr&&rr.bd||{}, n=bd[b];
  if(n==null)return '';
  const top=Math.max(...Object.values(bd)), narrower=Object.values(bd).some(x=>x<top);
  const ids=(rr.bds||{})[b]||(v.latest.v===rel&&v.latest.bdl||{})[b];
  const mac=k=>`${k} ${k===1?'Mac':'Macs'}`;
  if(n<top&&ids&&ids.length){
    const counts=new Map();for(const id of ids){const d=(p.devices||{})[id],nm=d&&(d[1]||d[0])||id;counts.set(nm,(counts.get(nm)||0)+1)}
    return `${mac(n)}: ${[...counts].map(([nm,k])=>`${esc(nm)}${k>1?` ×${k}`:''}`).join(', ')}`;
  }
  return narrower&&n===top?`${mac(n)}: all other supported Macs`:mac(n);
}
function pkInner(all,p,v){
  const rels=[...new Set(all.map(x=>x.v))].sort(vdesc), rel=rels.includes(ui.pkRel)?ui.pkRel:rels[0];
  const inRel=all.filter(x=>x.v===rel), cnt=b=>inRel.filter(x=>x.b===b).length;
  const builds=[...new Set(inRel.map(x=>x.b))].sort((a,b)=>cnt(b)-cnt(a)||a.localeCompare(b)), bld=builds.includes(ui.pkB)?ui.pkB:builds[0];
  const groups=new Map();
  for(const x of inRel.filter(x=>x.b===bld)){const g=`${x.path}|${x.from}`;if(!groups.has(g))groups.set(g,[]);groups.get(g).push(x)}
  const order=[...groups.keys()].sort((a,b)=>{const[pa,fa]=a.split('|'),[pb,fb]=b.split('|');return pa===pb?Number(fb)-Number(fa):pa==='minor'?-1:1});
  return `<h3>Product keys</h3>
    <p class="fb-note">Write them to <span class="mono">AutoInstallProductKeys</span> to install tonight. Legacy MDM: the <span class="mono">ScheduleOSUpdate</span> command. <a href="/updates/?v=${esc(rel)}&amp;b=${esc(bld)}">Plan it →</a></p>
    <div class="pk-ctl"><select id="pkrel" aria-label="Release">${rels.map((r,i)=>`<option value="${esc(r)}" ${r===rel?'selected':''}>${esc(r)}${i?'':' · latest'}</option>`).join('')}</select>
      ${builds.length>1?`<div class="seg" role="group" aria-label="Build">${builds.map(x=>`<button data-pkb="${esc(x)}" aria-pressed="${x===bld}" class="mono">${esc(x)}</button>`).join('')}</div>`:`<span class="pk-b mono">Build ${esc(bld)}</span>`}</div>
    ${(w=>w?`<p class="pk-who">For ${w}</p>`:'')(pkWho(p,v,rel,bld))}
    ${(rr=>!rr||!('til' in rr)&&!D.gdmf?'':tilText(rr)?`<p class="pk-til${tilSoon(rr)?' soon':''}">${rr.roll?`Installable for at least 90 more days. The date (now ${short(rr.til)}) moves forward until a newer release ships.`:`${tilText(rr)}. MDM can install it with these keys until then.`}</p>`:'<p class="pk-til gone">No longer offered by Apple. These keys won\'t install.</p>')(v.rel.find(x=>x.v===rel))}
    <div class="pk-list">${order.map(g=>{const[path,from]=g.split('|'),rows=groups.get(g).sort((a,b)=>a.t===b.t?0:a.t==='patch'?-1:1);
      return `<h4><span>${path==='minor'?'Update':'Upgrade'} from ${esc(from)}.x</span><em>${path}</em></h4>${rows.map(r=>`<div class="pk-row"><small>${r.t==='patch'?'Patch':'Full'}</small><code title="${esc(r.k)}">${esc(r.k).replace(/_/g,'_<wbr>')}</code><button class="btn-quiet" data-copy="${esc(r.k)}" data-label="Copy">Copy</button></div>`).join('')}`}).join('')}</div>`;
}
function pkHTML(p,v){const all=pkAll(p,v);return all.length?`<div class="box pkbox" id="pk">${pkInner(all,p,v)}</div>`:''}
function modelsCSV(p,v){
  const ms=(modelsOf(p,v)||[]).filter(m=>!ui.fam||m.f===ui.fam);
  return ['family,model_identifier,marketing_name',...ms.flatMap(m=>Object.entries(m.ids).map(([id,n])=>[m.f,id,n].map(csvCell).join(',')))].join('\n')+'\n';
}
function modelsHTML(p,v){
  const ms=(modelsOf(p,v)||[]).filter(m=>!ui.fam||m.f===ui.fam);
  return ms.map(m=>`${ui.fam?'':`<h4><span>${esc(m.f)}</span><em>${Object.keys(m.ids).length}</em></h4>`}${Object.entries(m.ids).map(([id,n])=>`<div><span>${esc(n)}</span><span class="mono">${esc(id)}</span></div>`).join('')}`).join('');
}
function bindDetail(p,v){
  const hint=document.querySelector('.ro-hint a');
  if(hint)hint.onclick=e=>{e.preventDefault();const box=$('.mydef'),sel=$('#mydefer');if(!box)return;
    const sec=$('#defer'), hdr=document.querySelector('header.top');
    const off=(hdr&&getComputedStyle(hdr).position==='sticky'?hdr.offsetHeight:0)+16;
    window.scrollTo({top:sec.getBoundingClientRect().top+scrollY-off,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    box.classList.remove('flash');void box.offsetWidth;box.classList.add('flash');
    setTimeout(()=>sel?.focus({preventScroll:true}),350)};
  const l0=v.latest;
  for(const b of document.querySelectorAll('[data-csv]'))b.onclick=async()=>{const t=b.textContent;
    try{await navigator.clipboard.writeText(deviceCSV(p,l0,b.dataset.csv||null));b.textContent='Copied'}catch(e){b.textContent='Copy blocked'}
    setTimeout(()=>{b.textContent=t},1600)};
  for(const b of document.querySelectorAll('[data-csvdl]'))b.onclick=()=>dlCSV(deviceCSV(p,l0,null),`sofa-${p.key}-${l0.v}-devices.csv`);
  const hist=()=>{$('#hist').innerHTML=rowsHist(v)};
  for(const b of document.querySelectorAll('[data-build]'))b.onclick=()=>{ui.build=b.dataset.build;detail(p,v)};
  const setRel=i=>{if(!$('#defer'))return;ui.rel=Math.min(Math.max(i,0),v.rel.length-1);$('#defer').innerHTML=deferral(v);bindDefer();hist()};
  const bindDefer=()=>{
    const s=$('#relsel');if(s)s.onchange=e=>setRel(+e.target.value);
    for(const b of document.querySelectorAll('[data-step]'))b.onclick=()=>setRel(ui.rel+ +b.dataset.step);
    const ms=$('#mydefer'), mn=$('#mydefer-n');
    if(ms)ms.onchange=()=>{const x=ms.value;
      if(x==='custom'){mn.hidden=false;mn.focus();return}
      ui.myDefer=x===''?null:+x;save();detail(p,v);$('#defer')?.scrollIntoView({block:'nearest'})};
    if(mn)mn.onchange=()=>{const d=Math.round(+mn.value);if(d>=1&&d<=90){ui.myDefer=d;save();detail(p,v);$('#defer')?.scrollIntoView({block:'nearest'})}};
  };
  bindDefer();
  $('#app').onclick=e=>{
    const ca=e.target.closest('[data-cveall]');
    if(ca){const i=+ca.dataset.cveall;ui.cveAll.has(i)?ui.cveAll.delete(i):ui.cveAll.add(i);hist();return}
    const t=e.target.closest('[data-tl]');
    if(t){setRel(+t.dataset.tl);$('#defer').scrollIntoView({block:'start'});return}
    const rc=e.target.closest('[data-relcsv]');
    if(rc){const t=rc.textContent;navigator.clipboard.writeText(deviceCSV(p,v.rel[+rc.dataset.relcsv],rc.dataset.b)).then(()=>{rc.textContent='Copied'},()=>{rc.textContent='Copy blocked'});setTimeout(()=>{rc.textContent=t},1600);return}
    const rd=e.target.closest('[data-reldl]');
    if(rd){const r=v.rel[+rd.dataset.reldl];dlCSV(deviceCSV(p,r,null),`sofa-${p.key}-${r.v}-devices.csv`);return}
    const j=e.target.closest('[data-jump]');
    if(j){const i=+j.dataset.jump;ui.filter='all';ui.q='';ui.open.add(i);hist();for(const x of document.querySelectorAll('[data-f]'))x.setAttribute('aria-pressed',x.dataset.f==='all');$('#q').value='';const to=j.dataset.to&&$('#'+j.dataset.to);if(to&&to.tagName==='DETAILS')to.open=true;(to||$('#rel-'+i))?.scrollIntoView({block:'center'})}
  };
  for(const b of document.querySelectorAll('[data-f]'))b.onclick=()=>{ui.filter=b.dataset.f;for(const x of document.querySelectorAll('[data-f]'))x.setAttribute('aria-pressed',x===b);hist()};
  $('#q').oninput=e=>{ui.q=e.target.value;hist()};
  $('#exp').onclick=()=>{v.rel.forEach((_,i)=>ui.open.add(i));hist()};
  $('#col').onclick=()=>{ui.open.clear();hist()};
  $('#hist').addEventListener('toggle',e=>{const i=+e.target.dataset.i;e.target.open?ui.open.add(i):ui.open.delete(i)},true);
  if(p.inst){
    const draw=()=>{
      $('#inst').innerHTML=instHTML(p,v);
      const {u}=instState(p,v);
      for(const b of document.querySelectorAll('[data-ib]'))b.onclick=()=>{ui.instB=b.dataset.ib;draw();$('#inst [aria-selected=true]')?.focus()};
      for(const b of document.querySelectorAll('[data-ia]'))b.onclick=()=>{ui.instAll=b.dataset.ia==='true';ui.instB=null;draw()};
      const c=$('#icopy');if(c&&u)c.onclick=async()=>{try{await navigator.clipboard.writeText(safeUrl(u.u,''));c.textContent='Copied'}catch(e){c.textContent='Copy blocked: use the link'}};
    };draw()}
  const mc=$('#mcsv');if(mc)mc.onclick=async()=>{try{await navigator.clipboard.writeText(modelsCSV(p,v));mc.textContent='Copied'}catch(e){mc.textContent='Copy blocked'}setTimeout(()=>{mc.textContent='Copy CSV'},1600)};
  const pk=$('#pk');if(pk){const all=pkAll(p,v),draw=()=>{pk.innerHTML=pkInner(all,p,v);
    $('#pkrel').onchange=e=>{ui.pkRel=e.target.value;ui.pkB=null;draw();$('#pkrel').focus()};
    for(const x of pk.querySelectorAll('[data-pkb]'))x.onclick=()=>{ui.pkB=x.dataset.pkb;draw();pk.querySelector(`[data-pkb="${ui.pkB}"]`)?.focus()}};draw()}
  if(modelsOf(p,v)){const draw=()=>{$('#models').innerHTML=modelsHTML(p,v)};
    $('#fam').onchange=e=>{ui.fam=e.target.value;draw()};draw()}
}

export function boot(){
try{const s=JSON.parse(localStorage.getItem('sofa-proto')||'{}');if(s.pal==='cobalt'||s.pal==='amethyst')ui.pal=s.pal;if(s.mode)ui.mode=s.mode;if(Number.isInteger(s.defer)&&s.defer>=0&&s.defer<=90)ui.myDefer=s.defer}catch(e){}
ui.open=new Set([0]);
// CVE side panel. Before data.json has arrived (slow networks) it shows a skeleton
// and fills in as soon as the data lands.
let pendingCve=null;
function showCve(id){
  for(const x of document.querySelectorAll('[data-cve]'))x.setAttribute('aria-pressed',x.dataset.cve===id);
  if(!D){pendingCve=id;
    $('#cve').innerHTML=`<button class="x" id="cvex" aria-label="Close">×</button>
      <div class="eyebrow">CVE</div><h3 style="font:800 24px var(--disp);margin:10px 0 6px">${esc(id)}</h3>
      <div class="sk-stack" role="status" aria-busy="true" aria-label="Loading CVE details"><span class="sk" style="width:55%"></span><span class="sk" style="width:96%"></span><span class="sk" style="width:88%"></span><span class="sk" style="width:70%"></span><span class="sk" style="width:40%"></span></div>`;
  }else{pendingCve=null;const d=D.cves[id];
    $('#cve').innerHTML=`<button class="x" id="cvex" aria-label="Close">×</button>
      <div class="eyebrow">${d&&d.a?`<span class="kev" title="${KEV_A}">Actively exploited</span>`:d&&(d.e||d.kp)?`<span class="kev kev-o" title="${esc(KEV_O)}">CISA KEV</span>`:'CVE'}</div>
      <h3 style="font:800 24px var(--disp);margin:10px 0 6px">${esc(id)}</h3>
      ${d?`<div class="kv"><span>Component</span><span>${esc(d.m||'—')}</span></div>
        <p style="margin:10px 0"><b>${esc(d.i||'')}</b></p><p class="mute" style="margin:0 0 10px">${esc(d.de||'')}</p>
        ${d.kp?`<div class="kv mono"><span>CISA KEV</span><span>${esc(d.kp)}</span></div><div class="kv mono"><span>Added · due</span><span>${esc(d.ka||'')} · ${esc(d.kd||'')}</span></div>`:''}`
        :'<p class="mute">The feed carries no details for this CVE.</p>'}
      <p class="cv-links"><a class="link" href="https://nvd.nist.gov/vuln/detail/${encodeURIComponent(id)}" target="_blank" rel="noopener">NVD ↗</a><span><a class="link" href="https://radar.cloudflare.com/zero-wire/cves/${encodeURIComponent(id)}" target="_blank" rel="noopener">Cloudflare Radar ↗</a> <span class="cv-hint">(CVSS, EPSS)</span></span></p>`;
  }
  $('#cve').hidden=false;$('#cvex').onclick=()=>{$('#cve').hidden=true;pendingCve=null};
}
document.addEventListener('click',e=>{
  const c=e.target.closest('[data-cve]');
  if(c){e.preventDefault();showCve(c.dataset.cve)}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#cve').hidden=true});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;
  try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied'}catch(err){b.textContent='Copy blocked'}
  setTimeout(()=>{b.textContent=b.dataset.label||'Copy URL'},1600)});
for(const b of document.querySelectorAll('.dirs button'))b.onclick=()=>setDir(b.dataset.d);
$('#pal-toggle').onclick=()=>{ui.pal=ui.pal==='cobalt'?'amethyst':'cobalt';applyTheme();save()};
$('#mode-toggle').onclick=()=>{ui.mode=document.body.dataset.mode==='dark'?'light':'dark';applyTheme();save()};
sysDark=matchMedia('(prefers-color-scheme: dark)');
sysDark.addEventListener('change',applyTheme);
applyTheme();
setDir(ui.dir);
fetch('/data.json',{cache:'no-cache'}).then(r=>r.json()).then(j=>{const open=pendingCve&&!$('#cve').hidden?pendingCve:null;useData(j);if(open)showCve(open)}).catch(()=>{/* keep the pre-rendered page */});
}

/* Build time (Astro): render a page from the feed snapshot */
export function ssr(data,page){
  D=data;ui.open=new Set([0]);ui.rel=0;ui.build=null;ui.filter='all';ui.q='';ui.instB=null;ui.instAll=false;ui.fam='';ui.pkRel=null;ui.pkB=null;ui.noDefer=false;
  const hit=findPage(page);
  return {main:hit?detailHTML(hit.p,hit.v):overviewHTML(),nav:navHTML(hit&&hit.p),title:hit?`${hit.v.name} · ${hit.p.label}`:'SOFA'};
}
export function pagePaths(data){return data.platforms.flatMap(p=>p.versions.map(v=>({platform:p.key,version:vslug(v)})))}

// Notification banner (SOFA 2.0's notifications.json). Rendered at build time with every
// notice that has not expired yet, all hidden; an inline script right after it shows the
// first one the reader has not dismissed, before paint, so slow networks see no jump.
// msg is sanitized by scripts/build-data.mjs (only strong/b/em/i/br survive).
export function noticeHTML(data){
  const t=Date.now(), list=(data.notices||[]).filter(n=>!n.exp||Date.parse(n.exp)>t).sort((a,b)=>(b.pri||0)-(a.pri||0));
  if(!list.length)return '';
  const x='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';
  // site paths stay relative (old 2.0 paths redirect); anything else must be https
  const rel=u=>/^\/(?!\/)[A-Za-z0-9/_.~%#?=&-]*$/.test(u);
  return list.map(n=>{const href=n.link?(rel(n.link)?n.link:safeUrl(n.link,'')):'',ext=href&&!rel(href);
    return `<div class="notice" role="region" aria-label="Announcement" data-id="${esc(n.id)}" data-exp="${esc(n.exp||'')}" data-once="${n.once?1:0}" hidden><div class="wrap notice-in">
      <p>${n.msg}</p>${href?`<a class="notice-link" href="${esc(href)}"${ext?' target="_blank" rel="noopener"':''}>${esc(n.lt||'Learn more')} →</a>`:''}
      <button class="notice-x" type="button" aria-label="${esc(n.dt||'Dismiss')}">${x}</button></div></div>`}).join('');
}

// shared with the CVE search page
export {esc,safeUrl,csvCell,picon,link,modelsOf};
export function navFor(data,cur){D=data;return navHTML(cur)}
