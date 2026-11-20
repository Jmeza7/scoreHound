// La ficha de cada equipo (public/data/equipos/<deporte>-<id>.json): plantilla, sus mejores jugadores,
// goles o puntos a favor y en contra y, en fútbol, cómo va en las copas. Todo de ESPN; lo que falte, falta.
// Ver docs/data-contract.md, «equipos/<id>.json».
import { idEquipo, partidoDesdeEspn } from '../../api/_lib/partido.mjs';

const CORE = 'https://sports.core.api.espn.com/v2/sports';

/** Las copas de cada liga de fútbol (la Champions va aparte: ya está en public/data/ligas/champions). */
const COPAS = {
  laliga: [['esp.copa_del_rey', 'Copa del Rey']],
  premier: [['eng.fa', 'FA Cup'], ['eng.league_cup', 'Carabao Cup']],
  championship: [['eng.fa', 'FA Cup'], ['eng.league_cup', 'Carabao Cup']],
};

const POSICION = {
  futbol: { G: 'Porteros', D: 'Defensas', M: 'Centrocampistas', F: 'Delanteros' },
  nba: { G: 'Bases y escoltas', F: 'Aleros y ala-pívots', C: 'Pívots', PG: 'Bases y escoltas', SG: 'Bases y escoltas', SF: 'Aleros y ala-pívots', PF: 'Aleros y ala-pívots' },
  nfl: { offense: 'Ataque', defense: 'Defensa', specialTeam: 'Equipos especiales' },
};

const LIDERES_CORE = {
  nba: [
    ['pointsPerGame', 'puntos', 'Puntos por partido', 'puntos'],
    ['reboundsPerGame', 'rebotes', 'Rebotes por partido', 'rebotes'],
    ['assistsPerGame', 'asistencias', 'Asistencias por partido', 'asistencias'],
    ['blocksPerGame', 'tapones', 'Tapones por partido', 'tapones'],
  ],
  nfl: [
    ['passingYards', 'pase', 'Yardas de pase', 'yardas'],
    ['rushingYards', 'carrera', 'Yardas de carrera', 'yardas'],
    ['receivingYards', 'recepcion', 'Yardas de recepción', 'yardas'],
    ['totalTackles', 'placajes', 'Placajes', 'placajes'],
    ['sacks', 'sacks', 'Sacks', 'sacks'],
    ['interceptions', 'intercepciones', 'Intercepciones', 'intercepciones'],
  ],
};

/** Rondas de copa de ESPN en español. Si no se conoce, se deja como viene. */
const RONDAS = [
  [/^league phase$/i, 'Fase liga'], [/^first round$/i, 'Primera ronda'], [/^second round$/i, 'Segunda ronda'],
  [/^third round$/i, 'Tercera ronda'], [/^fourth round$/i, 'Cuarta ronda'], [/^fifth round$/i, 'Quinta ronda'],
  [/^round of 32$/i, 'Dieciseisavos'], [/^round of 16$/i, 'Octavos'], [/^quarter-?finals?$/i, 'Cuartos'],
  [/^semi-?finals?$/i, 'Semifinales'], [/^final$/i, 'Final'], [/^knockout round playoffs?$/i, 'Playoff'],
];
const ronda = (t) => (t ? (RONDAS.find(([re]) => re.test(t.trim()))?.[1] ?? t) : null);

const redondea = (v) => (Number.isInteger(v) ? v : Math.round(v * 10) / 10);
const stat = (lista, nombre) => lista?.find((s) => s.name === nombre)?.value ?? null;
const https = (u) => u?.replace(/^http:/, 'https:');

function jugadorDe(a, deporte, grupo) {
  const pos = a.position?.abbreviation ?? null;
  return {
    id: String(a.id),
    nombre: a.displayName ?? a.fullName ?? '?',
    dorsal: a.jersey ?? null,
    posicion: pos,
    grupo: deporte === 'nfl' ? (POSICION.nfl[grupo] ?? 'Otros') : (POSICION[deporte][pos] ?? 'Otros'),
    edad: a.age ?? null,
    foto: a.headshot?.href ?? null,
  };
}

/** Fútbol: las cifras de cada jugador vienen en la plantilla (de la liga). */
function cifrasFutbol(a) {
  const cats = a.statistics?.splits?.categories ?? [];
  const todas = cats.flatMap((c) => c.stats ?? []);
  return {
    partidos: stat(todas, 'appearances'),
    goles: stat(todas, 'totalGoals'),
    asistencias: stat(todas, 'goalAssists'),
    encajados: stat(todas, 'goalsConceded'),
    paradas: stat(todas, 'saves'),
  };
}

function lideresFutbol(atletas, nombreLiga) {
  const conCifras = atletas.map((a) => ({ a, c: cifrasFutbol(a) }));
  const top = (k, titulo, unidad) => ({
    clave: k,
    titulo,
    unidad,
    jugadores: conCifras
      .filter((x) => (x.c[k] ?? 0) > 0)
      .sort((x, y) => y.c[k] - x.c[k])
      .slice(0, 5)
      .map((x) => ({ nombre: x.a.displayName, foto: null, valor: x.c[k], partidos: x.c.partidos, extra: null })),
  });
  const porteros = conCifras
    .filter((x) => x.a.position?.abbreviation === 'G' && (x.c.partidos ?? 0) > 0)
    .sort((x, y) => (y.c.partidos ?? 0) - (x.c.partidos ?? 0))
    .map((x) => ({ nombre: x.a.displayName, foto: null, valor: x.c.encajados ?? 0, partidos: x.c.partidos, extra: x.c.paradas !== null ? `${x.c.paradas} paradas` : null }));
  return [
    top('goles', `Goleadores en ${nombreLiga}`, 'goles'),
    top('asistencias', `Asistencias en ${nombreLiga}`, 'asistencias'),
    { clave: 'porteros', titulo: `Porteros: goles encajados en ${nombreLiga}`, unidad: 'encajados', jugadores: porteros },
  ].filter((c) => c.jugadores.length);
}

async function lideresCore(deporte, liga, temporada, espnId, porId, json) {
  const j = await json(`${CORE}/${liga.espn.replace('/', '/leagues/')}/seasons/${temporada}/types/2/teams/${espnId}/leaders`);
  const out = [];
  for (const [espn, clave, titulo, unidad] of LIDERES_CORE[deporte]) {
    const cat = j?.categories?.find((c) => c.name === espn);
    const jugadores = [];
    for (const l of (cat?.leaders ?? []).slice(0, 3)) {
      const id = l.athlete?.$ref?.match(/athletes\/(\d+)/)?.[1];
      let a = id ? porId.get(id) : null;
      if (!a && l.athlete?.$ref) a = await json(https(l.athlete.$ref)).catch(() => null); // fuera de la plantilla activa
      if (!a) continue;
      jugadores.push({ nombre: a.displayName ?? a.nombre ?? '?', foto: a.headshot?.href ?? a.foto ?? null, valor: redondea(Number(l.value) || 0), partidos: null, extra: null });
    }
    if (jugadores.length) out.push({ clave, titulo, unidad, jugadores });
  }
  return out;
}

/** A favor y en contra, del récord del equipo (goles en fútbol; puntos en NBA y NFL). */
function resumenDe(team, deporte) {
  const s = team?.record?.items?.find((i) => /overall|total/i.test(i.description ?? i.type ?? ''))?.stats ?? team?.record?.items?.[0]?.stats;
  if (!s) return null;
  const v = (n) => stat(s, n);
  if (deporte === 'nba') return { unidad: 'puntos por partido', aFavor: redondea(v('avgPointsFor') ?? 0), enContra: redondea(v('avgPointsAgainst') ?? 0), partidos: v('gamesPlayed') };
  return { unidad: deporte === 'futbol' ? 'goles' : 'puntos', aFavor: v('pointsFor'), enContra: v('pointsAgainst'), partidos: v('gamesPlayed') };
}

/** Un partido de copa, desde el calendario del equipo. */
function partidoCopa(ev, espnId) {
  const c = ev.competitions?.[0];
  const yo = c?.competitors?.find((x) => String(x.id) === String(espnId));
  const el = c?.competitors?.find((x) => String(x.id) !== String(espnId));
  if (!yo || !el) return null;
  const tipo = c.status?.type ?? {};
  const marc = (x) => (x.score === undefined ? null : Number(x.score?.value ?? x.score?.displayValue ?? x.score));
  const nota = c.notes?.[0]?.headline ?? null;
  const penaltis = /penalt/i.test(nota ?? '') || /PEN/.test(tipo.name ?? '');
  const ganaPen = penaltis && nota ? new RegExp(String(yo.team?.shortDisplayName ?? yo.team?.displayName ?? '###').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(nota.split(' win')[0]) : null;
  const terminado = tipo.completed === true || tipo.state === 'post';
  return {
    fecha: ev.date,
    ronda: ronda(ev.seasonType?.name && !/\d{4}/.test(ev.seasonType.name) ? ev.seasonType.name : penaltis ? null : nota),
    rival: el.team?.displayName ?? '?',
    rivalEscudo: el.team?.logos?.[0]?.href ?? el.team?.logo ?? null,
    enCasa: yo.homeAway === 'home',
    terminado,
    marcador: terminado ? [marc(yo), marc(el)] : null,
    penaltis: penaltis ? (ganaPen === null ? true : ganaPen ? 'gana' : 'pierde') : null,
  };
}

async function copasDe(liga, espnId, json, espnSite) {
  const out = [];
  for (const [slug, nombre] of COPAS[liga.slug] ?? []) {
    const [jugados, futuros] = await Promise.all([
      json(`${espnSite}/soccer/${slug}/teams/${espnId}/schedule`).catch(() => null),
      json(`${espnSite}/soccer/${slug}/teams/${espnId}/schedule?fixture=true`).catch(() => null),
    ]);
    const vistos = new Set();
    const partidos = [...(jugados?.events ?? []), ...(futuros?.events ?? [])]
      .filter((e) => !vistos.has(e.id) && vistos.add(e.id))
      .map((e) => partidoCopa(e, espnId))
      .filter(Boolean)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    const jugadosYa = partidos.filter((p) => p.terminado);
    const ult = jugadosYa.at(-1);
    const pendiente = partidos.some((p) => !p.terminado);
    let estado = 'sin_debutar';
    if (ult) {
      const [a, b] = ult.marcador ?? [0, 0];
      const pierde = a < b || (a === b && ult.penaltis === 'pierde');
      estado = pendiente ? 'sigue' : pierde ? 'eliminado' : ult.ronda === 'Final' ? 'campeon' : 'sigue';
    }
    out.push({ competicion: nombre, estado, partidos });
  }
  return out;
}

/**
 * @param equipo  entrada de equipos.json ({ id, deporte, ligas })
 * @param liga    la liga principal del equipo (config.mjs)
 */
/**
 * Todos los partidos de liga del equipo en la temporada (jugados y por jugar), del calendario del equipo en ESPN,
 * para que su ficha deje ir hasta el primer partido aunque la ventana del sync sea de 14 días. El calendario del
 * equipo trae el marcador como objeto ({ value, displayValue }): se pasa a texto y se normaliza como siempre.
 */
export async function temporadaDe(liga, espnId, json, espnSite) {
  const base = `${espnSite}/${liga.espn}/teams/${espnId}/schedule`;
  const [jugados, futuros] = await Promise.all([json(base).catch(() => null), liga.deporte === 'futbol' ? json(`${base}?fixture=true`).catch(() => null) : null]);
  const texto = (ev) => ({ ...ev, competitions: (ev.competitions ?? []).map((c) => ({ ...c, competitors: (c.competitors ?? []).map((x) => ({ ...x, score: x.score?.displayValue ?? x.score })) })) });
  const vistos = new Map();
  for (const ev of [...(jugados?.events ?? []), ...(futuros?.events ?? [])]) {
    try {
      const p = partidoDesdeEspn(texto(ev), liga.slug, liga.deporte);
      if (p) vistos.set(p.id, p);
    } catch {
      /* un partido raro no tumba la ficha */
    }
  }
  return [...vistos.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export async function fichaDeEquipo(equipo, liga, json, ahora, espnSite) {
  const espnId = equipo.id.split(':')[1];
  const base = `${espnSite}/${liga.espn}/teams/${espnId}`;
  const [plantillaJ, teamJ] = await Promise.all([json(`${base}/roster`), json(base).catch(() => null)]);
  const deporte = equipo.deporte;
  // NFL: la plantilla viene por unidades; las listas de lesionados y prácticas no cuentan como plantilla.
  const grupos = deporte === 'nfl'
    ? (plantillaJ?.athletes ?? []).filter((g) => POSICION.nfl[g.position]).map((g) => ({ grupo: g.position, items: g.items ?? [] }))
    : [{ grupo: null, items: plantillaJ?.athletes ?? [] }];
  const atletas = grupos.flatMap((g) => g.items.map((a) => ({ a, grupo: g.grupo })));
  const plantilla = atletas.map(({ a, grupo }) => jugadorDe(a, deporte, grupo));
  const porId = new Map(atletas.map(({ a }) => [String(a.id), a]));

  let lideres = [];
  try {
    lideres = deporte === 'futbol'
      ? lideresFutbol(atletas.map((x) => x.a), liga.nombre)
      : await lideresCore(deporte, liga, plantillaJ?.season?.year, espnId, porId, json);
  } catch (e) {
    console.error(`aviso ${equipo.id}: sin líderes (${e?.message ?? e})`);
  }
  let copas = [];
  if (deporte === 'futbol') {
    try {
      copas = await copasDe(liga, espnId, json, espnSite);
    } catch (e) {
      console.error(`aviso ${equipo.id}: sin copas (${e?.message ?? e})`);
    }
  }
  let partidos = [];
  try {
    partidos = await temporadaDe(liga, espnId, json, espnSite);
  } catch (e) {
    console.error(`aviso ${equipo.id}: sin temporada (${e?.message ?? e})`);
  }
  return {
    id: equipo.id,
    actualizadoEn: ahora,
    temporada: plantillaJ?.season?.displayName ?? null,
    entrenador: [plantillaJ?.coach?.[0]?.firstName, plantillaJ?.coach?.[0]?.lastName].filter(Boolean).join(' ') || null,
    resumen: resumenDe(teamJ?.team, deporte),
    lideres,
    copas,
    partidos,
    plantilla,
  };
}

/** La liga de la que se saca la ficha: la doméstica (en fútbol, nunca la Champions). */
export function ligaPrincipal(equipo, ligas) {
  const propias = ligas.filter((l) => equipo.ligas.includes(l.slug) && l.slug !== 'champions');
  return propias[0] ?? null;
}

export const archivoFicha = (id) => `${id.replace(':', '-')}.json`;
export { idEquipo };
