// Modo demostración del directo de fantasy: /fantasy?demo=fantasy (y ?demo=off para salir).
// Intercepta, solo en esta pestaña, las peticiones a Sleeper, al calendario de la NFL y al directo, y devuelve
// una jornada inventada con jugadores reales que avanza cada 6 segundos: puntos, jugadas, touchdowns,
// intercepciones y el reloj de los partidos. La interfaz lo dice en una franja arriba (CLAUDE.md: cero datos
// inventados fuera de este modo). No toca el usuario de Sleeper guardado.

const ALMACEN = 'sh-demo';
export const PASO_MS = 6_000;
const PASOS = 48; // 4 cuartos de 12 pasos: unos 5 minutos de partido

/** ¿Está activo el modo demostración en esta pestaña? (lo activa ?demo=fantasy y lo apaga ?demo=off) */
export function demoActiva(): boolean {
  try {
    const q = new URLSearchParams(location.search).get('demo');
    if (q === 'fantasy') sessionStorage.setItem(ALMACEN, String(Date.now()));
    if (q === 'off') sessionStorage.removeItem(ALMACEN);
    return !!sessionStorage.getItem(ALMACEN);
  } catch {
    return false;
  }
}

/** Cuándo empezó la demostración (el paso 0). */
function inicio(): number {
  return Number(sessionStorage.getItem(ALMACEN)) || Date.now();
}
const pasoActual = () => Math.min(PASOS, Math.floor((Date.now() - inicio()) / PASO_MS));

/** Un número «aleatorio» fijo para cada jugador y paso (la demo es igual cada vez). */
function azar(id: string, paso: number, sal: number): number {
  let h = 2166136261 ^ sal;
  for (const c of `${id}:${paso}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

type Stats = Record<string, number>;
const PUNTUACION: Stats = { pass_yd: 0.04, pass_td: 4, pass_int: -2, rush_yd: 0.1, rush_td: 6, rec: 1, rec_yd: 0.1, rec_td: 6, fum_lost: -2, fgm: 3, xpm: 1, sack: 1, int: 2, def_td: 6, fum_rec: 2 };

/** Lo que lleva un jugador tras `paso` pasos de partido. */
function statsDe(id: string, pos: string, paso: number): Stats {
  const s: Stats = {};
  const suma = (k: string, v: number) => (s[k] = (s[k] ?? 0) + v);
  for (let p = 1; p <= paso; p++) {
    const r = (sal: number) => azar(id, p, sal);
    if (pos === 'QB') {
      suma('pass_yd', Math.round(4 + r(1) * 18));
      if (r(2) > 0.9) suma('pass_td', 1);
      if (r(3) > 0.96) suma('pass_int', 1);
      if (r(4) > 0.8) suma('rush_yd', Math.round(r(5) * 9));
    } else if (pos === 'RB') {
      if (r(1) > 0.35) {
        suma('rush_att', 1);
        suma('rush_yd', Math.round(r(2) * 11));
      }
      if (r(3) > 0.93) suma('rush_td', 1);
      if (r(4) > 0.82) {
        suma('rec', 1);
        suma('rec_yd', Math.round(3 + r(5) * 12));
      }
      if (r(6) > 0.985) suma('fum_lost', 1);
    } else if (pos === 'WR' || pos === 'TE') {
      if (r(1) > (pos === 'WR' ? 0.62 : 0.72)) {
        suma('rec', 1);
        suma('rec_yd', Math.round(5 + r(2) * 22));
      }
      if (r(3) > 0.94) suma('rec_td', 1);
    } else if (pos === 'K') {
      if (r(1) > 0.85) suma('fgm', 1);
      if (r(2) > 0.8) suma('xpm', 1);
    } else if (pos === 'DEF') {
      if (r(1) > 0.85) suma('sack', 1);
      if (r(2) > 0.95) suma('int', 1);
      if (r(3) > 0.985) suma('def_td', 1);
    }
  }
  return s;
}
const puntos = (s: Stats, p: Stats = PUNTUACION) => Math.round(Object.entries(p).reduce((x, [k, v]) => x + (s[k] ?? 0) * v, 0) * 100) / 100;
const PROYECCION: Record<string, Stats> = {
  QB: { pass_yd: 255, pass_td: 1.8, pass_int: 0.7, rush_yd: 16 },
  RB: { rush_yd: 62, rush_td: 0.45, rec: 2.6, rec_yd: 20 },
  WR: { rec: 5, rec_yd: 64, rec_td: 0.4 },
  TE: { rec: 4, rec_yd: 42, rec_td: 0.3 },
  K: { fgm: 1.7, xpm: 2.3 },
  DEF: { sack: 2.4, int: 0.8, fum_rec: 0.6 },
};

/** El reloj del partido en el paso dado («9:36, 3.er cuarto», «Descanso», «Final»). */
function detalle(paso: number): { estado: 'en_juego' | 'final'; detalle: string } {
  if (paso >= PASOS) return { estado: 'final', detalle: 'Final' };
  if (paso === 24) return { estado: 'en_juego', detalle: 'Descanso' };
  const cuarto = Math.floor(paso / 12) + 1;
  const quedan = 15 * (1 - (paso % 12) / 12);
  const m = Math.floor(quedan);
  const sgs = Math.round((quedan - m) * 60);
  const ord = ['1.er', '2.º', '3.er', '4.º'][cuarto - 1];
  return { estado: 'en_juego', detalle: `${m}:${String(sgs).padStart(2, '0')}, ${ord} cuarto` };
}

const PARTIDOS: [string, string][] = [['BUF', 'KC'], ['PHI', 'DAL'], ['GB', 'DET']];
const SEMANA = 11;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

/**
 * Cambia window.fetch por uno que contesta la demo. Se llama antes de arrancar Angular.
 */
export function instalarDemo(): void {
  const original = window.fetch.bind(window);
  // Los jugadores reales que juegan en los partidos de la demo, por equipo y posición.
  const jugadores: Promise<Record<string, { n: string; p: string; e: string | null }>> = original('data/fantasy/jugadores.json')
    .then((r) => r.json())
    .then((j) => j.jugadores ?? {});
  const equipos: Promise<{ id: string; abrev: string; deporte: string }[]> = original('data/equipos.json')
    .then((r) => r.json())
    .then((j) => j.equipos ?? []);

  const plantillas = jugadores.then((js) => {
    const de = (pos: string, eq: string, n = 0) => Object.entries(js).filter(([, p]) => p.p === pos && p.e === eq).map(([id]) => id)[n];
    const equipo = (qb: string, rb: [string, string], wr: [string, string, string], te: string, k: string, def: string) =>
      [de('QB', qb), de('RB', rb[0]), de('RB', rb[1]), de('WR', wr[0]), de('WR', wr[1]), de('WR', wr[2]), de('TE', te), de('K', k), de('DEF', def)].filter(Boolean) as string[];
    return [
      equipo('KC', ['BUF', 'DET'], ['PHI', 'DET', 'KC'], 'KC', 'GB', 'PHI'),
      equipo('DAL', ['PHI', 'GB'], ['BUF', 'GB', 'DAL'], 'DAL', 'DET', 'BUF'),
      equipo('DET', ['KC', 'DAL'], ['PHI', 'BUF', 'GB'], 'DET', 'BUF', 'DET'),
      equipo('GB', ['DET', 'BUF'], ['KC', 'DAL', 'PHI'], 'PHI', 'KC', 'GB'),
    ];
  });
  const posDe = async (id: string) => (await jugadores)[id]?.p ?? 'WR';

  const manejar = async (url: string): Promise<Response | null> => {
    const paso = pasoActual();
    // ---- Sleeper (api.sleeper.app)
    if (url.includes('api.sleeper.app/v1/')) {
      if (url.includes('/state/nfl')) return json({ season: '2026', week: SEMANA, display_week: SEMANA, season_type: 'regular' });
      if (/\/user\/[^/]+$/.test(url)) return json({ user_id: 'demo1', username: 'demo', display_name: 'Tú (demo)', avatar: null });
      if (url.includes('/leagues/nfl/'))
        return json([
          { league_id: 'DEMO', name: 'Liga de demostración', avatar: null, total_rosters: 4, status: 'in_season', season: '2026', scoring_settings: PUNTUACION },
          { league_id: 'DEMO2', name: 'Liga del curro (demo)', avatar: null, total_rosters: 4, status: 'in_season', season: '2026', scoring_settings: { ...PUNTUACION, rec: 0.5 } },
        ]);
      // En la segunda liga mi equipo comparte jugadores con el de la primera (Mahomes, DeVonta Smith…), pero
      // puntúa medio punto por recepción: el mismo jugador suma distinto en cada una.
      const segunda = url.includes('/league/DEMO2/');
      const base = await plantillas;
      const eqs = segunda ? [[...base[0].slice(0, 1), ...base[2].slice(1, 3), ...base[0].slice(3, 5), ...base[3].slice(5)], base[1], base[2], base[3]] : base;
      const puntua = segunda ? { ...PUNTUACION, rec: 0.5 } : PUNTUACION;
      const rosters = eqs.map((p, i) => ({ roster_id: i + 1, owner_id: `demo${i + 1}`, players: p, starters: p, reserve: [], settings: { wins: [7, 6, 5, 3][i], losses: [3, 4, 5, 7][i], fpts: [1180, 1120, 1065, 990][i], fpts_decimal: 40 } }));
      if (url.includes('/rosters')) return json(rosters);
      if (url.includes('/users')) return json(['Los Sabuesos', 'Rayo Azul', 'Los Toros', 'Halcones'].map((t, i) => ({ user_id: `demo${i + 1}`, display_name: i === 0 ? 'Tú (demo)' : t, avatar: null, metadata: { team_name: t } })));
      const m = url.match(/\/matchups\/(\d+)/);
      if (m) {
        const p = Number(m[1]) === SEMANA ? paso : PASOS;
        const out = await Promise.all(
          rosters.map(async (r) => {
            const pp: Record<string, number> = {};
            for (const id of r.starters) pp[id] = puntos(statsDe(id, await posDe(id), Number(m[1]) === SEMANA ? p : PASOS - (Number(m[1]) % 7)), puntua);
            return { roster_id: r.roster_id, matchup_id: r.roster_id <= 2 ? 1 : 2, points: Math.round(Object.values(pp).reduce((a, b) => a + b, 0) * 100) / 100, starters: r.starters, starters_points: r.starters.map((id) => pp[id]), players_points: pp };
          }),
        );
        return json(out);
      }
      return json(null);
    }
    // ---- Sleeper (api.sleeper.com): calendario, proyecciones y estadísticas por jugador
    if (url.includes('api.sleeper.com/')) {
      if (url.includes('/schedule/')) return json(PARTIDOS.map(([home, away]) => ({ week: SEMANA, home, away, status: paso >= PASOS ? 'complete' : 'in_game' })));
      const mp = url.match(/\/projections\/nfl\/player\/(\w+)/);
      if (mp) return json({ [SEMANA]: { stats: PROYECCION[await posDe(mp[1])] ?? {} } });
      const ms = url.match(/\/stats\/nfl\/player\/(\w+)/);
      if (ms) return json({ [SEMANA]: { stats: statsDe(ms[1], await posDe(ms[1]), paso) } });
      return null; // el resto (el ranking semanal, las tendencias) sigue siendo real
    }
    // ---- el calendario de la NFL y el directo: los partidos de la demo, en juego
    if (url.includes('data/ligas/nfl/calendario.json') || url.includes('/api/directo')) {
      const eqs = await equipos;
      const id = (ab: string) => eqs.find((e) => e.deporte === 'nfl' && e.abrev === ab)?.id ?? `nfl:${ab}`;
      const { estado, detalle: det } = detalle(paso);
      const demo = PARTIDOS.map(([home, away], i) => ({
        id: `nfl:demo${i}`,
        liga: 'nfl',
        inicio: new Date(inicio() - 60_000).toISOString(),
        estado,
        detalle: det,
        local: { equipo: id(home), marcador: 3 * Math.floor(paso / (4 + i)) },
        visitante: { equipo: id(away), marcador: 7 * Math.floor(paso / (9 + i)) },
        jornada: SEMANA,
        sede: null,
      }));
      if (url.includes('/api/directo')) return json({ actualizadoEn: new Date().toISOString(), ligas: { nfl: demo }, equipos: {} });
      const real = await (await original(url)).json();
      real.partidos = [...(real.partidos ?? []).filter((p: { jornada: number | null }) => p.jornada !== SEMANA), ...demo];
      return json(real);
    }
    return null;
  };

  window.fetch = async (entrada: RequestInfo | URL, opciones?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    return (await manejar(url)) ?? original(entrada, opciones);
  };
}
