// Líderes de la temporada de cada competición (ESPN): goleadores y asistentes en fútbol;
// puntos, rebotes y asistencias por partido en la NBA; yardas y sacks en la NFL.
// Ver docs/data-contract.md, «lideres.json».
import { idEquipo } from '../../api/_lib/partido.mjs';

const ESPN_V3 = 'https://site.web.api.espn.com/apis/site/v3/sports';

/** Qué categorías se guardan, con su nombre en español y la unidad que acompaña a la cifra. */
export const CATEGORIAS = {
  futbol: [
    { espn: 'goalsLeaders', clave: 'goles', titulo: 'Goleadores', unidad: 'goles' },
    { espn: 'assistsLeaders', clave: 'asistencias', titulo: 'Asistencias', unidad: 'asistencias' },
  ],
  nba: [
    { espn: 'pointsPerGame', clave: 'puntos', titulo: 'Puntos por partido', unidad: 'puntos' },
    { espn: 'reboundsPerGame', clave: 'rebotes', titulo: 'Rebotes por partido', unidad: 'rebotes' },
    { espn: 'assistsPerGame', clave: 'asistencias', titulo: 'Asistencias por partido', unidad: 'asistencias' },
    { espn: 'blocksPerGame', clave: 'tapones', titulo: 'Tapones por partido', unidad: 'tapones' },
  ],
  nfl: [
    { espn: 'passingYards', clave: 'pase', titulo: 'Yardas de pase', unidad: 'yardas' },
    { espn: 'rushingYards', clave: 'carrera', titulo: 'Yardas de carrera', unidad: 'yardas' },
    { espn: 'receivingYards', clave: 'recepcion', titulo: 'Yardas de recepción', unidad: 'yardas' },
    { espn: 'sacks', clave: 'sacks', titulo: 'Sacks', unidad: 'sacks' },
  ],
};

const redondea = (v) => (Number.isInteger(v) ? v : Math.round(v * 10) / 10);

/** Fútbol: «M: 11, G: 15: A: 3» trae los partidos jugados. */
const partidosFutbol = (l) => Number(String(l.shortDisplayValue ?? '').match(/M:\s*(\d+)/)?.[1]) || null;

/**
 * @param liga   entrada de config.mjs (slug, deporte, espn)
 * @param json   el fetch con reintentos del sync
 */
export async function lideresDeLiga(liga, json, ahora, espnSite) {
  const deporte = liga.deporte;
  const cats = CATEGORIAS[deporte];
  let fuente;
  if (deporte === 'futbol') {
    const j = await json(`${espnSite}/${liga.espn}/statistics`);
    fuente = (j?.stats ?? []).map((c) => ({ nombre: c.name, leaders: c.leaders ?? [] }));
  } else {
    const j = await json(`${ESPN_V3}/${liga.espn}/leaders`);
    fuente = (j?.leaders?.categories ?? []).map((c) => ({ nombre: c.name, leaders: c.leaders ?? [] }));
  }
  const categorias = cats
    .map((c) => {
      const f = fuente.find((x) => x.nombre === c.espn);
      const jugadores = (f?.leaders ?? []).slice(0, 10).map((l) => {
        const a = l.athlete ?? {};
        const equipo = l.team?.id ?? a.team?.id ?? null;
        return {
          nombre: a.displayName ?? '?',
          equipo: equipo ? idEquipo(deporte, equipo) : null,
          foto: a.headshot?.href ?? null,
          valor: redondea(Number(l.value) || 0),
          partidos: deporte === 'futbol' ? partidosFutbol(l) : null,
        };
      });
      return { clave: c.clave, titulo: c.titulo, unidad: c.unidad, jugadores };
    })
    .filter((c) => c.jugadores.length);
  return { liga: liga.slug, actualizadoEn: ahora, categorias };
}
