// Partidos en bloques con sentido para cada deporte: la jornada en fútbol, la semana en la NFL y la
// noche en la NBA. Solo con lo que traen los datos: ESPN no da el número de jornada del fútbol, así que
// la jornada se nombra por sus fechas («Jornada del 7 al 10 nov»), sin inventar un número.
import { Deporte, Partido } from './tipos';

export interface BloquePartidos {
  clave: string;
  titulo: string;
  partidos: Partido[];
}

const HORA = 3_600_000;
const fDia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short' });
const fDiaLargo = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'short' });
const fecha = (t: number) => fDia.format(new Date(t)).replace(/\./g, '');
const mismoMes = (a: number, b: number) => new Date(a).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', month: 'numeric' }) === new Date(b).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', month: 'numeric' });

/** «del 7 al 10 nov», «del 30 nov al 2 dic» o «el 8 nov». */
function rango(a: number, b: number): string {
  const da = fecha(a);
  const db = fecha(b);
  if (da === db) return `del ${da}`;
  return mismoMes(a, b) ? `del ${da.split(' ')[0]} al ${db}` : `del ${da} al ${db}`;
}

/**
 * @param porJornada en fútbol, cuántos partidos tiene una jornada completa (equipos / 2): una racha de
 *   partidos seguidos que pase de ahí son dos jornadas pegadas y se parte por el hueco más largo.
 * @param recientePrimero para resultados: el último bloque arriba.
 */
export function agrupar(partidos: Partido[], deporte: Deporte, porJornada = 0, recientePrimero = false): BloquePartidos[] {
  const lista = [...partidos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  let bloques: BloquePartidos[];
  if (deporte === 'nfl' || deporte === 'lol') bloques = porSemana(lista);
  else if (deporte === 'nba') bloques = porNoche(lista);
  else bloques = porJornadas(lista, porJornada);
  if (recientePrimero) {
    bloques.reverse();
    for (const b of bloques) b.partidos.reverse();
  }
  return bloques;
}

function porSemana(lista: Partido[]): BloquePartidos[] {
  const m = new Map<string, Partido[]>();
  for (const p of lista) {
    const k = p.jornada !== null ? `s${p.jornada}` : 'otros';
    m.set(k, [...(m.get(k) ?? []), p]);
  }
  return [...m].map(([k, ps]) => ({ clave: k, titulo: k === 'otros' ? 'Otros partidos' : `Semana ${k.slice(1)}`, partidos: ps }));
}

/** La NBA se juega de noche en Madrid: un partido a la 1:30 es de la noche anterior. */
function porNoche(lista: Partido[]): BloquePartidos[] {
  const m = new Map<string, { t: number; ps: Partido[] }>();
  for (const p of lista) {
    const t = Date.parse(p.inicio) - 8 * HORA;
    const k = fecha(t);
    const b = m.get(k) ?? { t, ps: [] };
    b.ps.push(p);
    m.set(k, b);
  }
  return [...m].map(([k, b]) => ({ clave: k, titulo: `Noche del ${fDiaLargo.format(new Date(b.t)).replace(/\./g, '')}`, partidos: b.ps }));
}

/** Rachas de partidos separadas por más de 30 h sin juego; una racha demasiado larga se parte. */
function porJornadas(lista: Partido[], porJornada: number): BloquePartidos[] {
  const rachas: Partido[][] = [];
  for (const p of lista) {
    const ult = rachas.at(-1)?.at(-1);
    if (ult && Date.parse(p.inicio) - Date.parse(ult.inicio) <= 30 * HORA) rachas.at(-1)!.push(p);
    else rachas.push([p]);
  }
  const partidas = porJornada > 0 ? rachas.flatMap((r) => partir(r, porJornada)) : rachas;
  return partidas.map((ps) => {
    const a = Date.parse(ps[0].inicio);
    const b = Date.parse(ps.at(-1)!.inicio);
    return { clave: ps[0].id, titulo: `Jornada ${rango(a, b)}`, partidos: ps };
  });
}

function partir(r: Partido[], max: number): Partido[][] {
  if (r.length <= max) return [r];
  let corte = 1;
  let hueco = -1;
  for (let i = 1; i < r.length; i++) {
    const h = Date.parse(r[i].inicio) - Date.parse(r[i - 1].inicio);
    if (h > hueco) {
      hueco = h;
      corte = i;
    }
  }
  return [...partir(r.slice(0, corte), max), ...partir(r.slice(corte), max)];
}

/**
 * Horas que se restan para decidir de qué día es un partido: la NBA y la NFL se juegan de noche en
 * Madrid, y un partido a las 2:15 es de la noche anterior.
 */
export const DESPLAZAMIENTO: Record<Deporte, number> = { futbol: 0, nba: 8, nfl: 8, lol: 0 };

/** El día de un partido (AAAA-MM-DD en hora de Madrid), con la noche de la NBA y la NFL. */
export function claveDia(p: Partido, deporte: Deporte): string {
  return new Date(Date.parse(p.inicio) - DESPLAZAMIENTO[deporte] * HORA).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
}

const fTitulo = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
/** «Sábado 21 de noviembre» o, en NBA y NFL, «Noche del sábado 21 de noviembre». */
export function tituloDia(clave: string, deporte: Deporte): string {
  const t = fTitulo.format(new Date(`${clave}T12:00:00Z`)).replace(',', '');
  return DESPLAZAMIENTO[deporte] ? `Noche del ${t}` : t.charAt(0).toUpperCase() + t.slice(1);
}
