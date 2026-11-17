// Función de Vercel: GET /api/directo
// Partidos de hoy de las seis competiciones desde la API pública de ESPN (no oficial, sin clave).
// Reglas de coste: el navegador nunca llama a ESPN; esta respuesta se guarda 30 s en el CDN de
// Vercel, así que ESPN se consulta como mucho una vez cada 30 s por región, haya los usuarios que haya.
// Mismo formato de partido que public/data (api/_lib/partido.mjs). Ver docs/data-contract.md.
import { idEquipo, partidoDesdeEspn } from './_lib/partido.mjs';

const LIGAS = [
  ['laliga', 'futbol', 'soccer/esp.1'],
  ['premier', 'futbol', 'soccer/eng.1'],
  ['championship', 'futbol', 'soccer/eng.2'],
  ['champions', 'futbol', 'soccer/uefa.champions'],
  ['nfl', 'nfl', 'football/nfl'],
  ['nba', 'nba', 'basketball/nba'],
];

async function liga([slug, deporte, ruta], equipos) {
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ruta}/scoreboard`, {
    signal: AbortSignal.timeout(5000),
    headers: { accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`ESPN ${r.status}`);
  const j = await r.json();
  const partidos = [];
  for (const ev of j.events ?? []) {
    const p = partidoDesdeEspn(ev, slug, deporte);
    if (!p) continue;
    partidos.push(p);
    // Nombre corto de cada equipo, para pintar el directo sin esperar a equipos.json.
    for (const c of ev.competitions?.[0]?.competitors ?? []) {
      const t = c.team;
      if (t?.id) equipos[idEquipo(deporte, t.id)] = { corto: t.shortDisplayName ?? t.displayName, abrev: t.abbreviation ?? null };
    }
  }
  return partidos;
}

export async function GET() {
  const equipos = {};
  const pares = await Promise.all(
    LIGAS.map(async (l) => {
      try {
        return [l[0], await liga(l, equipos)];
      } catch {
        return [l[0], null]; // esa liga no respondió; el resto sigue
      }
    }),
  );
  const cuerpo = { actualizadoEn: new Date().toISOString(), ligas: Object.fromEntries(pares), equipos };
  return new Response(JSON.stringify(cuerpo), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // Navegador: sin caché. CDN de Vercel: 30 s, y 30 s más sirviendo lo anterior mientras refresca.
      'cache-control': 'public, max-age=0, must-revalidate',
      'cdn-cache-control': 'public, s-maxage=30, stale-while-revalidate=30',
      'vercel-cdn-cache-control': 'public, s-maxage=30, stale-while-revalidate=30',
    },
  });
}
