// NFL: el mejor defensor de cada partido terminado (más sacks y más intercepciones), del resumen del partido en
// ESPN (summary?event=), porque el marcador no trae líderes defensivos. Va a p.lideres y puede cambiar p.destacado.
import { destacadoNfl, idEquipo } from '../../api/_lib/partido.mjs';

const DEFENSA = new Set(['sacks', 'intercepciones']);

function fila(tipo, athlete, valor, equipo, dato) {
  return { nombre: athlete.displayName, foto: athlete.headshot?.href ?? null, dato, valor, equipo: equipo ? idEquipo('nfl', equipo) : null, tipo, td: 0 };
}

function defensaDe(s) {
  const out = [];
  // Sacks: los líderes del resumen (uno por equipo); gana el que más.
  const sacks = (s?.leaders ?? [])
    .flatMap((t) => (t.leaders ?? []).filter((l) => l.name === 'sacks').flatMap((l) => (l.leaders ?? []).map((x) => ({ ...x, equipo: t.team?.id }))))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  if (sacks?.athlete && sacks.value > 0) out.push(fila('sacks', sacks.athlete, sacks.value, sacks.equipo, `${sacks.value} sacks`));
  // Intercepciones: la tabla «interceptions» del boxscore, jugador a jugador.
  const ints = (s?.boxscore?.players ?? [])
    .flatMap((t) =>
      (t.statistics ?? []).filter((c) => c.name === 'interceptions').flatMap((c) => (c.athletes ?? []).map((a) => ({ a: a.athlete, v: Number(a.stats?.[0] ?? 0), equipo: t.team?.id }))),
    )
    .sort((a, b) => b.v - a.v)[0];
  if (ints?.a && ints.v > 0) out.push(fila('intercepciones', ints.a, ints.v, ints.equipo, `${ints.v} INT`));
  return out;
}

/** Añade la defensa a los terminados: la ya leída se conserva; se pide solo para los de los últimos 3 días que no la tienen. */
export async function defensaNfl(liga, calendario, previo, json, enParalelo, espnSite) {
  const antes = new Map((previo?.partidos ?? []).map((p) => [p.id, (p.lideres ?? []).filter((l) => DEFENSA.has(l.tipo))]));
  const pendientes = [];
  for (const p of calendario.partidos) {
    if (p.estado !== 'final') continue;
    const d = antes.get(p.id);
    if (d?.length) p.lideres = [...(p.lideres ?? []), ...d];
    else if (Date.now() - Date.parse(p.inicio) < 3 * 86_400_000) pendientes.push(p);
  }
  await enParalelo(
    pendientes.map((p) => async () => {
      try {
        const s = await json(`${espnSite}/${liga.espn}/summary?event=${p.id.split(':')[1]}`);
        p.lideres = [...(p.lideres ?? []), ...defensaDe(s)];
      } catch {
        /* sin resumen: el partido se queda sin defensa */
      }
    }),
    4,
  );
  for (const p of calendario.partidos) if (p.estado === 'final') p.destacado = destacadoNfl(p.lideres);
  return pendientes.length;
}
