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

/**
 * Importancia de un partido: una puntuación y los motivos en español, para que se vea por qué sale.
 * Lo que pesa, de más a menos: lo que había en juego por la clasificación, la competición,
 * la sorpresa, la igualdad y el final, y las actuaciones individuales.
 * Los favoritos del usuario no entran aquí: el cliente los pone siempre delante.
 */
const PESO_COMPETICION = { champions: 3, laliga: 2, premier: 1.5, championship: 0, nba: 0, nfl: 0 };
const ARRIBA = { futbol: 4, nba: 4, nfl: 4 }; // «de arriba»: entre los 4 primeros de su tabla (NFL: de su conferencia)
const ordinal = (n) => `${n}.º`;

function relevancia(p, rango) {
  const dep = LIGAS[p.liga].deporte;
  const a = p.local.marcador, b = p.visitante.marcador, dif = Math.abs(a - b);
  const motivos = [];
  let s = PESO_COMPETICION[p.liga] ?? 0;
  if (p.liga === 'champions') motivos.push('Champions League');

  // 1. Lo que había en juego
  const rl = rango[p.local.equipo], rv = rango[p.visitante.equipo];
  const arriba = (r) => r && r <= ARRIBA[dep];
  if (arriba(rl) && arriba(rv)) { s += 5; motivos.push(`duelo de arriba (${ordinal(Math.min(rl, rv))} contra ${ordinal(Math.max(rl, rv))})`); }
  else if (arriba(rl) || arriba(rv)) { s += 2; motivos.push(`juega el ${ordinal(arriba(rl) ? rl : rv)}`); }
  if ((rl === 1 || rv === 1) && !(arriba(rl) && arriba(rv))) s += 1;

  // 2. La sorpresa: gana el de abajo a uno de arriba
  if (a !== b && rl && rv) {
    const [rg, rp] = a > b ? [rl, rv] : [rv, rl];
    if (arriba(rp) && rg - rp >= 8) { s += 3; motivos.push(`campanada: el ${ordinal(rg)} gana al ${ordinal(rp)}`); }
  }

  // 3. Igualdad y final
  const igualado = dep === 'futbol' ? dif <= 1 : dep === 'nba' ? dif <= 5 : dif <= 3;
  if (igualado) { s += 2; if (dep !== 'futbol') motivos.push(`decidido por ${dif}`); }
  if (/prórroga/.test(p.detalle ?? '')) { s += 2; motivos.push('prórroga'); }
  if (dep === 'futbol' && p.goles?.length) {
    // Recorre los goles en orden para ver remontadas y goles decisivos al final.
    let gl = 0, gv = 0, ibaPerdiendo = { local: false, visitante: false }, ultimoCambio = null;
    for (const g of [...p.goles].sort((x, y) => x.segundos - y.segundos)) {
      const antes = Math.sign(gl - gv);
      if (g.equipo === p.local.equipo) gl++; else gv++;
      if (gl < gv) ibaPerdiendo.local = true;
      if (gv < gl) ibaPerdiendo.visitante = true;
      if (Math.sign(gl - gv) !== antes) ultimoCambio = g;
    }
    const ganador = a > b ? 'local' : a < b ? 'visitante' : null;
    if (ganador && ibaPerdiendo[ganador]) { s += 2; motivos.push('remontada'); }
    if (ultimoCambio && ultimoCambio.segundos >= 85 * 60) { s += 2; motivos.push(a === b ? `empate en el ${ultimoCambio.minuto}` : `gol decisivo en el ${ultimoCambio.minuto}`); }
    if (a + b >= 5) { s += 1; motivos.push(`${a + b} goles`); }
    const porJugador = {};
    for (const g of p.goles) if (!g.propia) porJugador[g.jugador] = (porJugador[g.jugador] ?? 0) + 1;
    const [mj, mn] = Object.entries(porJugador).sort((x, y) => y[1] - x[1])[0] ?? [];
    if (mn >= 3) { s += 2; motivos.push(`hat-trick de ${mj}`); } else if (mn === 2) { s += 1; motivos.push(`doblete de ${mj}`); }
  }

  // 4. Actuaciones
  const v = p.estrella?.valor ?? 0;
  if (dep === 'nba' && v >= 40) { s += 2; motivos.push(`${v} puntos de ${p.estrella.nombre}`); }
  if (dep === 'nfl') {
    const td = +(p.estrella?.dato.match(/(\d+) TD/)?.[1] ?? 0);
    if (v >= 350 || td >= 4) { s += 2; motivos.push(`${p.estrella.nombre}: ${v} yardas${td ? ` y ${td} TD` : ''}`); }
  }
  return { relevancia: Math.round(s * 10) / 10, motivos };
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
      .map((d) => ({ minuto: d.clock?.displayValue ?? '', segundos: d.clock?.value ?? 0, jugador: d.athletesInvolved?.[0]?.displayName ?? '', equipo: d.team?.id ? `futbol:${d.team.id}` : null, propia: !!d.ownGoal, pen: !!d.penaltyKick }));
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
      valor: lider.value ?? 0,
      equipo: `${LIGAS[p.liga].deporte}:${lider.equipo ?? ''}`,
    },
  };
}

const salida = { generadoEn: lee('estado.json').generadoEn, ligas: {}, destacados: [] };

for (const [slug, info] of Object.entries(LIGAS)) {
  const cal = lee(`ligas/${slug}/calendario.json`).partidos;
  const clas = lee(`ligas/${slug}/clasificacion.json`);
  // Puesto de cada equipo en su tabla. En la NFL, el puesto en su conferencia (las tablas son divisiones).
  const rango = {};
  for (const g of clas.grupos) for (const f of g.filas) rango[f.equipo] = info.deporte === 'nfl' ? f.valores.conf : f.pos;

  const finales = cal.filter((p) => p.estado === 'final');
  const ultimo = finales.length ? Math.max(...finales.map((p) => +new Date(p.inicio))) : 0;
  // La última «jornada»: finales hasta 4 días antes del último partido jugado.
  const ultimos = finales.filter((p) => +new Date(p.inicio) >= ultimo - 4 * DIA);
  // Goleadores y estrellas de todos los partidos (un scoreboard por día y liga, en caché).
  for (const p of ultimos) Object.assign(p, await protagonistas(p));
  for (const p of ultimos) Object.assign(p, relevancia(p, rango));
  ultimos.sort((a, b) => b.relevancia - a.relevancia);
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

const usados = new Set();
const marca = (p) => [p.local.equipo, p.visitante.equipo].forEach((id) => usados.add(id));
for (const l of Object.values(salida.ligas)) {
  l.ultimos.forEach(marca);
  l.proximos.forEach(marca);
  l.tabla.forEach((f) => usados.add(f.equipo));
}
salida.equipos = Object.fromEntries([...usados].filter((id) => equipos[id]).map((id) => [id, equipos[id]]));

writeFileSync(join(AQUI, 'datos.js'), `// Generado por build-datos.mjs a partir de public/data (ESPN). No editar a mano.\nwindow.SH_DATOS = ${JSON.stringify(salida)};\n`);
for (const l of Object.values(salida.ligas)) {
  console.log(`\n${l.nombre}`);
  for (const p of l.ultimos.slice(0, 4)) console.log(`  ${p.relevancia}  ${equipos[p.local.equipo]?.corto} ${p.local.marcador}-${p.visitante.marcador} ${equipos[p.visitante.equipo]?.corto}: ${p.motivos.join(', ') || '(nada especial)'}`);
}
