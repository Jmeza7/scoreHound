// Genera las 3 exploraciones visuales de scoreHound a partir de data/*.json.
// Uso: node explorations/build.mjs
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.resolve(here, '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'data', f), 'utf8'));

const meta = read('meta.json');
const slugs = ['laliga', 'premier', 'championship', 'champions', 'nfl', 'nba'];
const leagues = slugs.map((slug) => ({ slug, ...read(`${slug}.json`) })).sort((a, b) => a.order - b.order);
// Portada: lo más reciente primero; a igual fecha, orden de la liga.
const today = [...leagues].sort((a, b) => b.updated.localeCompare(a.updated) || a.order - b.order);
const usSport = (lg) => lg.slug === 'nfl' || lg.slug === 'nba';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const sign = (g) => (g.hs > g.as ? '1' : g.hs < g.as ? '2' : 'X');
const navLabel = { laliga: 'LaLiga', premier: 'Premier', championship: 'Championship', champions: 'Champions', nfl: 'NFL', nba: 'NBA' };

const icon = {
  play: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor"/></svg>',
  search: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10.2 10.2 14 14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  arrow: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function video(m, cls = 'vid') {
  const official = m.videoKind === 'oficial';
  return `<a class="${cls}${official ? '' : ' is-search'}" href="${esc(m.video)}" target="_blank" rel="noopener">${official ? icon.play : icon.search}<span>${official ? 'Ver highlights' : 'Buscar highlights'}</span><span class="sr"> de ${esc(m.home)} – ${esc(m.away)} (se abre en una pestaña nueva)</span></a>`;
}

function table(lg, group, gi) {
  const cols = lg.standings.columns;
  const id = `${lg.slug}-t${gi}`;
  const cap = group.name || `Clasificación de ${lg.name}`;
  const rows = group.rows
    .map((r) => {
      const z = r.zone || '';
      const zl = lg.standings.legend.find((l) => l.zone === z)?.label;
      return `<tr${z ? ` data-z="${z}"` : ''}><td class="pos"><span class="zm" data-z="${z}"${zl ? ` title="${esc(zl)}"` : ''}></span>${r.pos}${zl ? `<span class="sr"> (${esc(zl)})</span>` : ''}</td><th scope="row" class="team">${esc(r.team)}</th>${r.cells
        .map((c, i) => `<td${i === r.cells.length - 1 ? ' class="last"' : ''}>${esc(c)}</td>`)
        .join('')}</tr>`;
    })
    .join('');
  return `<div class="tbl" role="region" aria-labelledby="${id}" tabindex="0"><table><caption id="${id}">${esc(cap)}</caption><thead><tr><th scope="col" class="pos"><abbr title="Posición">#</abbr></th><th scope="col" class="team">Equipo</th>${cols
    .map((c) => `<th scope="col">${esc(c)}</th>`)
    .join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function legend(lg) {
  return `<ul class="legend">${lg.standings.legend.map((l) => `<li><span class="zm" data-z="${l.zone}" aria-hidden="true"></span>${esc(l.label)}</li>`).join('')}</ul>`;
}

const standings = (lg) =>
  `<div class="groups">${lg.standings.groups.map((g, i) => table(lg, g, i)).join('')}</div>${legend(lg)}<p class="fine">${esc(lg.standingsNote)}</p>`;

function nav(dir) {
  const items = [['hoy', 'Hoy'], ...leagues.map((l) => [l.slug, navLabel[l.slug]])];
  return `<nav class="dock" aria-label="Competiciones"><ul>${items.map(([s, t]) => `<li><a href="#${s}" data-lg="${s}">${t}</a></li>`).join('')}</ul></nav>`;
}

const navScript = `<script>
(() => {
  const sync = () => {
    const id = location.hash.slice(1) || 'hoy';
    document.querySelectorAll('.dock a').forEach((a) => (a.dataset.lg === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    document.querySelector('.dock a[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    window.scrollTo(0, 0);
  };
  addEventListener('hashchange', sync); sync();
})();
</script>`;

const baseCss = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-padding-top:120px}
body{margin:0;background:var(--ground);color:var(--ink);font-family:var(--body);font-size:16px;line-height:1.5;-webkit-font-smoothing:antialiased}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.screen{display:none}
.screen:target,main:not(:has(.screen:target)) #hoy{display:block}
.ic{width:1em;height:1em;flex:none}
.tbl{overflow-x:auto;overscroll-behavior-x:contain}
table{border-collapse:separate;border-spacing:0;width:100%;font-variant-numeric:tabular-nums}
caption{text-align:left}
th.team,td.pos{position:sticky;z-index:1}
td.pos{left:0}
th.team{left:var(--pos-w,44px)}
td.pos,th.pos{width:var(--pos-w,44px);min-width:var(--pos-w,44px)}
.legend{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:6px 18px}
.legend li{display:flex;align-items:center;gap:8px}
ul{margin:0}
.dock ul{list-style:none;padding:0;display:flex;overflow-x:auto;scrollbar-width:none}
.dock ul::-webkit-scrollbar{display:none}
.dock a{display:block;white-space:nowrap;text-decoration:none}
a:focus-visible,.tbl:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`;

function page(dir, body) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>scoreHound · ${dir.title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${dir.fonts}">
<style>${baseCss}${dir.css}</style>
</head>
<body class="${dir.id}">
${body}
</body>
</html>
`;
}

/* ------------------------------------------------------------------ */
/* A · Videomarcador                                                   */
/* ------------------------------------------------------------------ */
const A = {
  id: 'dir-a',
  file: 'a-videomarcador.html',
  title: 'Videomarcador',
  fonts:
    'https://fonts.googleapis.com/css2?family=Doto:wght@700;900&family=Atkinson+Hyperlegible+Next:wght@400;500;700;800&display=swap',
  css: `
:root{--body:"Atkinson Hyperlegible Next",system-ui,sans-serif;--led-font:"Doto",monospace;
--ground:#e4e7e3;--ink:#121513;--muted:#4a524d;--line:#c9cfc9;--panel:#0f1210;--panel-2:#171b18;--panel-line:#262c27;--p-ink:#eef1ec;--p-muted:#a3aca5;--focus:#0f1210;--led:#ffbf3c;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--ground:#060706;--ink:#e8ece7;--muted:#9ea7a0;--line:#222823;--panel:#111412;--panel-2:#191d1a;--panel-line:#272d28;--focus:#ffbf3c;color-scheme:dark}}
[data-lg=hoy]{--led:#ffbf3c}[data-lg=laliga]{--led:#ff6f42}[data-lg=premier]{--led:#c99bff}[data-lg=championship]{--led:#62bcff}[data-lg=champions]{--led:#9fb4ff}[data-lg=nfl]{--led:#ff6268}[data-lg=nba]{--led:#ffa640}
::selection{background:var(--led);color:#0f1210}
body{padding-bottom:calc(72px + env(safe-area-inset-bottom))}
.wrap{max-width:1160px;margin:0 auto;padding-inline:16px}
.dots{background-color:var(--panel);background-image:radial-gradient(circle at center,rgb(255 255 255/.045) 1.1px,transparent 1.5px);background-size:7px 7px}
.mast{color:var(--p-ink)}
.mast .wrap{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-block:14px 12px}
.brand{font-family:var(--led-font);font-weight:900;font-size:30px;line-height:1;color:var(--led);letter-spacing:.02em;margin:0;text-shadow:0 0 14px color-mix(in oklab,var(--led) 45%,transparent)}
.stamp{font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--p-muted);text-align:right;font-variant-numeric:tabular-nums}
.dock{position:fixed;inset:auto 0 0;z-index:20;background:var(--panel);border-top:1px solid var(--panel-line);padding-bottom:env(safe-area-inset-bottom)}
.dock ul{gap:2px;padding:8px 10px;max-width:1160px;margin:0 auto}
.dock a{color:var(--p-muted);font-weight:700;font-size:15px;padding:10px 12px 12px;border-radius:6px;position:relative}
.dock a:hover{color:var(--p-ink)}
.dock a[aria-current]{color:var(--led)}
.dock a[aria-current]::after{content:"";position:absolute;left:12px;right:12px;bottom:4px;height:3px;background:radial-gradient(circle,var(--led) 1.2px,transparent 1.6px) 0 0/5px 3px repeat-x}
.dock a:focus-visible{outline-color:var(--led)}
@media (min-width:900px){body{padding-bottom:0}.dock{position:sticky;top:0;inset:auto;border-top:0;border-bottom:1px solid var(--panel-line)}}

.lede{padding-block:4px 22px}
.lede p{margin:0;max-width:34ch;font-size:clamp(21px,2.4vw,28px);line-height:1.28;font-weight:700;color:var(--p-ink);text-wrap:balance}
.lede small{display:block;margin-top:10px;font-size:13px;color:var(--p-muted)}
.blk{padding-block:26px 6px}
.blk-h{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:0 0 12px}
.blk-h h2{margin:0;font-size:22px;line-height:1.1;font-weight:800;letter-spacing:-.01em}
.blk-h h2 i{font-style:normal;display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--led);margin-right:10px;vertical-align:2px;box-shadow:0 0 8px var(--led)}
.blk-h small{font-size:14px;color:var(--muted)}
.more{display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:14px;color:var(--ink);text-decoration:none;white-space:nowrap}
.more:hover{text-decoration:underline;text-underline-offset:3px}
.boards{display:grid;gap:10px}
@media (min-width:700px){.boards{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}}
.board{border-radius:10px;padding:12px 14px 14px;color:var(--p-ink);display:grid;gap:4px;align-content:start}
.board .when{font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--p-muted);margin-bottom:4px}
.row{display:grid;grid-template-columns:1fr auto;align-items:center;gap:12px;min-height:40px}
.row .team{font-size:17px;font-weight:700;line-height:1.2}
.row .pts{font-family:var(--led-font);font-weight:900;font-size:38px;line-height:1;color:var(--led);font-variant-numeric:tabular-nums;text-shadow:0 0 12px color-mix(in oklab,var(--led) 40%,transparent)}
.row.lose .team{color:var(--p-muted);font-weight:500}
.row.lose .pts{color:color-mix(in oklab,var(--led) 62%,var(--panel));text-shadow:none}
.board .note{margin:6px 0 10px;font-size:15px;line-height:1.45;color:var(--p-ink)}
.vid{justify-self:start;display:inline-flex;align-items:center;gap:8px;font-weight:800;font-size:14px;text-decoration:none;color:var(--panel);background:var(--led);padding:9px 14px 9px 12px;border-radius:6px;transition:transform .2s cubic-bezier(.2,.8,.2,1)}
.vid.is-search{background:transparent;color:var(--led);box-shadow:inset 0 0 0 1.5px var(--led)}
.vid:active{transform:scale(.97)}
.vid:focus-visible{outline-color:var(--led)}
@media (hover:hover){.vid:hover{transform:translateY(-1px)}}

.chead{padding-block:22px 26px;color:var(--p-ink)}
.chead h1{font-family:var(--led-font);font-weight:900;font-size:clamp(46px,9vw,84px);line-height:.95;margin:0 0 10px;color:var(--led);text-shadow:0 0 18px color-mix(in oklab,var(--led) 45%,transparent);letter-spacing:-.01em}
.chead .k{font-size:13px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--p-muted);margin:0 0 6px}
.chead p.per{margin:0;font-size:18px;line-height:1.45;max-width:58ch}
h2.sec{font-size:22px;font-weight:800;margin:34px 0 12px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
h2.sec small{font-size:14px;font-weight:500;color:var(--muted)}
.days{display:grid;gap:12px}
@media (min-width:900px){.days{grid-template-columns:1fr 1fr;align-items:start}}
.day{border-radius:10px;color:var(--p-ink);padding:6px 0}
.day h3{margin:0;padding:8px 16px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--p-muted)}
.day ul{list-style:none;padding:0}
.g{display:grid;grid-template-columns:minmax(0,1fr) 84px minmax(0,1fr);align-items:center;gap:8px;padding:9px 16px;border-top:1px solid var(--panel-line)}
.g .h{text-align:right}.g .h,.g .a{font-size:15px;line-height:1.25;color:var(--p-muted)}
.g .w{color:var(--p-ink);font-weight:700}
.g .s{font-family:var(--led-font);font-weight:900;font-size:25px;line-height:1;color:var(--led);text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums}
.g .tag{grid-column:1/-1;text-align:center;font-size:12px;color:var(--p-muted);margin-top:-2px}
.groups{display:grid;gap:12px}
@media (min-width:900px){.groups:has(.tbl+.tbl){grid-template-columns:1fr 1fr}}
.tbl{border-radius:10px;color:var(--p-ink)}
caption{font-weight:800;font-size:15px;padding:12px 16px 8px;color:var(--p-ink)}
th,td{padding:8px 10px;text-align:right;white-space:nowrap;font-size:15px;border-top:1px solid var(--panel-line)}
thead th{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--p-muted);font-weight:700;border-top:0}
th.team{text-align:left;font-weight:600;white-space:normal;min-width:136px;background:var(--panel)}
thead th.team{background:var(--panel)}
td.pos{text-align:left;padding-left:12px;color:var(--p-muted);font-weight:700;background:var(--panel)}
td.last{font-weight:800;color:var(--p-ink)}
tr[data-z] td.pos{color:var(--p-ink)}
.zm{display:inline-block;width:4px;height:16px;margin-right:8px;vertical-align:-3px;border-radius:1px}
.zm[data-z=top]{background:var(--top)}
.zm[data-z=mid]{background:repeating-linear-gradient(var(--mid) 0 3px,transparent 3px 5px)}
.zm[data-z=conf]{background:radial-gradient(circle,var(--conf) 1.6px,transparent 2px) 0 0/4px 5px}
.zm[data-z=rel]{box-shadow:inset 0 0 0 1.5px var(--rel)}
.zm[data-z=""]{background:transparent}
:root{--top:#3ee08a;--mid:#6fb1ff;--conf:#ffcf4a;--rel:#ff6a5c}
.legend{margin:12px 0 0;font-size:14px;color:var(--muted)}
.legend .zm{margin:0}
.fine{font-size:14px;color:var(--muted);margin:6px 0 0}
.endcap{padding-block:30px 40px;color:var(--muted);font-size:14px}
@keyframes lit{from{opacity:.15;filter:blur(1px)}to{opacity:1;filter:none}}
.screen:target .pts,.screen:target .g .s,main:not(:has(.screen:target)) #hoy .pts{animation:lit .7s cubic-bezier(.16,1,.3,1) both}
`,
  board(lg, m) {
    const hw = m.hs > m.as, aw = m.as > m.hs;
    return `<article class="board dots" data-lg="${lg.slug}"><div class="when">${esc(m.label)}</div>
<div class="row${aw ? ' lose' : ''}"><span class="team">${esc(m.home)}</span><span class="pts">${m.hs}</span></div>
<div class="row${hw ? ' lose' : ''}"><span class="team">${esc(m.away)}</span><span class="pts">${m.as}</span></div>
${m.note ? `<p class="note">${esc(m.note)}</p>` : ''}${video(m)}</article>`;
  },
  hoy() {
    return `<section class="screen" id="hoy" aria-labelledby="hoy-h">
<div class="dots lede" data-lg="hoy"><div class="wrap"><h1 class="sr" id="hoy-h">Hoy</h1><p>${esc(meta.headline)}</p></div></div>
<div class="wrap">${today
      .map(
        (lg) => `<section class="blk" data-lg="${lg.slug}" aria-labelledby="h-${lg.slug}"><div class="blk-h"><h2 id="h-${lg.slug}"><i aria-hidden="true"></i>${esc(lg.name)} <small>· ${esc(lg.kicker)}</small></h2><a class="more" href="#${lg.slug}">Todo${icon.arrow}<span class="sr"> ${esc(lg.name)}</span></a></div>
<div class="boards">${lg.featured.slice(0, 3).map((m) => this.board(lg, m)).join('')}</div></section>`
      )
      .join('')}<p class="endcap">Eso es todo por hoy. Mañana a las 7:42, más.</p></div></section>`;
  },
  comp(lg) {
    return `<section class="screen" id="${lg.slug}" data-lg="${lg.slug}" aria-labelledby="t-${lg.slug}">
<header class="dots chead"><div class="wrap"><p class="k">${esc(lg.kicker)}</p><h1 id="t-${lg.slug}">${esc(lg.name)}</h1><p class="per">${esc(lg.period)}</p></div></header>
<div class="wrap">
<h2 class="sec">Destacados</h2><div class="boards">${lg.featured.map((m) => this.board(lg, m)).join('')}</div>
<h2 class="sec">Resultados <small>${esc(lg.resultsNote)}</small></h2>
<div class="days">${lg.results
      .map(
        (d) => `<div class="day dots"><h3>${esc(d.day)}</h3><ul>${d.games
          .map(
            (g) => `<li class="g"><span class="h${g.hs > g.as ? ' w' : ''}">${esc(g.home)}</span><span class="s">${g.hs}-${g.as}</span><span class="a${g.as > g.hs ? ' w' : ''}">${esc(g.away)}</span>${g.tag ? `<span class="tag">${esc(g.tag)}</span>` : ''}</li>`
          )
          .join('')}</ul></div>`
      )
      .join('')}</div>
<h2 class="sec">Clasificación</h2>${standings(lg).replaceAll('class="tbl"', 'class="tbl dots"')}
<p class="endcap"><a class="more" href="#hoy">${icon.arrow} Volver a Hoy</a></p></div></section>`;
  },
  shell(inner) {
    return `<header class="mast dots" data-lg="hoy"><div class="wrap"><p class="brand">scoreHound</p><p class="stamp">${esc(meta.updatedLabel)}<br>7:42</p></div></header>${nav()}<main>${inner}</main>`;
  },
};

/* ------------------------------------------------------------------ */
/* B · Portada de diario deportivo                                     */
/* ------------------------------------------------------------------ */
const B = {
  id: 'dir-b',
  file: 'b-portada.html',
  title: 'Portada',
  fonts:
    'https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@700;800;900&family=Big+Shoulders+Text:wght@600;700;800&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&display=swap',
  css: `
:root{--body:"Source Serif 4",Georgia,serif;--disp:"Big Shoulders Display",sans-serif;--lab:"Big Shoulders Text",sans-serif;
--ground:#f7f7f5;--ink:#111;--muted:#545450;--line:#d7d6d1;--rule:#111;--focus:#111;--band:#111;--on-band:#fff;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--ground:#121212;--ink:#f1f0ec;--muted:#a9a8a2;--line:#2c2c2a;--rule:#f1f0ec;--focus:#f1f0ec;color-scheme:dark}}
[data-lg=laliga]{--band:#c3361b}[data-lg=premier]{--band:#3b0f5e}[data-lg=championship]{--band:#123f8a}[data-lg=champions]{--band:#0c1f5b}[data-lg=nfl]{--band:#8e1121}[data-lg=nba]{--band:#b1410b}
@media (prefers-color-scheme:dark){[data-lg=premier]{--band:#5a2088}[data-lg=champions]{--band:#20398f}[data-lg=championship]{--band:#1b54b3}}
::selection{background:#ffd400;color:#111}
body{padding-bottom:calc(64px + env(safe-area-inset-bottom))}
.wrap{max-width:1180px;margin:0 auto;padding-inline:16px}
.mast{background:#111;color:#fff}
.mast .wrap{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding-block:10px 8px}
.brand{font-family:var(--disp);font-weight:900;font-size:48px;line-height:.85;margin:0;letter-spacing:-.01em}
.dateline{font-family:var(--lab);font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;text-align:right;color:#cfcfcf;margin:0 0 4px}
.dock{position:fixed;inset:auto 0 0;z-index:20;background:var(--ground);border-top:3px solid var(--rule);padding-bottom:env(safe-area-inset-bottom)}
.dock ul{max-width:1180px;margin:0 auto;padding:0 8px}
.dock a{font-family:var(--lab);font-weight:800;font-size:17px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);padding:14px 12px 13px;border-top:5px solid transparent;margin-top:-3px}
.dock a:hover{color:var(--ink)}
.dock a[aria-current]{color:var(--ink);border-top-color:var(--band)}
.dock a[data-lg=hoy][aria-current]{border-top-color:#ffd400}
@media (min-width:900px){body{padding-bottom:0}.dock{position:sticky;top:0;inset:auto;border-top:0;border-bottom:3px solid var(--rule)}.dock a{border-top:0;border-bottom:5px solid transparent;margin:0 0 -3px}.dock a[aria-current]{border-bottom-color:var(--band)}.dock a[data-lg=hoy][aria-current]{border-bottom-color:#ffd400}}

.front{padding-block:18px 8px;border-bottom:3px solid var(--rule)}
.front h1{font-family:var(--disp);font-weight:800;font-size:clamp(31px,5.6vw,72px);line-height:.94;letter-spacing:-.005em;margin:0 0 14px;text-wrap:balance;max-width:20ch}
.lead{display:grid;gap:4px 18px;padding:16px 0 18px;border-top:1px solid var(--line);align-items:end}
.lead .lg{font-family:var(--lab);font-weight:800;font-size:13px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.lead .score{font-family:var(--disp);font-weight:900;font-size:clamp(64px,14vw,150px);line-height:.8;display:flex;align-items:baseline;gap:.12em;flex-wrap:wrap;font-variant-numeric:tabular-nums}
.lead .score span.t{font-size:.36em;line-height:1;font-weight:800}
.lead p{margin:6px 0 10px;font-size:18px;max-width:52ch}
@media (min-width:900px){.lead{grid-template-columns:auto 1fr}.lead .lg{grid-column:1/-1}}
.band{background:var(--band);color:var(--on-band)}
.band .wrap{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding-block:10px 9px}
.band h2{margin:0;font-family:var(--disp);font-weight:900;font-size:34px;line-height:1;letter-spacing:.005em}
.band small{font-family:var(--lab);font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase;opacity:.92;white-space:nowrap}
.band a{color:inherit;font-family:var(--lab);font-weight:800;font-size:15px;text-transform:uppercase;letter-spacing:.06em;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
.band a:focus-visible{outline-color:#fff}
.pieces{display:grid;padding-block:4px 22px}
@media (min-width:760px){.pieces{grid-template-columns:repeat(3,1fr);column-gap:28px}}
.piece{padding:16px 0;border-bottom:1px solid var(--line);display:grid;gap:2px;align-content:start}
@media (min-width:760px){.piece{border-bottom:0;border-top:3px solid var(--rule)}}
.piece .ln{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:10px}
.piece .tm{font-family:var(--disp);font-weight:800;font-size:27px;line-height:1.05}
.piece .n{font-family:var(--disp);font-weight:900;font-size:44px;line-height:.95;font-variant-numeric:tabular-nums}
.piece .ln.lose .tm,.piece .ln.lose .n{color:var(--muted);font-weight:700}
.piece .meta{font-family:var(--lab);font-weight:700;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.piece p{margin:8px 0 10px;font-size:16px;line-height:1.45}
.vid{justify-self:start;display:inline-flex;align-items:center;gap:7px;font-family:var(--lab);font-weight:800;font-size:16px;letter-spacing:.04em;text-transform:uppercase;color:var(--ink);text-decoration:none;border-bottom:3px solid var(--band);padding-bottom:2px}
.vid .ic{color:var(--band)}
@media (prefers-color-scheme:dark){.vid .ic{color:var(--ink)}}
.vid.is-search{border-bottom-style:dotted}
.vid:hover{border-bottom-width:5px;padding-bottom:0}

.chead{background:var(--band);color:#fff;padding-block:26px 30px}
.chead .k{font-family:var(--lab);font-weight:800;font-size:15px;letter-spacing:.1em;text-transform:uppercase;margin:0 0 6px;opacity:.92}
.chead h1{font-family:var(--disp);font-weight:900;font-size:clamp(64px,13vw,150px);line-height:.82;margin:0 0 16px;letter-spacing:-.01em}
.chead p.per{font-size:clamp(18px,2vw,22px);line-height:1.38;margin:0;max-width:40ch;font-weight:600}
h2.sec{font-family:var(--disp);font-weight:900;font-size:32px;line-height:1;margin:34px 0 0;padding-top:8px;border-top:3px solid var(--rule);display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
h2.sec small{font-family:var(--lab);font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.days{display:grid;column-gap:32px}
@media (min-width:900px){.days{grid-template-columns:1fr 1fr}}
.day h3{font-family:var(--lab);font-weight:800;font-size:14px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:18px 0 4px}
.day ul{list-style:none;padding:0}
.g{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:7px 0;border-bottom:1px solid var(--line);font-size:16px}
.g .t{display:grid}
.g .t span{color:var(--muted)}.g .t span.w{color:var(--ink);font-weight:700}
.g .s{display:grid;text-align:right;font-family:var(--disp);font-weight:800;font-size:22px;line-height:1.1;font-variant-numeric:tabular-nums}
.g .s span{color:var(--muted)}.g .s span.w{color:var(--ink)}
.g .tag{grid-column:1/-1;font-family:var(--lab);font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.groups{display:grid;gap:22px;margin-top:10px}
@media (min-width:900px){.groups:has(.tbl+.tbl){grid-template-columns:1fr 1fr;column-gap:32px}}
caption{font-family:var(--lab);font-weight:800;font-size:15px;letter-spacing:.08em;text-transform:uppercase;padding:6px 0 6px;color:var(--muted)}
th,td{padding:7px 9px;text-align:right;white-space:nowrap;font-size:16px;border-bottom:1px solid var(--line);background:var(--ground)}
thead th{font-family:var(--lab);font-weight:800;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);border-bottom:2px solid var(--rule)}
th.team{text-align:left;font-weight:600;white-space:normal;min-width:140px}
td.pos{text-align:left;padding-left:0;font-family:var(--disp);font-weight:800;font-size:19px}
td.last{font-family:var(--disp);font-weight:900;font-size:20px}
.zm{display:inline-block;width:10px;height:10px;margin-right:8px;vertical-align:1px}
.zm[data-z=top]{background:var(--ink)}
.zm[data-z=mid]{background:linear-gradient(135deg,var(--ink) 50%,transparent 50%);box-shadow:inset 0 0 0 1.5px var(--ink)}
.zm[data-z=conf]{box-shadow:inset 0 0 0 1.5px var(--ink);background:radial-gradient(circle,var(--ink) 1.6px,transparent 2px)}
.zm[data-z=rel]{background:linear-gradient(45deg,transparent 42%,var(--rel) 42% 58%,transparent 58%),linear-gradient(-45deg,transparent 42%,var(--rel) 42% 58%,transparent 58%)}
:root{--rel:#c3361b}@media (prefers-color-scheme:dark){:root{--rel:#ff7a5c}}
.legend{margin:12px 0 0;font-family:var(--lab);font-weight:700;font-size:15px;letter-spacing:.04em;color:var(--muted)}
.legend .zm{margin:0}
.fine{font-size:15px;color:var(--muted);margin:6px 0 0}
.endcap{padding-block:30px 40px;border-top:3px solid var(--rule);margin-top:34px;font-size:16px;color:var(--muted)}
.endcap a{color:var(--ink);font-family:var(--lab);font-weight:800;text-transform:uppercase;letter-spacing:.06em;display:inline-flex;gap:6px;align-items:center}
`,
  piece(lg, m) {
    const hw = m.hs > m.as, aw = m.as > m.hs;
    return `<article class="piece" data-lg="${lg.slug}"><div class="meta">${esc(m.label)}</div>
<div class="ln${aw ? ' lose' : ''}"><span class="tm">${esc(m.home)}</span><span class="n">${m.hs}</span></div>
<div class="ln${hw ? ' lose' : ''}"><span class="tm">${esc(m.away)}</span><span class="n">${m.as}</span></div>
${m.note ? `<p>${esc(m.note)}</p>` : ''}${video(m)}</article>`;
  },
  hoy() {
    // La pieza que abre la portada: la mayor diferencia del día.
    const all = today.flatMap((lg) => lg.featured.map((m) => ({ lg, m })));
    const open = all.reduce((a, b) => (Math.abs(b.m.hs - b.m.as) > Math.abs(a.m.hs - a.m.as) && !usSport(b.lg) ? b : a));
    return `<section class="screen" id="hoy" aria-labelledby="hoy-h">
<div class="wrap front"><h1 id="hoy-h">${esc(meta.headline)}</h1>
<div class="lead" data-lg="${open.lg.slug}"><div class="lg">${esc(open.lg.name)} · ${esc(open.m.label)}</div><div class="score" aria-label="${esc(open.m.home)} ${open.m.hs}, ${esc(open.m.away)} ${open.m.as}"><span class="t">${esc(open.m.home)}</span>${open.m.hs}–${open.m.as}<span class="t">${esc(open.m.away)}</span></div><div><p>${esc(open.m.note)}</p>${video(open.m)}</div></div></div>
${today
      .map(
        (lg) => `<section data-lg="${lg.slug}" aria-labelledby="h-${lg.slug}"><div class="band"><div class="wrap"><h2 id="h-${lg.slug}">${esc(lg.name)}</h2><a href="#${lg.slug}">${esc(lg.kicker)}${icon.arrow}<span class="sr"> · ver ${esc(lg.name)}</span></a></div></div>
<div class="wrap pieces">${lg.featured.slice(0, 3).map((m) => this.piece(lg, m)).join('')}</div></section>`
      )
      .join('')}<div class="wrap"><p class="endcap">Cierre de la edición de las 7:42.</p></div></section>`;
  },
  comp(lg) {
    return `<section class="screen" id="${lg.slug}" data-lg="${lg.slug}" aria-labelledby="t-${lg.slug}">
<header class="chead"><div class="wrap"><p class="k">${esc(lg.kicker)}</p><h1 id="t-${lg.slug}">${esc(lg.name)}</h1><p class="per">${esc(lg.period)}</p></div></header>
<div class="wrap"><div class="pieces">${lg.featured.map((m) => this.piece(lg, m)).join('')}</div>
<h2 class="sec">Resultados <small>${esc(lg.resultsNote)}</small></h2>
<div class="days">${lg.results
      .map(
        (d) => `<div class="day"><h3>${esc(d.day)}</h3><ul>${d.games
          .map(
            (g) => `<li class="g"><span class="t"><span class="${g.hs > g.as ? 'w' : ''}">${esc(g.home)}</span><span class="${g.as > g.hs ? 'w' : ''}">${esc(g.away)}</span></span><span class="s"><span class="${g.hs > g.as ? 'w' : ''}">${g.hs}</span><span class="${g.as > g.hs ? 'w' : ''}">${g.as}</span></span>${g.tag ? `<span class="tag">${esc(g.tag)}</span>` : ''}</li>`
          )
          .join('')}</ul></div>`
      )
      .join('')}</div>
<h2 class="sec">Clasificación</h2>${standings(lg)}
<p class="endcap"><a href="#hoy">${icon.arrow} Volver a la portada</a></p></div></section>`;
  },
  shell(inner) {
    return `<header class="mast"><div class="wrap"><p class="brand">scoreHound</p><p class="dateline">${esc(meta.updatedLabel)} · 7:42</p></div></header>${nav()}<main>${inner}</main>`;
  },
};

/* ------------------------------------------------------------------ */
/* C · Boleto de Quiniela                                              */
/* ------------------------------------------------------------------ */
const C = {
  id: 'dir-c',
  file: 'c-quiniela.html',
  title: 'Quiniela',
  fonts: 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap',
  css: `
:root{--body:"Archivo",system-ui,sans-serif;
--ground:#fbeef0;--paper:#fff;--ink:#17171a;--muted:#55555c;--pen:#17171a;--on-pen:#fff;--c:#c1121f;--focus:#17171a;color-scheme:light}
[data-lg=hoy],[data-lg=laliga]{--c:#c1121f}[data-lg=premier]{--c:#6a1b9a}[data-lg=championship]{--c:#0b6e4f}[data-lg=champions]{--c:#1d4ed8}[data-lg=nfl]{--c:#7c3f12}[data-lg=nba]{--c:#c2410c}
@media (prefers-color-scheme:dark){:root{--ground:#121216;--paper:#1b1c21;--ink:#f0eff2;--muted:#a7a7b0;--pen:#f0eff2;--on-pen:#121216;--focus:#f0eff2;color-scheme:dark}
[data-lg=hoy],[data-lg=laliga]{--c:#ff7d87}[data-lg=premier]{--c:#d7a2f7}[data-lg=championship]{--c:#5fd3a6}[data-lg=champions]{--c:#93b2ff}[data-lg=nfl]{--c:#e5a873}[data-lg=nba]{--c:#ff9b5e}}
::selection{background:var(--c);color:#fff}
body{background:color-mix(in oklab,var(--c) 9%,var(--ground));padding-bottom:calc(68px + env(safe-area-inset-bottom));transition:background-color .3s}
body:has(#laliga:target){--c:#c1121f}body:has(#premier:target){--c:#6a1b9a}body:has(#championship:target){--c:#0b6e4f}body:has(#champions:target){--c:#1d4ed8}body:has(#nfl:target){--c:#7c3f12}body:has(#nba:target){--c:#c2410c}
@media (prefers-color-scheme:dark){body:has(#laliga:target){--c:#ff7d87}body:has(#premier:target){--c:#d7a2f7}body:has(#championship:target){--c:#5fd3a6}body:has(#champions:target){--c:#93b2ff}body:has(#nfl:target){--c:#e5a873}body:has(#nba:target){--c:#ff9b5e}}
.wrap{max-width:1120px;margin:0 auto;padding-inline:16px}
.mast .wrap{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;padding-block:16px 10px}
.brand{margin:0;font-weight:900;font-stretch:72%;font-size:40px;line-height:.9;color:var(--c);letter-spacing:-.01em}
.stamp{margin:0;text-align:right;font-weight:700;font-stretch:80%;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--c);line-height:1.3}
.dock{position:fixed;inset:auto 0 0;z-index:20;background:var(--paper);border-top:2px solid var(--c);padding-bottom:env(safe-area-inset-bottom)}
.dock ul{gap:6px;padding:9px 10px;max-width:1120px;margin:0 auto}
.dock a{font-weight:800;font-stretch:78%;font-size:16px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted);padding:9px 12px;border:1.5px solid transparent;border-radius:4px}
.dock a:hover{color:var(--ink)}
.dock a[aria-current]{color:var(--c);border-color:var(--c)}
@media (min-width:900px){body{padding-bottom:0}.dock{position:sticky;top:0;inset:auto;border-top:0;border-bottom:2px solid var(--c)}}

.lede{padding-block:4px 6px}
.lede p{margin:0;font-size:clamp(21px,2.4vw,27px);line-height:1.25;font-weight:700;max-width:36ch;text-wrap:balance}
.lede small{display:block;margin-top:8px;font-size:14px;color:var(--muted)}
.tickets{display:grid;gap:18px;padding-block:18px 10px}
@media (min-width:900px){.tickets{grid-template-columns:1fr 1fr;align-items:start}}
.ticket{background:var(--paper);border-radius:3px;position:relative;box-shadow:0 1px 2px rgb(0 0 0/.06),0 8px 24px -12px rgb(0 0 0/.18);padding:0 0 6px;color:var(--ink)}
.ticket::before{content:"";position:absolute;inset:-5px 0 auto;height:10px;background:radial-gradient(circle at 6px 5px,color-mix(in oklab,var(--c) 9%,var(--ground)) 4px,transparent 4.5px) 0 0/12px 10px repeat-x}
.t-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:16px 16px 10px;border-bottom:2px solid var(--c)}
.t-h h2,.t-h h3{margin:0;font-weight:900;font-stretch:70%;font-size:28px;line-height:1;color:var(--c);text-transform:uppercase;letter-spacing:.01em}
.t-h a,.t-h small{font-weight:700;font-stretch:85%;font-size:14px;color:var(--c);text-decoration:none;display:inline-flex;align-items:center;gap:5px;text-align:right}
.t-h a:hover{text-decoration:underline;text-underline-offset:3px}
.cols{display:grid;grid-template-columns:28px minmax(0,1fr) 98px 70px;gap:0 10px;padding:6px 16px 4px;font-size:11px;font-weight:800;font-stretch:80%;letter-spacing:.1em;text-transform:uppercase;color:var(--c)}
.cols span:nth-child(3){display:flex;justify-content:space-between;padding-inline:9px}
.cols span:last-child{text-align:right}
ol.lines{list-style:none;margin:0;padding:0}
.line{display:grid;grid-template-columns:28px minmax(0,1fr) 98px 70px;gap:6px 10px;align-items:center;padding:10px 16px;border-top:1px solid color-mix(in oklab,var(--c) 30%,transparent)}
.line .n{font-weight:800;font-stretch:75%;font-size:15px;color:var(--c);font-variant-numeric:tabular-nums}
.line .teams{display:grid;font-size:16px;line-height:1.25}
.line .teams span{color:var(--muted)}.line .teams span.w{color:var(--ink);font-weight:700}
.sign{display:flex;justify-content:space-between}
.box{width:28px;height:28px;border:1.5px solid var(--c);border-radius:2px;display:grid;place-items:center;font-weight:800;font-size:13px;color:var(--c);position:relative}
.box.off{opacity:.35;background:repeating-linear-gradient(-45deg,transparent 0 3px,color-mix(in oklab,var(--c) 40%,transparent) 3px 4px)}
.box svg{position:absolute;inset:-5px;width:38px;height:38px;color:var(--pen);overflow:visible}
.box svg path{fill:none;stroke:currentColor;stroke-width:3.2;stroke-linecap:round;stroke-dasharray:40;stroke-dashoffset:0}
.res{text-align:right;white-space:nowrap;font-weight:800;font-stretch:80%;font-size:21px;font-variant-numeric:tabular-nums;line-height:1.1}
.line.feat{padding-bottom:14px}
.line .more{grid-column:2/-1;display:grid;gap:8px}
.line .more p{margin:2px 0 0;font-size:15px;line-height:1.45;color:var(--ink)}
.line .more .when{font-size:12px;font-weight:800;font-stretch:80%;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.vid{justify-self:start;display:inline-flex;align-items:center;gap:7px;font-weight:800;font-stretch:85%;font-size:15px;color:var(--on-pen);background:var(--pen);text-decoration:none;padding:8px 13px 8px 11px;border-radius:3px}
.vid.is-search{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--pen)}
.vid:active{transform:scale(.97)}
.line .tag{grid-column:2/-1;font-size:12px;font-weight:800;font-stretch:80%;letter-spacing:.08em;text-transform:uppercase;color:var(--c)}
.chead{padding-block:6px 4px}
.chead .k{margin:0 0 4px;font-weight:800;font-stretch:80%;font-size:14px;letter-spacing:.1em;text-transform:uppercase;color:var(--c)}
.chead h1{margin:0 0 10px;font-weight:900;font-stretch:66%;font-size:clamp(60px,11vw,120px);line-height:.85;color:var(--c);text-transform:uppercase;letter-spacing:-.01em}
.chead p.per{margin:0;font-size:19px;line-height:1.4;max-width:46ch;font-weight:500}
h2.sec{font-weight:900;font-stretch:70%;font-size:30px;text-transform:uppercase;color:var(--c);margin:34px 0 12px;display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;line-height:1}
h2.sec small{font-weight:700;font-stretch:85%;font-size:14px;text-transform:none;color:var(--muted)}
.days{display:grid;gap:18px}
@media (min-width:900px){.days{grid-template-columns:1fr 1fr;align-items:start}}
.groups{display:grid;gap:18px}
@media (min-width:900px){.groups:has(.tbl+.tbl){grid-template-columns:1fr 1fr}}
.tbl{background:var(--paper);border-radius:3px;box-shadow:0 1px 2px rgb(0 0 0/.06),0 8px 24px -12px rgb(0 0 0/.18)}
caption{font-weight:900;font-stretch:72%;font-size:20px;text-transform:uppercase;color:var(--c);padding:12px 14px 8px}
th,td{padding:8px 10px;text-align:right;white-space:nowrap;font-size:15px;border-top:1px solid color-mix(in oklab,var(--c) 28%,transparent);background:var(--paper)}
thead th{font-size:11px;font-weight:800;font-stretch:80%;letter-spacing:.1em;text-transform:uppercase;color:var(--c);border-top:2px solid var(--c);border-bottom:2px solid var(--c)}
th.team{text-align:left;font-weight:600;white-space:normal;min-width:140px}
td.pos{text-align:left;padding-left:12px;font-weight:800;font-stretch:80%;color:var(--c)}
td.last{font-weight:900;font-stretch:85%;font-size:17px}
.zm{display:inline-block;width:11px;height:11px;margin-right:7px;vertical-align:-1px;border:1.5px solid var(--c);border-radius:1px}
.zm[data-z=top]{background:var(--pen);border-color:var(--pen)}
.zm[data-z=mid]{background:linear-gradient(135deg,var(--pen) 50%,transparent 50%);border-color:var(--pen)}
.zm[data-z=conf]{background:radial-gradient(circle,var(--pen) 1.7px,transparent 2.1px);border-color:var(--pen)}
.zm[data-z=rel]{border-color:var(--c);background:linear-gradient(45deg,transparent 40%,var(--c) 40% 60%,transparent 60%),linear-gradient(-45deg,transparent 40%,var(--c) 40% 60%,transparent 60%)}
.zm[data-z=""]{border-color:transparent}
.legend{margin:12px 0 0;font-size:14px;font-weight:600;color:var(--muted)}
.legend .zm{margin:0}
.fine{font-size:14px;color:var(--muted);margin:6px 0 0}
.endcap{padding-block:28px 40px;color:var(--muted);font-size:15px}
.endcap a{color:var(--c);font-weight:800;display:inline-flex;gap:6px;align-items:center}
@keyframes ink{from{stroke-dashoffset:40}to{stroke-dashoffset:0}}
.screen:target .box svg path,main:not(:has(.screen:target)) #hoy .box svg path{animation:ink .45s cubic-bezier(.3,.7,.2,1) both;animation-delay:calc(var(--i,0) * 60ms + 150ms)}
.screen:target .box svg path:nth-child(2),main:not(:has(.screen:target)) #hoy .box svg path:nth-child(2){animation-delay:calc(var(--i,0) * 60ms + 300ms)}
`,
  mark: '<svg viewBox="0 0 38 38" aria-hidden="true"><path d="M8 9.5c6 5.8 14.2 13.6 22.5 19.6"/><path d="M29.5 8.2c-7 6.4-14 14.6-20.6 21.4"/></svg>',
  signBoxes(lg, g) {
    const s = sign(g);
    const us = usSport(lg);
    return `<span class="sign" aria-label="Signo ${s}">${['1', 'X', '2']
      .map((k) => `<span class="box${us && k === 'X' ? ' off' : ''}" aria-hidden="true">${k}${k === s ? this.mark : ''}</span>`)
      .join('')}</span>`;
  },
  line(lg, g, i, feat = false) {
    return `<li class="line${feat ? ' feat' : ''}" style="--i:${i}"><span class="n">${i + 1}</span><span class="teams"><span class="${g.hs > g.as ? 'w' : ''}">${esc(g.home)}</span><span class="${g.as > g.hs ? 'w' : ''}">${esc(g.away)}</span></span>${this.signBoxes(lg, g)}<span class="res">${g.hs}-${g.as}</span>${
      feat ? `<span class="more"><span class="when">${esc(g.label)}</span>${g.note ? `<p>${esc(g.note)}</p>` : ''}${video(g)}</span>` : ''
    }${g.tag ? `<span class="tag">${esc(g.tag)}</span>` : ''}</li>`;
  },
  cols: '<div class="cols" aria-hidden="true"><span>Nº</span><span>Partido</span><span><span>1</span><span>X</span><span>2</span></span><span>Res.</span></div>',
  hoy() {
    return `<section class="screen" id="hoy" data-lg="hoy" aria-labelledby="hoy-h"><div class="wrap">
<div class="lede"><h1 class="sr" id="hoy-h">Hoy</h1><p>${esc(meta.headline)}</p></div>
<div class="tickets">${today
      .map(
        (lg) => `<section class="ticket" data-lg="${lg.slug}" aria-labelledby="h-${lg.slug}"><div class="t-h"><h2 id="h-${lg.slug}">${esc(lg.name)}</h2><a href="#${lg.slug}">${esc(lg.kicker)}${icon.arrow}<span class="sr"> · ver ${esc(lg.name)}</span></a></div>${this.cols}<ol class="lines">${lg.featured
          .slice(0, 3)
          .map((m, i) => this.line(lg, m, i, true))
          .join('')}</ol></section>`
      )
      .join('')}</div><p class="endcap">Boleto cerrado. El siguiente sale mañana a las 7:42.</p></div></section>`;
  },
  comp(lg) {
    let n = 0;
    return `<section class="screen" id="${lg.slug}" data-lg="${lg.slug}" aria-labelledby="t-${lg.slug}"><div class="wrap">
<header class="chead"><p class="k">${esc(lg.kicker)}</p><h1 id="t-${lg.slug}">${esc(lg.name)}</h1><p class="per">${esc(lg.period)}</p></header>
<h2 class="sec">Destacados</h2><div class="ticket">${this.cols}<ol class="lines">${lg.featured.map((m, i) => this.line(lg, m, i, true)).join('')}</ol></div>
<h2 class="sec">Resultados <small>${esc(lg.resultsNote)}</small></h2>
<div class="days">${lg.results
      .map(
        (d) => `<div class="ticket"><div class="t-h"><h3>${esc(d.day)}</h3><small>${d.games.length} ${d.games.length === 1 ? 'partido' : 'partidos'}</small></div>${this.cols}<ol class="lines">${d.games
          .map((g) => this.line(lg, g, n++))
          .join('')}</ol></div>`
      )
      .join('')}</div>
<h2 class="sec">Clasificación</h2>${standings(lg)}
<p class="endcap"><a href="#hoy">${icon.arrow} Volver a Hoy</a></p></div></section>`;
  },
  shell(inner) {
    return `<header class="mast" data-lg="hoy"><div class="wrap"><p class="brand">scoreHound</p><p class="stamp">${esc(meta.updatedLabel)} · 7:42</p></div></header>${nav()}<main>${inner}</main>`;
  },
};

/* ------------------------------------------------------------------ */
fs.mkdirSync(path.join(root, '.impeccable/mocks/decision'), { recursive: true });
for (const dir of [A, B, C]) {
  const screens = dir.hoy() + leagues.map((lg) => dir.comp(lg)).join('');
  fs.writeFileSync(path.join(here, dir.file), page(dir, dir.shell(screens) + navScript));
  // Boceto de la primera pantalla del móvil para la página de decisión (sin JS, 390×844).
  const sketch = page({ ...dir, css: dir.css + 'html,body{height:844px;overflow:hidden}.dock{display:none}' }, dir.shell(dir.hoy()));
  fs.writeFileSync(path.join(root, '.impeccable/mocks/decision', dir.file), sketch);
  console.log('ok', dir.file);
}
