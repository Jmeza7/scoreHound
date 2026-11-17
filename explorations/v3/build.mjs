// Genera index.html (prototipo v3, skill taste) con los datos reales de explorations/v2/datos.js (ESPN).
// Uso: node explorations/v3/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const AQUI = dirname(fileURLToPath(import.meta.url));
const ctx = { window: {} };
vm.runInNewContext(readFileSync(join(AQUI, '../v2/datos.js'), 'utf8'), ctx);
const D = ctx.window.SH_DATOS;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const eq = (id) => D.equipos[id] ?? { corto: '?', nombre: '?', escudo: null };
const fDia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short' });
const dia = (iso) => fDia.format(new Date(iso)).replace(/\./g, '');
const porRelevancia = (a, b) => (b.relevancia - a.relevancia) || b.inicio.localeCompare(a.inicio);
const DEP = { futbol: ['laliga', 'premier', 'championship', 'champions'], nba: ['nba'], nfl: ['nfl'] };
const partidosDe = (dep) => DEP[dep].flatMap((l) => D.ligas[l].ultimos);
const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const motivoCorto = (p) => {
  const m = p.motivos?.[0] ?? '';
  if (/^duelo de arriba/.test(m)) return 'Duelo de arriba';
  if (/^campanada/.test(m)) return 'Campanada';
  if (/^juega el/.test(m)) return mayus(m.replace('juega el ', '').trim()) + ' en juego';
  return mayus(m.split(':')[0].split(' (')[0]);
};
const goles = (p) => {
  const g = (p.goles ?? []).filter((x) => !x.propia).map((x) => `${x.jugador} ${x.minuto}`);
  return g.length > 3 ? `${g.slice(0, 3).join(', ')} y ${g.length - 3} más` : g.join(', ');
};
const quien = (p) => (p.goles?.length ? goles(p) : p.estrella ? `${p.estrella.nombre}, ${p.estrella.dato}` : '');
const escudo = (id, cls = '') => (eq(id).escudo ? `<img class="${cls}" src="${esc(eq(id).escudo)}" alt="" loading="lazy">` : '<span class="d-thumb"></span>');

// ---------- los ojos del sabueso: las dos o de scoreHound
const OJO = '<svg class="ojo" viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="50" rx="41" ry="45" fill="none" stroke="currentColor" stroke-width="10"/><circle cx="50" cy="50" r="24" fill="#f2b33d"/><circle cx="50" cy="50" r="10" fill="#0a0a09"/><circle cx="57" cy="42" r="4" fill="#fff8e6"/></svg>';
const marca = `<span class="sr-only">scoreHound</span><span class="logo-ojos" aria-hidden="true">sc${OJO}reH${OJO}und</span>`;

// ---------- héroe: lo más importante de cada liga, en la ventana de la app
const filasHeroe = Object.entries(D.ligas).map(([slug, l], i) => {
  const p = [...l.ultimos].sort(porRelevancia)[0];
  return `<div class="d-row${slug === 'laliga' ? ' is-open' : ''}">${escudo(p.local.equipo)}<div><b>${esc(eq(p.local.equipo).corto)} - ${esc(eq(p.visitante.equipo).corto)}</b><small>${esc(l.nombre)}, ${esc(dia(p.inicio))}</small></div><span class="num">${p.local.marcador}-${p.visitante.marcador}</span><span class="d-chip d-chip--out">${esc(motivoCorto(p))}</span></div>`;
}).join('\n              ');
const top = [...D.ligas.laliga.ultimos].sort(porRelevancia)[0];
let gl = 0, gv = 0;
const pasos = [...top.goles].sort((a, b) => a.segundos - b.segundos).map((g) => {
  if (g.equipo === top.local.equipo) gl++; else gv++;
  return `<div class="d-note__line" data-step><i>${gl + gv}</i><span><b>${esc(g.jugador)}</b> ${esc(g.minuto)}, ${gl}-${gv}</span></div>`;
}).join('\n          ');

// ---------- resultados por deporte
const NOMBRE = { futbol: 'el fútbol', nba: 'la NBA', nfl: 'la NFL' };
const filaRes = (p, i) => {
  const gana = p.local.marcador > p.visitante.marcador ? 'l' : p.local.marcador < p.visitante.marcador ? 'v' : '';
  return `<div class="d-row r-row" style="--i:${i}">
                  <span class="r-escudos">${escudo(p.local.equipo)}${escudo(p.visitante.equipo)}</span>
                  <div><b><span class="${gana === 'v' ? 'r-pierde' : ''}">${esc(eq(p.local.equipo).nombre)}</span> <span class="${gana === 'l' ? 'r-pierde' : ''}">contra ${esc(eq(p.visitante.equipo).nombre)}</span></b><small>${esc(quien(p))}</small></div>
                  <span class="num r-res">${p.local.marcador}<i>-</i>${p.visitante.marcador}</span>
                  <span class="r-liga">${esc(D.ligas[p.liga].nombre)}</span>
                </div>`;
};
const textoTab = {
  futbol: `${partidosDe('futbol').length} partidos en cuatro ligas, con cada gol y su minuto.`,
  nba: `${partidosDe('nba').length} partidos esta semana, con el máximo anotador de cada uno.`,
  nfl: `${partidosDe('nfl').length} partidos de la semana ${partidosDe('nfl')[0]?.jornada ?? ''}, con su mejor pasador.`,
};
const deportes = ['futbol', 'nba', 'nfl'];
const tabs = deportes.map((d, i) => `<button class="tab" type="button" role="tab" id="tab-${d}" aria-controls="tp-${d} sc-${d}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}>Ver ${NOMBRE[d]}</button>`).join('');
const paneles = deportes.map((d, i) => `<div class="tab-panel" role="tabpanel" id="tp-${d}" aria-labelledby="tab-${d}"${i ? ' hidden' : ''}><p>${esc(textoTab[d])} Primero, los que más importan.</p></div>`).join('\n          ');
const pantallas = deportes.map((d, i) => `<div class="at-rise to-edge r-slot" id="sc-${d}"${i ? ' hidden' : ''}>
              <div class="d-win d-win--dark ui ui-marcador">
                <div class="d-win__bar"><span class="d-win__dots"><i></i><i></i><i></i></span><span>scoreHound, resultados ${d === "futbol" ? "del fútbol" : "de " + esc(NOMBRE[d])}</span></div>
                <div class="d-main">
                ${[...partidosDe(d)].sort(porRelevancia).slice(0, 5).map(filaRes).join('\n                ')}
                </div>
              </div>
            </div>`).join('\n            ');

// ---------- jugadores de la jornada
function goleadores() {
  const g = new Map();
  for (const p of partidosDe('futbol')) for (const x of p.goles ?? []) if (!x.propia && x.jugador) {
    const v = g.get(x.jugador) ?? { n: 0, p, equipo: x.equipo }; v.n++;
    if (porRelevancia(p, v.p) < 0) v.p = p;
    g.set(x.jugador, v);
  }
  return [...g].sort((a, b) => (b[1].n - a[1].n) || porRelevancia(a[1].p, b[1].p)).slice(0, 5)
    .map(([nombre, v]) => ({ nombre, valor: `${v.n} ${v.n === 1 ? 'gol' : 'goles'}`, sub: `${eq(v.equipo).corto}, ${D.ligas[v.p.liga].nombre}`, img: eq(v.equipo).escudo, escudo: true }));
}
const estrellas = (d, unidad) => partidosDe(d).filter((p) => p.estrella?.foto).sort((a, b) => b.estrella.valor - a.estrella.valor).slice(0, 5)
  .map((p) => ({ nombre: p.estrella.nombre, valor: `${p.estrella.valor} ${unidad}`, sub: `${eq(p.local.equipo).corto} ${p.local.marcador}-${p.visitante.marcador} ${eq(p.visitante.equipo).corto}`, img: p.estrella.foto }));
const lista = (filas) => `<div class="d-win j-win ui ui-lista"><div class="d-main">${filas.map((j, i) => `<div class="d-row j-row"><span class="j-pos">${i + 1}</span>${j.img ? `<img class="${j.escudo ? 'j-escudo' : 'j-cara'}" src="${esc(j.img)}" alt="" loading="lazy">` : '<span class="d-thumb"></span>'}<div><b>${esc(j.nombre)}</b><small>${esc(j.sub)}</small></div><span class="num">${esc(j.valor)}</span></div>`).join('')}</div></div>`;
const tarjetas = [
  ['Marcaron más goles', 'Fútbol, cuatro ligas.', goleadores()],
  ['Anotaron más puntos', 'NBA, esta semana.', estrellas('nba', 'puntos')],
  ['Pasaron más yardas', 'NFL, esta semana.', estrellas('nfl', 'yardas')],
].map(([h, p, filas]) => `<article class="card card--open span-4">
          <h3>${h}</h3>
          <p>${p}</p>
          <div class="panel">${lista(filas)}</div>
        </article>`).join('\n        ');

const nPartidos = Object.values(D.ligas).reduce((n, l) => n + l.ultimos.length, 0);

const html = `<!doctype html>
<html lang="es" data-type="software" data-radius="round" data-ground="sage" data-buttons="arrow" data-motion>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>scoreHound: resultados de fútbol, NBA y NFL para un grupo de amigos</title>
<meta name="description" content="LaLiga, Premier League, Championship, Champions League, NBA y NFL en una sola página, con datos de ESPN que se actualizan cada día.">
<meta property="og:type" content="website">
<meta property="og:title" content="scoreHound: resultados de fútbol, NBA y NFL">
<meta property="og:description" content="Seis ligas en una sola página, con datos de ESPN que se actualizan cada día.">
<meta property="og:image" content="share.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0a0a09">
<!-- <link rel="canonical" href="https://scorehound.vercel.app/"> cuando se publique como página principal -->
<meta name="site-kind" content="software">
<meta name="page-type" content="software">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Instrument+Sans:wdth,wght@75..100,400..600&family=JetBrains+Mono:wght@400..500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/system.css">
<link rel="stylesheet" href="assets/ui/cards.css">
<link rel="stylesheet" href="assets/motion/motion.css">
<link rel="stylesheet" href="assets/backgrounds/backgrounds.css">
<link rel="stylesheet" href="assets/layout/layout.css">
<link rel="stylesheet" href="assets/icons/icon.css">
<style>
:root {
  --p-bg: #0a0a09; --p-surface: #131311; --p-ink: #ece9e2; --p-muted: #9b978d;
  --p-accent: #d8232b; --p-accent-ink: #ffffff; --p-action: #d8232b; --p-action-ink: #ffffff;
  --p-inv-bg: #ece9e2; --p-inv-surface: #dad7d0; --p-inv-ink: #0a0a09; --p-inv-muted: #555451;
  --p-inv-accent: #d8232b; --p-inv-accent-ink: #ffffff; --p-inv-action: #d8232b; --p-inv-action-ink: #ffffff;
  --font-display: "Instrument Serif", Georgia, serif;
  --font-text: "Instrument Sans", system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --display-weight: 400;
  --display-tracking: -0.012em;
  --display-tracking-xl: -0.016em;
}
</style>
<link rel="stylesheet" href="assets/layout/demo.css">
<script>document.documentElement.classList.add('m-enter');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700)</script>
<script src="assets/backgrounds/backgrounds.js"></script>
<script>document.documentElement.classList.add('mo-js');setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)</script>
<link rel="modulepreload" href="assets/moments/moments.js">
<link rel="modulepreload" href="assets/moments/lib.js">
<link rel="modulepreload" href="assets/moments/cursor-spotlight/moment.js">
<link rel="modulepreload" href="assets/moments/iris-opens/moment.js">
<!-- page CSS: solo lo que va dentro de un visual y el kit no trae -->
<style>
  /* el logotipo de scoreHound: las dos o son los ojos del sabueso */
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .logo-ojos { white-space: nowrap; }
  .ojo { display: inline-block; width: .44em; height: .44em; vertical-align: 0; margin: 0 .03em; }
  .nav__logo { font-family: var(--font-display); font-size: 26px; letter-spacing: .01em; }
  /* el héroe: la foto a oscuras y una luz que sigue al puntero (cursor-spotlight), encima de la foto */
  .hero--product .hero__stage { background: #000; }
  .hero--product .hero__stage img { filter: brightness(.3) saturate(.8) contrast(1.1); }
  .hero--product .hero__stage.mo-cs { --mo-light: rgb(255 226 180 / .42); }
  .hero--product .hero__stage.mo-cs > .mo-cs__light { z-index: 2; mix-blend-mode: screen; }
  @media (max-width: 639px) { .hero--product .hero__stage { aspect-ratio: 4 / 3; } }
  /* la ventana de la app: el partido de cada liga y, al lado, sus goles uno a uno */
  .hero__art { background:
      radial-gradient(70% 60% at 18% 12%, color-mix(in oklab, var(--ground-surface) 80%, white), transparent 70%),
      radial-gradient(60% 50% at 90% 100%, color-mix(in oklab, var(--ground-bg) 80%, var(--ground-accent)), transparent 70%),
      var(--ground-bg); }
  .hero__art > .ly-piece--note { left: var(--s-6); bottom: var(--s-6); width: 300px; z-index: 2; }
  .d-note__line { display: flex; align-items: center; gap: 10px; padding: 7px 0; font-size: 13px; color: #3d4247; border-top: 1px solid rgb(0 0 0 / .06); }
  .d-note__line:first-of-type { border-top: 0; }
  .d-note__line i { width: 18px; height: 18px; border-radius: 50%; flex: none; display: grid; place-items: center; background: #fbe6e3; color: #a3271b; font-style: normal; font-size: 13px; font-weight: 600; }
  .d-note__line b { font-weight: 500; color: #16181a; }
  .hero__proof { font-size: var(--t-small); color: var(--muted); }
  #portada .frame { background:
      radial-gradient(70% 60% at 18% 12%, color-mix(in oklab, var(--ground-surface) 80%, white), transparent 70%),
      radial-gradient(60% 50% at 90% 100%, color-mix(in oklab, var(--ground-bg) 80%, var(--ground-accent)), transparent 70%),
      var(--ground-bg); padding: var(--s-7); border-radius: var(--r-lg); }
  .app .d-win__body { grid-template-columns: 170px minmax(0, 1fr) 300px; min-height: 0; }
  .app .d-row { grid-template-columns: 36px minmax(0, 1fr) 56px 150px; }
  .app .d-row.is-open { background: rgb(255 255 255 / .05); box-shadow: inset 2px 0 0 var(--accent); }
  .app .d-det { border-left: 1px solid rgb(255 255 255 / .07); padding: 16px 18px; display: grid; align-content: start; gap: 4px; font-size: 13px; color: #aeb3b8; }
  .app .d-det h5 { margin: 0 0 6px; font: 600 15px/1.3 var(--font-text); color: #eceef0; }
  .app .d-det .d-note__line { color: #c9cdd1; border-color: rgb(255 255 255 / .07); }
  .app .d-det .d-note__line b { color: #eceef0; }
  .app .d-det .porque { margin-top: 10px; color: #aeb3b8; }
  @media (max-width: 1023px) { .app .d-win__body { grid-template-columns: minmax(0, 1fr); } .app .d-side, .app .d-det { display: none; } }
  @media (max-width: 639px) { #portada .frame { padding: var(--s-3); } .app .d-row { grid-template-columns: 36px minmax(0, 1fr) 48px; } .app .d-chip { display: none; } }
  .d-row img { object-fit: contain; background: transparent; }
  /* resultados: cada fila llega escalonada cuando se abre su deporte (Emil Kowalski: ease-out, menos de 300 ms) */
  #resultados .frame { --ratio: 100%; background:
      radial-gradient(70% 60% at 18% 12%, color-mix(in oklab, var(--ground-surface) 80%, white), transparent 70%),
      radial-gradient(60% 50% at 90% 100%, color-mix(in oklab, var(--ground-bg) 80%, var(--ground-accent)), transparent 70%),
      var(--ground-bg); }
  .r-row { grid-template-columns: 64px minmax(0, 1fr) 72px 112px; padding: 11px 4px; }
  .r-escudos { display: flex; }
  .r-escudos img { width: 30px; height: 30px; }
  .r-escudos img + img { margin-left: -6px; }
  .d-win--dark .d-row b { color: #eceef0; white-space: normal; }
  .d-win--dark .d-row small { color: #9aa0a6; display: block; margin-top: 2px; white-space: normal; }
  #resultados .r-slot { --w: calc(100% - 48px); }
  .app .d-row small { white-space: nowrap; }
  .d-win--dark .d-row { border-color: rgb(255 255 255 / .07); }
  .r-pierde { color: #8d9298; font-weight: 400; }
  .r-res { font: 500 18px/1 var(--font-mono); color: #eceef0; }
  .r-res i { font-style: normal; padding: 0 .12em; }
  .r-liga { font-size: 13px; color: #9aa0a6; text-align: right; }
  @keyframes r-llega { from { opacity: 0; transform: translateY(8px); } }
  html:not([data-motion="off"]) .r-slot:not([hidden]) .r-row { animation: r-llega 260ms cubic-bezier(.23, 1, .32, 1) both; animation-delay: calc(var(--i) * 40ms); }
  @media (prefers-reduced-motion: reduce) { .r-slot .r-row { animation: none !important; } }
  @media (max-width: 639px) { .r-row { grid-template-columns: 52px minmax(0, 1fr) 56px; } .r-liga { display: none; } }
  .tabs .tab { border-color: transparent; border-radius: 0; background: none; padding-inline: 2px; margin-right: var(--s-4); }
  .tabs .tab[aria-selected="true"] { color: var(--ink); background: none; border-color: transparent; }
  .tabs .m-tab-ind { background: none; border-radius: 0; border-bottom: 2px solid var(--accent); }
  .tab-panel { margin-top: var(--s-5); }
  @media (max-width: 639px) { #resultados .frame { margin-top: var(--s-7); } .r-slot .r-row:nth-of-type(n+5) { display: none; } }
  /* jugadores: tres listas sobre el fondo claro */
  #jugadores .panel { --p-h: 330px; background: var(--g-alt, #dad7d0); padding: var(--s-4); }
  .j-win { box-shadow: 0 0 0 1px rgb(0 0 0 / .06); }
  .j-row { grid-template-columns: 18px 40px minmax(0, 1fr) auto; padding: 8px 2px; }
  .j-win .d-row small { color: #5d6268; }
  .j-pos { color: #5d6268; text-align: right; font-variant-numeric: tabular-nums; }
  .j-row .j-cara { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; object-position: 50% 10%; background: #eef0ee; }
  .j-row .j-escudo { width: 34px; height: 34px; object-fit: contain; background: transparent; }
  .j-row .num { font-weight: 500; color: #16181a; white-space: nowrap; }
  @media (max-width: 639px) { #jugadores .panel { --p-h: 296px; } #jugadores .card > p { display: none; } }
</style>
</head>
<body>
<!-- type: software (una web de resultados: la app es el producto)
     deal: hero product (re-repartido: Juan pidió volver a la foto a sangre y la luz de la versión de lujo), nav nav-mega, close close-type,
           footer footer-columns (re-repartido: el fondo iluminado de footer-statement choca con la noche de la marca), rhythm dark-band, buttons arrow,
           mark wordmark (el logotipo con ojos de scoreHound), ground sage
     palette: los colores del cliente (start.mjs brand): noche #0a0a09, marfil #ece9e2, rojo #d8232b; pairing instrument-serif (--force: el logotipo del cliente es una serif de alto contraste)
     moments: cursor-spotlight en el héroe (la luz del sabueso sobre la foto), iris-opens en #jugadores (el ojo se abre)
     plan: hero (1), portada (1, app-frame: el partido de cada liga), resultados (1, pestañas por deporte), jugadores (1, fondo claro), footer.closing (1) -->
<header class="nav">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">Saltar al contenido</a>
    <a class="nav__logo" href="#top">${marca}</a>
    <nav class="nav__links" aria-label="Principal">
      <div class="nav__item">
        <a class="nav__link" href="#portada">Ligas <svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
        <div class="nav__menu">
          <div class="wrap grid">
            <div class="menu-col span-3">
              <p class="t-label">Deportes</p>
              <a href="#tp-futbol">Fútbol<span>LaLiga, Premier, Championship y Champions</span></a>
              <a href="#tp-nba">NBA<span>${partidosDe('nba').length} partidos esta semana</span></a>
              <a href="#tp-nfl">NFL<span>${partidosDe('nfl').length} partidos de la semana</span></a>
            </div>
            <a class="menu-card span-3 start-10" href="#jugadores">
              <div class="panel"><img class="frame__img" src="img/bernabeu.jpg" alt="El Santiago Bernabéu iluminado de noche" data-source="library" data-subject="estadio de fútbol de noche"></div>
              <span class="t-card">Jugadores de la jornada</span>
              <span class="t-small muted">Goles, puntos y yardas</span>
            </a>
          </div>
        </div>
      </div>
      <div class="nav__item"><a class="nav__link" href="#jugadores">Jugadores</a></div>
    </nav>
    <div class="nav__actions">
      <a class="btn btn--primary" href="#resultados">Ver los resultados<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></a>
    </div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="Menú">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    </button>
  </div>
</header>

<main id="top">
  <section class="hero hero--product" data-enter aria-labelledby="hero-h">
    <div class="wrap"><div class="hero-text hero__in">
      <div class="hero__head">
        <div>
          <h1 id="hero-h">Resultados de fútbol, NBA y NFL</h1>
          <p class="hero__lead">Seis ligas en una página, con datos de ESPN a las 9:00 y a las 23:45. Para que nadie vuelva a preguntar en el grupo cómo quedó el Barça.</p>
        </div>
        <div class="btn-row"><a class="btn btn--primary" href="#resultados">Ver los resultados<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></a></div>
      </div>
      <div class="hero__stage" data-moment="cursor-spotlight" data-moment-opts='{"rest": [0.62, 0.32], "radius": 380, "grid": false}'>
        <img src="img/lamine-yamal.jpg" alt="Lamine Yamal conduce el balón con la selección española en 2025" style="--ly-pos: 50% 28%" fetchpriority="high" data-source="library" data-subject="futbolista con la selección española">
      </div>
    </div></div>
  </section>

  <section class="section" id="portada" aria-labelledby="port-h">
    <div class="wrap">
      <div class="section-head">
        <h2 id="port-h">El partido de cada liga. <span class="muted">${esc(eq(top.local.equipo).corto)} ${top.local.marcador}-${top.visitante.marcador} ${esc(eq(top.visitante.equipo).corto)}, el primero.</span></h2>
      </div>
      <div class="frame" role="img" aria-label="La portada de scoreHound: el partido más importante de cada liga y, al lado, los goles del ${esc(eq(top.local.equipo).corto)} ${top.local.marcador}-${top.visitante.marcador} ${esc(eq(top.visitante.equipo).corto)}">
        <div class="d-win d-win--dark ui ui-portada app" aria-hidden="true">
          <div class="d-win__bar"><span class="d-win__dots"><i></i><i></i><i></i></span><span>scoreHound, portada del ${esc(dia(D.generadoEn))}</span></div>
          <div class="d-win__body">
            <div class="d-side">
              <span class="is-on"><i></i>Portada</span><span><i></i>Resultados</span><span><i></i>Jugadores</span>
              <span class="d-side__label">Ligas</span><span><i></i>LaLiga</span><span><i></i>Premier</span><span><i></i>Championship</span><span><i></i>Champions</span><span><i></i>NBA</span><span><i></i>NFL</span>
            </div>
            <div class="d-main">
              <div class="d-main__head"><h4>Lo más importante</h4><span class="d-btn">${nPartidos} partidos</span></div>
              <div class="d-rows">
              ${filasHeroe}
              </div>
            </div>
            <div class="d-det">
              <h5>${esc(eq(top.local.equipo).nombre)} ${top.local.marcador}-${top.visitante.marcador} ${esc(eq(top.visitante.equipo).nombre)}</h5>
              <span>${esc(D.ligas[top.liga].nombre)}, ${esc(dia(top.inicio))}${top.sede ? `, ${esc(top.sede)}` : ''}</span>
              ${pasos}
              <p class="porque">Por qué es el partido: ${esc((top.motivos ?? []).join(', '))}.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="resultados" aria-labelledby="res-h">
    <div class="wrap">
      <div class="grid grid--top">
        <div class="span-5">
          <div class="section-head">
            <h2 id="res-h">Resultados de la jornada. <span class="muted">Con escudos y goles.</span></h2>
          </div>
          <div class="tabs" role="tablist" aria-label="Deporte">${tabs}</div>
          ${paneles}
        </div>
        <div class="frame frame--split span-6 start-7">
          <div class="stage stage--fade-br">
            ${pantallas}
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="section ground-inverse" id="jugadores" style="--h: 1; --hm: 2" data-moment="iris-opens" data-moment-opts='{"from": "base"}' aria-labelledby="jug-h">
    <div class="wrap">
      <div class="section-head">
        <h2 id="jug-h">Jugadores de la jornada. <span class="muted">Los que más marcaron en cada deporte.</span></h2>
      </div>
      <div class="grid">
        ${tarjetas}
      </div>
    </div>
  </section>
</main>

<footer class="footer closing" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--type">
      <div class="section-head">
        <h2 id="close-h">La jornada, lista a las 9:00</h2>
        <p>Cada mañana con lo que pasó de noche, y en directo mientras se juega.</p>
      </div>
      <a class="btn btn--primary btn--xl btn--wide" href="#resultados">Ver los resultados<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></a>
    </div>
    <div class="closing__links">
      <div class="grid">
        <div class="span-4 stack-4">
          <a class="nav__logo" href="#top">${marca}</a>
          <p class="footer__lede">Resultados de seis ligas para Juan y sus amigos. Sin anuncios y sin cuentas.</p>
        </div>
        <div class="span-4 footer__col"><h3>Deportes</h3><ul><li><a href="#tp-futbol">Fútbol</a></li><li><a href="#tp-nba">NBA</a></li><li><a href="#tp-nfl">NFL</a></li></ul></div>
        <div class="span-4 footer__col"><h3>Secciones</h3><ul><li><a href="#portada">Ligas</a></li><li><a href="#jugadores">Jugadores</a></li></ul></div>
      </div>
      <div class="footer__legal">
        <span>&copy; 2026 scoreHound</span>
        <div class="socials"></div>
        <a class="credits" href="credits.html">Fotos vía Wikimedia Commons; datos, escudos y retratos de ESPN</a>
      </div>
    </div>
  </div>
</footer>

<nav class="actionbar" aria-label="Acción rápida">
  <a class="btn btn--primary" href="#resultados">Ver los resultados<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></a>
</nav>

<script>
  // un enlace a un deporte (#tp-nba) abre su pestaña
  function abrePestana() { const m = location.hash.match(/^#tp-(\w+)$/); if (m) document.getElementById('tab-' + m[1])?.click(); }
  addEventListener('hashchange', abrePestana); addEventListener('DOMContentLoaded', abrePestana);
</script>
<script type="module" src="assets/system.js"></script>
<script type="module" src="assets/motion/motion.js"></script>
<script type="module" src="assets/layout/layout.js"></script>
</body>
</html>
`;
writeFileSync(join(AQUI, 'index.html'), html);

writeFileSync(join(AQUI, 'credits.html'), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>scoreHound: créditos de fotos y datos</title><meta name="description" content="De dónde salen las fotos, los escudos y los datos de scoreHound.">
<style>body{margin:0;background:#0a0a09;color:#ece9e2;font:16px/1.6 system-ui,sans-serif}main{max-width:62ch;margin:0 auto;padding:48px 24px}a{color:#ece9e2}h1{font-size:32px;line-height:1.1}</style></head>
<body><main><h1>Créditos</h1>
<p>Datos, escudos, logotipos de las ligas y retratos de jugadores de NBA y NFL: API pública de ESPN. Los nombres y logotipos son marcas de sus dueños.</p>
<p>Lamine Yamal con la selección española: Biso, CC BY 4.0, Wikimedia Commons.</p>
<p>Santiago Bernabéu de noche: Luis García (Zaqarbal), CC BY-SA 3.0, Wikimedia Commons.</p>
<p><a href="index.html">Volver a scoreHound</a></p></main></body></html>
`);

writeFileSync(join(AQUI, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#0a0a09"/><ellipse cx="50" cy="50" rx="38" ry="41" fill="none" stroke="#ece9e2" stroke-width="9"/><circle cx="50" cy="50" r="22" fill="#f2b33d"/><circle cx="50" cy="50" r="9" fill="#0a0a09"/></svg>`);
console.log('index.html:', html.length, 'caracteres;', nPartidos, 'partidos');
