// Fantasy football (página Fantasy): lo que no depende del usuario, en public/data/fantasy/.
//   noticias.json    noticias de fantasy de ESPN (las del feed de la NFL con categoría «fantasy»; en inglés)
//   tendencias.json  los más fichados y soltados en Sleeper en las últimas 24 h
//   jugadores.json   id de Sleeper -> nombre, posición, equipo y lesión (la lista completa pesa 14 MB:
//                    aquí solo los activos de posiciones de fantasy, y se baja como mucho una vez al día,
//                    como pide Sleeper)
// Lo de cada usuario (ligas, roster, matchup) lo pide el navegador a la API pública de Sleeper.
// Ver docs/data-contract.md, «fantasy/».
import { stat } from 'node:fs/promises';

const SLEEPER = 'https://api.sleeper.app/v1';
const POSICIONES = new Set(['QB', 'RB', 'WR', 'TE', 'K', 'DEF']);

export async function noticiasFantasy(json, espnSite, ahora) {
  const j = await json(`${espnSite}/football/nfl/news?limit=50`);
  const noticias = (j?.articles ?? [])
    .filter((a) => (a.categories ?? []).some((c) => /fantasy/i.test(c.description ?? '')))
    .filter((a) => a.links?.web?.href)
    .slice(0, 20)
    .map((a) => ({
      titulo: a.headline,
      entradilla: a.description ?? '',
      enlace: a.links.web.href,
      imagen: a.images?.[0]?.url ?? null,
      fecha: a.published,
      premium: !!a.premium,
    }));
  return { actualizadoEn: ahora, idioma: 'en', fuente: 'ESPN', noticias };
}

export async function tendenciasFantasy(json, ahora) {
  const [altas, bajas, estado] = await Promise.all([
    json(`${SLEEPER}/players/nfl/trending/add?lookback_hours=24&limit=15`),
    json(`${SLEEPER}/players/nfl/trending/drop?lookback_hours=24&limit=15`),
    json(`${SLEEPER}/state/nfl`),
  ]);
  const lista = (x) => (x ?? []).map((t) => ({ id: String(t.player_id), veces: t.count }));
  return { actualizadoEn: ahora, temporada: estado?.season ?? null, semana: estado?.display_week ?? estado?.week ?? null, altas: lista(altas), bajas: lista(bajas) };
}

/** Solo si el archivo tiene más de 20 h (o no existe): Sleeper pide no bajar la lista más de una vez al día. */
export async function jugadoresFantasy(ruta, ahora, json, espnSite) {
  try {
    const s = await stat(ruta);
    if (Date.now() - s.mtimeMs < 20 * 3_600_000) return null;
  } catch {
    /* no existe todavía */
  }
  const r = await fetch(`${SLEEPER}/players/nfl`, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Sleeper ${r.status}`);
  const todos = await r.json();
  const jugadores = {};
  for (const [id, p] of Object.entries(todos)) {
    if (!p?.active || !POSICIONES.has(p.position)) continue;
    jugadores[id] = {
      n: p.position === 'DEF' ? `${p.first_name} ${p.last_name}` : (p.full_name ?? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim()),
      p: p.position,
      e: p.team ?? null,
      l: p.injury_status ?? null,
      // El id de ESPN, para su retrato (a.espncdn.com/i/headshots/nfl/players/full/<x>.png). Las defensas no tienen.
      x: p.espn_id ? String(p.espn_id) : null,
    };
  }
  await idsDeEspn(jugadores, json, espnSite);
  return { actualizadoEn: ahora, jugadores };
}

/** Sleeper ya no trae el id de ESPN de casi nadie llegado después de 2020: se busca por nombre en la plantilla de su equipo en ESPN. */
async function idsDeEspn(jugadores, json, espnSite) {
  const sinId = Object.values(jugadores).filter((j) => !j.x && j.e && j.p !== 'DEF');
  const equipos = [...new Set(sinId.map((j) => j.e))];
  const porEquipo = new Map();
  for (const e of equipos) {
    const r = await json(`${espnSite}/football/nfl/teams/${e === 'WAS' ? 'wsh' : e.toLowerCase()}/roster`).catch(() => null);
    porEquipo.set(e, new Map((r?.athletes ?? []).flatMap((g) => g.items ?? []).map((a) => [nombreLlano(a.fullName), String(a.id)])));
  }
  for (const j of sinId) j.x = porEquipo.get(j.e)?.get(nombreLlano(j.n)) ?? null;
}

/** «Kyle Pitts Sr.» y «Kyle Pitts», «Ja'Marr» y «JaMarr», «D.J.» y «DJ» cuentan como el mismo nombre. */
const SUFIJOS = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);
export const nombreLlano = (n = '') =>
  n.normalize('NFD').replace(/[^A-Za-z ]+/g, '').toLowerCase().split(' ').filter((w) => w && !SUFIJOS.has(w)).join(' ');
