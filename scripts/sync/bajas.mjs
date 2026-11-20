// Bajas y lesionados de la NBA y la NFL (ESPN /injuries; el fútbol no trae nada). Solo nombre, equipo, estado,
// parte del cuerpo y fecha prevista de vuelta: nunca el comentario de ESPN. Ver docs/data-contract.md, «bajas.json».
import { idEquipo } from '../../api/_lib/partido.mjs';

const ESTADO = { Out: 'Baja', 'Injured Reserve': 'Lesionado', Doubtful: 'Duda', Questionable: 'Duda leve', 'Day-To-Day': 'Día a día', Suspension: 'Sancionado' };
const PARTE = {
  ankle: 'tobillo', knee: 'rodilla', hamstring: 'isquiotibial', calf: 'gemelo', foot: 'pie', toe: 'dedo del pie', hip: 'cadera',
  groin: 'ingle', back: 'espalda', shoulder: 'hombro', wrist: 'muñeca', hand: 'mano', finger: 'dedo', thumb: 'pulgar', elbow: 'codo',
  concussion: 'conmoción', head: 'cabeza', neck: 'cuello', quadriceps: 'cuádriceps', thigh: 'muslo', achilles: 'Aquiles', illness: 'enfermedad',
  rest: 'descanso', chest: 'pecho', ribs: 'costillas', abdomen: 'abdomen', oblique: 'oblicuo', pectoral: 'pectoral', leg: 'pierna', eye: 'ojo',
  'not injury related': 'no física', "coach's decision": 'decisión técnica', undisclosed: 'sin detallar', mcl: 'rodilla', acl: 'rodilla', knee: 'rodilla', 'lower leg': 'pierna', 'lower body': 'tren inferior', 'upper body': 'tren superior', jaw: 'mandíbula', nose: 'nariz', face: 'cara', glute: 'glúteo', arm: 'brazo', lumbar: 'lumbar', torso: 'torso', spine: 'columna', calf: 'gemelo', 'plantar fascia': 'fascia plantar', suspension: 'sanción', 'g league - two-way': 'G League', 'g league': 'G League', personal: 'motivos personales', shin: 'espinilla', heel: 'talón', forearm: 'antebrazo', biceps: 'bíceps',
};
const MAX = 80;
/** «Knee - MCL» → «rodilla»: lo que se conoce se traduce; lo que no, se deja (en minúsculas). */
const traduce = (t) => {
  if (!t) return null;
  const k = t.toLowerCase();
  return PARTE[k] ?? PARTE[k.split(' - ')[0]] ?? k;
};

export async function bajasDeLiga(liga, json, ahora, espnSite) {
  if (liga.deporte !== 'nba' && liga.deporte !== 'nfl') return null;
  const j = await json(`${espnSite}/${liga.espn}/injuries`);
  const bajas = [];
  for (const t of j?.injuries ?? []) {
    for (const i of t.injuries ?? []) {
      const estado = ESTADO[i.status];
      if (!estado || !i.athlete?.displayName) continue;
      const tipo = String(i.details?.type ?? i.details?.location ?? '').trim();
      bajas.push({
        nombre: i.athlete.displayName,
        foto: i.athlete.headshot?.href ?? null,
        posicion: i.athlete.position?.abbreviation ?? null,
        equipo: t.id ? idEquipo(liga.deporte, t.id) : null,
        estado,
        lesion: traduce(tipo),
        vuelta: i.details?.returnDate ?? null,
        fecha: i.date ?? null,
      });
    }
  }
  // Las últimas novedades primero; la web elige cuáles enseñar (las de los jugadores conocidos, antes).
  bajas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return { liga: liga.slug, actualizadoEn: ahora, bajas: bajas.slice(0, MAX) };
}
