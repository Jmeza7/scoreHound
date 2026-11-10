// Función de Vercel: GET /api/directo
// Marcadores en directo de las seis competiciones, desde la API pública de ESPN (no oficial, sin clave).
// El navegador nunca llama a ESPN: llama a esta función, que Vercel guarda en caché 30 s.

const LIGAS = {
  laliga: 'soccer/esp.1',
  premier: 'soccer/eng.1',
  championship: 'soccer/eng.2',
  champions: 'soccer/uefa.champions',
  nfl: 'football/nfl',
  nba: 'basketball/nba',
};

// Nombres como los usa la edición diaria (data/*.json).
const NOMBRES = {
  Barcelona: 'FC Barcelona',
  'Atlético Madrid': 'Atlético de Madrid',
  'Athletic Bilbao': 'Athletic Club',
  'Celta Vigo': 'Celta',
  'Deportivo Alavés': 'Alavés',
  Alaves: 'Alavés',
  'Real Racing Club': 'Racing',
  'Racing Santander': 'Racing',
  'Deportivo La Coruña': 'Deportivo',
  'Real Oviedo': 'Oviedo',
  'Manchester City': 'Man City',
  'Manchester United': 'Man United',
  'Tottenham Hotspur': 'Tottenham',
  'Wolverhampton Wanderers': 'Wolves',
  'Newcastle United': 'Newcastle',
  'Brighton & Hove Albion': 'Brighton',
  'West Ham United': 'West Ham',
  'Bayern Munich': 'Bayern',
  'Paris Saint-Germain': 'PSG',
  'Inter Milan': 'Inter',
  Internazionale: 'Inter',
  'Borussia Dortmund': 'Dortmund',
  Fenerbahce: 'Fenerbahçe',
  'AEK Athens': 'AEK Atenas',
  'Bayer Leverkusen': 'Leverkusen',
};

function nombre(team, futbol) {
  if (!team) return '';
  if (!futbol) return team.shortDisplayName || team.displayName || '';
  const n = team.displayName || team.shortDisplayName || '';
  return NOMBRES[n] ?? n;
}

// "11:14 - 1st" -> "11:14, 1.er cuarto"; "HT" -> "Descanso"; "67'" se queda igual.
function reloj(detalle, futbol) {
  if (!detalle) return '';
  const t = String(detalle).trim();
  if (/^(HT|Halftime)$/i.test(t)) return 'Descanso';
  if (/^(FT|Final|Full Time)$/i.test(t)) return 'Final';
  if (/^(AET|Final\/OT|F\/OT)$/i.test(t)) return 'Final, prórroga';
  if (futbol) return t.replace(/\s+/g, ' ');
  const ord = { '1st': '1.er', '2nd': '2.º', '3rd': '3.er', '4th': '4.º' };
  const periodo = (p) => (ord[p] ? `${ord[p]} cuarto` : /OT/i.test(p) ? 'prórroga' : p);
  const fin = t.match(/^End of (?:the )?(\w+)/i);
  if (fin) return `Fin del ${periodo(fin[1])}`;
  const m = t.match(/^([\d:.]+)\s*-\s*(\w+)/);
  if (m) return `${m[1]}, ${periodo(m[2])}`;
  return t;
}

function normaliza(ev, futbol) {
  const comp = ev.competitions?.[0];
  const local = comp?.competitors?.find((c) => c.homeAway === 'home');
  const visitante = comp?.competitors?.find((c) => c.homeAway === 'away');
  const estado = ev.status?.type?.state;
  return {
    id: String(ev.id),
    local: nombre(local?.team, futbol),
    visitante: nombre(visitante?.team, futbol),
    gl: Number(local?.score ?? 0),
    gv: Number(visitante?.score ?? 0),
    estado: estado === 'in' ? 'en_juego' : estado === 'post' ? 'final' : 'programado',
    reloj: reloj(ev.status?.type?.shortDetail, futbol),
    inicio: ev.date ?? null,
  };
}

async function liga(ruta) {
  const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${ruta}/scoreboard`, {
    signal: AbortSignal.timeout(5000),
    headers: { accept: 'application/json' },
  });
  if (!r.ok) throw new Error(`ESPN ${r.status}`);
  const j = await r.json();
  const futbol = ruta.startsWith('soccer/');
  return (j.events ?? []).map((ev) => normaliza(ev, futbol));
}

export async function GET() {
  const pares = await Promise.all(
    Object.entries(LIGAS).map(async ([slug, ruta]) => {
      try {
        return [slug, await liga(ruta)];
      } catch {
        return [slug, null]; // esa liga no respondió; el resto sigue
      }
    }),
  );
  const cuerpo = { actualizado: new Date().toISOString(), ligas: Object.fromEntries(pares) };
  return new Response(JSON.stringify(cuerpo), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60',
    },
  });
}
