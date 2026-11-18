// El detalle de un partido (cronología, estadísticas de equipo y de cada jugador) desde el resumen de ESPN
// (summary?event=). Lo usa api/partido.mjs. Formato en docs/data-contract.md, «/api/partido».
import { estadoDesdeEspn, detalle as detalleEstado, idEquipo } from './partido.mjs';

const num = (v) => (v === undefined || v === null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : v);

// ---------------------------------------------------------------- cronología
const TIPO_FUTBOL = [
  [/own goal/i, 'gol_propia', 'Gol en propia puerta'],
  [/penalty - scored/i, 'penalti', 'Gol de penalti'],
  [/penalty - (missed|saved)/i, 'penalti_fallado', 'Penalti fallado'],
  [/goal/i, 'gol', 'Gol'],
  [/second yellow|yellow.*red/i, 'roja', 'Segunda amarilla'],
  [/red card/i, 'roja', 'Tarjeta roja'],
  [/yellow card/i, 'amarilla', 'Tarjeta amarilla'],
  [/substitution/i, 'cambio', 'Cambio'],
  [/var/i, 'var', 'VAR'],
];

function eventosFutbol(s, ids) {
  const out = [];
  let l = 0;
  let v = 0;
  for (const e of s.keyEvents ?? []) {
    const t = e.type?.text ?? '';
    const regla = TIPO_FUTBOL.find(([re]) => re.test(t));
    if (!regla) {
      if (/^halftime$/i.test(t)) out.push({ minuto: 'Descanso', tipo: 'descanso', etiqueta: 'Descanso', equipo: null, jugador: null, otro: null, marcador: `${l}-${v}` });
      continue;
    }
    const [, tipo, etiqueta] = regla;
    const equipo = e.team?.id ? ids(e.team.id) : null;
    const p = (e.participants ?? []).map((x) => x.athlete?.displayName).filter(Boolean);
    let marcador = null;
    if (tipo === 'gol' || tipo === 'penalti' || tipo === 'gol_propia') {
      if (equipo === ids.local) l++;
      else if (equipo === ids.visitante) v++;
      marcador = `${l}-${v}`;
    }
    out.push({
      minuto: e.clock?.displayValue || null,
      tipo,
      etiqueta,
      equipo,
      jugador: p[0] ?? null,
      // gol: el que asiste; cambio: el que sale
      otro: tipo === 'gol' || tipo === 'cambio' ? (p[1] ?? null) : null,
      marcador,
    });
  }
  return out;
}

const TIPO_NFL = [
  [/passing touchdown/i, 'td', 'Touchdown de pase'],
  [/rushing touchdown/i, 'td', 'Touchdown de carrera'],
  [/receiving touchdown/i, 'td', 'Touchdown de recepción'],
  [/(interception|fumble|kickoff|punt|blocked).*touchdown|return touchdown|defensive touchdown/i, 'td', 'Touchdown defensivo o de equipos especiales'],
  [/touchdown/i, 'td', 'Touchdown'],
  [/field goal/i, 'fg', 'Field goal'],
  [/safety/i, 'safety', 'Safety'],
  [/two-point|2pt/i, 'dos', 'Conversión de dos puntos'],
];

function eventosNfl(s, ids) {
  return (s.scoringPlays ?? []).map((e) => {
    const t = e.type?.text ?? '';
    const [, tipo, etiqueta] = TIPO_NFL.find(([re]) => re.test(t)) ?? [null, 'otro', t];
    return {
      minuto: `${e.clock?.displayValue ?? ''}, ${e.period?.number ?? '?'}.º cuarto`,
      tipo,
      etiqueta,
      equipo: e.team?.id ? ids(e.team.id) : null,
      jugador: null,
      otro: null,
      // la descripción de la jugada, tal como la da ESPN (en inglés)
      texto: e.text ?? null,
      marcador: e.homeScore !== undefined ? `${e.homeScore}-${e.awayScore}` : null,
    };
  });
}

// ---------------------------------------------------------------- estadísticas de equipo
const EQUIPO = {
  futbol: [
    ['possessionPct', 'Posesión (%)'],
    ['totalShots', 'Tiros'],
    ['shotsOnTarget', 'Tiros a puerta'],
    ['wonCorners', 'Córners'],
    ['saves', 'Paradas'],
    ['accuratePasses', 'Pases buenos'],
    ['foulsCommitted', 'Faltas'],
    ['offsides', 'Fueras de juego'],
    ['yellowCards', 'Amarillas'],
    ['redCards', 'Rojas'],
  ],
  nba: [
    ['fieldGoalsMade-fieldGoalsAttempted', 'Tiros de campo'],
    ['fieldGoalPct', 'Tiros de campo (%)'],
    ['threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'Triples'],
    ['freeThrowsMade-freeThrowsAttempted', 'Tiros libres'],
    ['totalRebounds', 'Rebotes'],
    ['assists', 'Asistencias'],
    ['steals', 'Robos'],
    ['blocks', 'Tapones'],
    ['totalTurnovers', 'Pérdidas'],
    ['pointsInPaint', 'Puntos en la zona'],
    ['fastBreakPoints', 'Puntos al contraataque'],
    ['largestLead', 'Mayor ventaja'],
  ],
  nfl: [
    ['totalYards', 'Yardas totales'],
    ['netPassingYards', 'Yardas de pase'],
    ['rushingYards', 'Yardas de carrera'],
    ['firstDowns', 'Primeros downs'],
    ['thirdDownEff', 'Terceros downs'],
    ['redZoneAttempts', 'Zona roja'],
    ['turnovers', 'Pérdidas de balón'],
    ['sacksYardsLost', 'Sacks recibidos (yardas)'],
    ['totalPenaltiesYards', 'Penalizaciones (yardas)'],
    ['possessionTime', 'Tiempo de posesión'],
  ],
};

function estadisticasEquipo(s, deporte, ids) {
  const equipos = s.boxscore?.teams ?? [];
  const de = (lado) => equipos.find((t) => ids(t.team?.id) === ids[lado]);
  const loc = de('local');
  const vis = de('visitante');
  if (!loc || !vis) return [];
  const valor = (t, k) => t.statistics?.find((x) => x.name === k)?.displayValue ?? null;
  return EQUIPO[deporte]
    .map(([k, etiqueta]) => ({ clave: k, etiqueta, local: valor(loc, k), visitante: valor(vis, k) }))
    .filter((x) => x.local !== null || x.visitante !== null);
}

// ---------------------------------------------------------------- jugadores
function jugadoresFutbol(s, ids) {
  const columnas = [
    { clave: 'goles', etiqueta: 'G', titulo: 'Goles' },
    { clave: 'asistencias', etiqueta: 'A', titulo: 'Asistencias' },
    { clave: 'tiros', etiqueta: 'Tir', titulo: 'Tiros (a puerta)' },
    { clave: 'faltas', etiqueta: 'F', titulo: 'Faltas cometidas' },
    { clave: 'amarillas', etiqueta: 'TA', titulo: 'Tarjetas amarillas' },
    { clave: 'rojas', etiqueta: 'TR', titulo: 'Tarjetas rojas' },
  ];
  const porteros = [
    { clave: 'paradas', etiqueta: 'Par', titulo: 'Paradas' },
    { clave: 'encajados', etiqueta: 'GE', titulo: 'Goles encajados' },
  ];
  const lado = (r) => {
    const st = (x, k) => num(x.stats?.find((y) => y.name === k)?.value ?? x.stats?.find((y) => y.name === k)?.displayValue);
    const jugaron = (r.roster ?? []).filter((x) => x.starter || x.subbedIn);
    const fila = (x) => ({
      nombre: x.athlete?.displayName ?? '?',
      dorsal: x.jersey ?? null,
      posicion: x.position?.abbreviation ?? null,
      titular: !!x.starter,
      entra: !!x.subbedIn,
      sale: !!x.subbedOut,
      foto: null,
      valores: {
        goles: st(x, 'totalGoals'),
        asistencias: st(x, 'goalAssists'),
        tiros: st(x, 'totalShots') !== null ? `${st(x, 'totalShots')} (${st(x, 'shotsOnTarget') ?? 0})` : null,
        faltas: st(x, 'foulsCommitted'),
        amarillas: st(x, 'yellowCards'),
        rojas: st(x, 'redCards'),
        paradas: st(x, 'saves'),
        encajados: st(x, 'goalsConceded'),
      },
    });
    const esPortero = (x) => /^G/.test(x.position?.abbreviation ?? '') || /goalkeeper/i.test(x.position?.name ?? '');
    return [
      { titulo: 'Portero', columnas: porteros, filas: jugaron.filter(esPortero).map(fila) },
      { titulo: 'Titulares', columnas, filas: jugaron.filter((x) => x.starter && !esPortero(x)).map(fila) },
      { titulo: 'Entraron', columnas, filas: jugaron.filter((x) => !x.starter && !esPortero(x)).map(fila) },
    ].filter((g) => g.filas.length);
  };
  const out = { local: [], visitante: [], formacion: { local: null, visitante: null } };
  for (const r of s.rosters ?? []) {
    const k = ids(r.team?.id) === ids.local ? 'local' : 'visitante';
    out[k] = lado(r);
    out.formacion[k] = r.formation ?? null;
  }
  return out;
}

const ETIQUETAS = {
  MIN: 'Min', PTS: 'Pts', FG: 'TC', '3PT': 'T3', FT: 'TL', REB: 'Reb', AST: 'Ast', TO: 'Pér', STL: 'Rob', BLK: 'Tap',
  OREB: 'RO', DREB: 'RD', PF: 'Fal', '+/-': '+/-', C: 'Comp', ATT: 'Int', YDS: 'Yd', AVG: 'Med', TD: 'TD', INT: 'INT',
  SACKS: 'Sacks', QBR: 'QBR', RTG: 'Rtg', CAR: 'Carr', LONG: 'Larga', REC: 'Rec', TGTS: 'Obj', TOT: 'Plac', SOLO: 'Solo',
  TFL: 'TFL', PD: 'PD', 'QB HTS': 'Golpes QB', 'C/ATT': 'Comp/Int', PCT: '%', XP: 'XP', PTS_K: 'Pts',
};
const TITULOS_NFL = { passing: 'Pase', rushing: 'Carrera', receiving: 'Recepción', defensive: 'Defensa', interceptions: 'Intercepciones', fumbles: 'Fumbles', kicking: 'Pateo' };
const COLUMNAS_NBA = ['MIN', 'PTS', 'REB', 'AST', 'FG', '3PT', 'FT', 'STL', 'BLK', 'TO', 'PF', '+/-'];

function jugadoresBox(s, deporte, ids) {
  const out = { local: [], visitante: [], formacion: { local: null, visitante: null } };
  for (const eq of s.boxscore?.players ?? []) {
    const k = ids(eq.team?.id) === ids.local ? 'local' : 'visitante';
    const grupos = [];
    for (const cat of eq.statistics ?? []) {
      if (deporte === 'nfl' && !TITULOS_NFL[cat.name]) continue;
      const labels = cat.labels ?? [];
      const elegidas = deporte === 'nba' ? COLUMNAS_NBA.filter((x) => labels.includes(x)) : labels;
      const columnas = elegidas.map((x) => ({ clave: x, etiqueta: ETIQUETAS[x] ?? x, titulo: x }));
      const filas = (cat.athletes ?? [])
        .filter((a) => !a.didNotPlay && (a.stats ?? []).length)
        .map((a) => ({
          nombre: a.athlete?.displayName ?? '?',
          dorsal: a.athlete?.jersey ?? null,
          posicion: a.athlete?.position?.abbreviation ?? null,
          titular: !!a.starter,
          entra: false,
          sale: false,
          foto: a.athlete?.headshot?.href ?? null,
          valores: Object.fromEntries(elegidas.map((x) => [x, a.stats[labels.indexOf(x)] ?? null])),
        }));
      if (!filas.length) continue;
      if (deporte === 'nba') {
        grupos.push({ titulo: 'Titulares', columnas, filas: filas.filter((f) => f.titular) });
        grupos.push({ titulo: 'Banquillo', columnas, filas: filas.filter((f) => !f.titular) });
      } else grupos.push({ titulo: TITULOS_NFL[cat.name], columnas, filas });
    }
    out[k] = grupos.filter((g) => g.filas.length);
  }
  return out;
}

/** El detalle de un partido, ya en el formato de scoreHound. */
export function detalleDesdeEspn(s, liga, deporte) {
  const comp = s.header?.competitions?.[0];
  const cs = comp?.competitors ?? [];
  const local = cs.find((c) => c.homeAway === 'home');
  const visit = cs.find((c) => c.homeAway === 'away');
  if (!local || !visit) return null;
  const ids = (espnId) => (espnId ? idEquipo(deporte, espnId) : null);
  ids.local = ids(local.team?.id);
  ids.visitante = ids(visit.team?.id);
  const tipo = comp?.status?.type;
  const estado = estadoDesdeEspn(tipo);
  const parciales = (c) => (c.linescores ?? []).map((x) => num(x.displayValue ?? x.value));
  return {
    id: `${deporte}:${s.header?.id ?? comp?.id}`,
    liga,
    deporte,
    estado,
    detalle: detalleEstado(tipo, deporte, estado),
    actualizadoEn: new Date().toISOString(),
    local: { equipo: ids.local, marcador: num(local.score), parciales: parciales(local) },
    visitante: { equipo: ids.visitante, marcador: num(visit.score), parciales: parciales(visit) },
    asistencia: s.gameInfo?.attendance ?? null,
    arbitro: (s.gameInfo?.officials ?? [])[0]?.displayName ?? null,
    eventos: deporte === 'futbol' ? eventosFutbol(s, ids) : deporte === 'nfl' ? eventosNfl(s, ids) : [],
    equipo: estadisticasEquipo(s, deporte, ids),
    jugadores: deporte === 'futbol' ? jugadoresFutbol(s, ids) : jugadoresBox(s, deporte, ids),
  };
}
