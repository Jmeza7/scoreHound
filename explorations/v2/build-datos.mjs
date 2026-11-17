// Instantánea de datos REALES para los prototipos de dirección de la revista (explorations/v2).
// Lee public/data (sync diario de ESPN) y, para los partidos más relevantes, pide a ESPN
// el jugador destacado (NBA/NFL) y los goleadores (fútbol). Escribe datos.js.
// Uso: node explorations/v2/build-datos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(AQUI, '../../public/data');
const lee = (p) => JSON.parse(readFileSync(join(DATA, p), 'utf8'));

const LIGAS = {
  laliga: { nombre: 'LaLiga', deporte: 'futbol', espn: 'soccer/esp.1' },
  premier: { nombre: 'Premier League', deporte: 'futbol', espn: 'soccer/eng.1' },
  championship: { nombre: 'Championship', deporte: 'futbol', espn: 'soccer/eng.2' },
  champions: { nombre: 'Champions League', deporte: 'futbol', espn: 'soccer/uefa.champions' },
  nfl: { nombre: 'NFL', deporte: 'nfl', espn: 'football/nfl' },
  nba: { nombre: 'NBA', deporte: 'nba', espn: 'basketball/nba' },
};

const equipos = Object.fromEntries(lee('equipos.json').equipos.map((e) => [e.id, e]));
const DIA = 86_400_000;
const ahora = Date.now();

function relevancia(p, tablaPos) {
  const a = p.local.marcador, b = p.visitante.marcador;
  const dif = Math.abs(a - b), total = a + b;
  const dep = LIGAS[p.liga].deporte;
  let s = 0;
  if (dep === 'futbol') s += (dif <= 1 ? 3 : 0) + Math.min(total, 6) * 0.6;
  if (dep === 'nba') s += (dif <= 3 ? 4 : dif <= 8 ? 2 : 0) + (total > 250 ? 1.5 : 0);
  if (dep === 'nfl') s += (dif <= 3 ? 4 : dif <= 8 ? 2 : 0) + (total > 60 ? 1 : 0);
  for (const lado of [p.local, p.visitante]) {
    const pos = tablaPos[lado.equipo];
    if (pos && pos <= 4) s += 2;
  }
  if (p.detalle && /prórroga|penaltis/.test(p.detalle)) s += 2;
  if (p.liga === 'champions') s += 1;
  return Math.round(s * 10) / 10;
}

// Un scoreboard por día y liga sirve para todos sus partidos: se guarda la promesa.
const cache = new Map();
function json(url) {
  if (!cache.has(url)) cache.set(url, fetch(url, { signal: AbortSignal.timeout(15000) }).then((r) => (r.ok ? r.json() : null)));
  return cache.get(url);
}

/** Jugador destacado (NBA/NFL) o goleadores (fútbol) de un partido, desde el scoreboard de su día. */
async function protagonistas(p) {
  const fecha = new Date(new Date(p.inicio).getTime() - 5 * 3600_000).toISOString().slice(0, 10).replaceAll('-', '');
  const sb = await json(`https://site.api.espn.com/apis/site/v2/sports/${LIGAS[p.liga].espn}/scoreboard?dates=${fecha}&limit=300`);
  const ev = sb?.events?.find((e) => `${LIGAS[p.liga].deporte}:${e.id}` === p.id);
  const c = ev?.competitions?.[0];
  if (!c) return {};
  if (LIGAS[p.liga].deporte === 'futbol') {
    const goles = (c.details ?? [])
      .filter((d) => d.scoringPlay)
      .map((d) => ({ minuto: d.clock?.displayValue ?? '', jugador: d.athletesInvolved?.[0]?.displayName ?? '', propia: !!d.ownGoal, pen: !!d.penaltyKick }));
    return { goles };
  }
  // NFL da los líderes a nivel de partido; NBA, dentro de cada equipo. Se miran los dos y gana el mayor.
  const grupos = [
    ...(c.leaders ?? []),
    ...(c.competitors ?? []).flatMap((x) => (x.leaders ?? []).map((l) => ({ ...l, equipo: x.team?.id }))),
  ];
  const candidatos = grupos
    .filter((l) => l.name === 'points' || l.name === 'passingYards')
    .flatMap((l) => (l.leaders ?? []).map((x) => ({ ...x, equipo: l.equipo ?? x.team?.id })));
  const lider = candidatos.sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  if (!lider?.athlete) return {};
  return {
    estrella: {
      nombre: lider.athlete.displayName,
      foto: lider.athlete.headshot ?? null,
      dato: lider.displayValue,
      equipo: `${LIGAS[p.liga].deporte}:${lider.equipo ?? ''}`,
    },
  };
}

const salida = { generadoEn: lee('estado.json').generadoEn, ligas: {}, destacados: [] };

for (const [slug, info] of Object.entries(LIGAS)) {
  const cal = lee(`ligas/${slug}/calendario.json`).partidos;
  const clas = lee(`ligas/${slug}/clasificacion.json`);
  const tablaPos = {};
  for (const g of clas.grupos) for (const f of g.filas) tablaPos[f.equipo] = f.pos;

  const finales = cal.filter((p) => p.estado === 'final');
  const ultimo = finales.length ? Math.max(...finales.map((p) => +new Date(p.inicio))) : 0;
  // La última «jornada»: finales hasta 4 días antes del último partido jugado.
  const ultimos = finales
    .filter((p) => +new Date(p.inicio) >= ultimo - 4 * DIA)
    .map((p) => ({ ...p, relevancia: relevancia(p, tablaPos) }))
    .sort((a, b) => b.relevancia - a.relevancia);
  const proximos = cal
    .filter((p) => p.estado === 'programado' && +new Date(p.inicio) > ahora && +new Date(p.inicio) < ahora + 7 * DIA)
    .slice(0, 8);

  const grupo = clas.grupos[0];
  salida.ligas[slug] = {
    nombre: info.nombre,
    deporte: info.deporte,
    temporada: clas.temporada,
    columnas: clas.columnas,
    grupoNombre: grupo.nombre,
    tabla: grupo.filas.slice(0, 8),
    leyenda: clas.leyenda,
    ultimos,
    proximos,
  };
  for (const p of ultimos.slice(0, info.deporte === 'futbol' ? 3 : 4)) salida.destacados.push(p);
}

salida.destacados.sort((a, b) => b.relevancia - a.relevancia);
for (const p of salida.destacados) Object.assign(p, await protagonistas(p));
// Los mismos protagonistas dentro de cada liga.
const porId = Object.fromEntries(salida.destacados.map((p) => [p.id, p]));
for (const l of Object.values(salida.ligas)) l.ultimos = l.ultimos.map((p) => porId[p.id] ?? p);
// Más protagonistas para la portada: hasta 12 por liga de NBA y NFL, y 6 por liga de fútbol.
for (const l of Object.values(salida.ligas)) {
  for (const p of l.ultimos.slice(0, l.deporte === 'futbol' ? 6 : 12)) if (!porId[p.id]) Object.assign(p, await protagonistas(p));
}

const usados = new Set();
const marca = (p) => [p.local.equipo, p.visitante.equipo].forEach((id) => usados.add(id));
for (const l of Object.values(salida.ligas)) {
  l.ultimos.forEach(marca);
  l.proximos.forEach(marca);
  l.tabla.forEach((f) => usados.add(f.equipo));
}
salida.equipos = Object.fromEntries([...usados].filter((id) => equipos[id]).map((id) => [id, equipos[id]]));

writeFileSync(join(AQUI, 'datos.js'), `// Generado por build-datos.mjs a partir de public/data (ESPN). No editar a mano.\nwindow.SH_DATOS = ${JSON.stringify(salida)};\n`);
console.log('destacados:', salida.destacados.slice(0, 8).map((p) => `${p.liga} ${equipos[p.local.equipo]?.corto} ${p.local.marcador}-${p.visitante.marcador} ${equipos[p.visitante.equipo]?.corto} (${p.relevancia})${p.estrella ? ' * ' + p.estrella.nombre + ' ' + p.estrella.dato : ''}${p.goles ? ' goles:' + p.goles.map((g) => g.jugador).join('/') : ''}`).join('\n'));
