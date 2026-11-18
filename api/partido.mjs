// Función de Vercel: GET /api/partido?liga=laliga&id=401882809
// El detalle de un partido (cronología, estadísticas de equipo y de cada jugador) desde el resumen de ESPN.
// Reglas de coste: el navegador nunca llama a ESPN. Esta respuesta se guarda en el CDN de Vercel: un día si el
// partido ha terminado (no cambia), 30 s si se está jugando y 10 min si aún no ha empezado. Así ESPN se
// consulta como mucho una vez por partido y día (o cada 30 s mientras se juega), haya los usuarios que haya.
// Formato en docs/data-contract.md, «/api/partido».
import { detalleDesdeEspn } from './_lib/detalle.mjs';

const LIGAS = {
  laliga: ['futbol', 'soccer/esp.1'],
  premier: ['futbol', 'soccer/eng.1'],
  championship: ['futbol', 'soccer/eng.2'],
  champions: ['futbol', 'soccer/uefa.champions'],
  nfl: ['nfl', 'football/nfl'],
  nba: ['nba', 'basketball/nba'],
};

const respuesta = (cuerpo, estado, cache) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'cdn-cache-control': cache,
      'vercel-cdn-cache-control': cache,
    },
  });

export async function GET(request) {
  const u = new URL(request.url);
  const liga = u.searchParams.get('liga') ?? '';
  const id = u.searchParams.get('id') ?? '';
  const conf = LIGAS[liga];
  if (!conf || !/^\d{3,15}$/.test(id)) return respuesta({ error: 'Partido no válido' }, 400, 'public, s-maxage=3600');
  const [deporte, ruta] = conf;
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ruta}/summary?event=${id}`, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/json' },
    });
    if (!r.ok) return respuesta({ error: `ESPN ${r.status}` }, 502, 'public, s-maxage=60');
    const d = detalleDesdeEspn(await r.json(), liga, deporte);
    if (!d) return respuesta({ error: 'Sin datos del partido' }, 404, 'public, s-maxage=600');
    const cache =
      d.estado === 'final' ? 'public, s-maxage=86400, stale-while-revalidate=3600'
      : d.estado === 'en_juego' ? 'public, s-maxage=30, stale-while-revalidate=30'
      : 'public, s-maxage=600, stale-while-revalidate=600';
    return respuesta(d, 200, cache);
  } catch {
    return respuesta({ error: 'ESPN no responde' }, 504, 'public, s-maxage=30');
  }
}
