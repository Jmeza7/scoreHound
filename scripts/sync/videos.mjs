// El vídeo resumen de cada partido terminado, del resumen del partido en ESPN (summary?event=).
// Solo un resumen de verdad («… Highlights»): los clips de análisis o de una jugada suelta no cuentan.
// Si ESPN no tiene, el partido va sin vídeo y la interfaz ofrece buscarlo (sin inventar enlaces).
// Para no repetir peticiones, lo que ya estaba en el calendario anterior se reutiliza.
// Ver docs/data-contract.md, «video» en el partido.

const ES_RESUMEN = /highlights|resumen|game recap/i;

function videoDe(summary) {
  const v = (summary?.videos ?? []).find((x) => ES_RESUMEN.test(x.headline ?? '') && x.links?.source?.href);
  if (!v) return null;
  return {
    titulo: v.headline,
    mp4: v.links.source.href,
    poster: v.thumbnail ?? null,
    web: v.links?.web?.href ?? null,
    duracion: v.duration ?? null,
  };
}

/**
 * Pone `video` (o null) a los partidos terminados del calendario.
 * @param previo  el calendario.json anterior de la liga, o null
 */
export async function videosDeLiga(liga, calendario, previo, json, enParalelo, espnSite) {
  const antes = new Map((previo?.partidos ?? []).map((p) => [p.id, p.video]));
  const pendientes = [];
  for (const p of calendario.partidos) {
    if (p.estado !== 'final') continue;
    const v = antes.get(p.id);
    // Con vídeo, se queda. Sin vídeo (null), se vuelve a mirar durante dos días: ESPN lo sube a veces tarde.
    if (v) p.video = v;
    else if (v === null && Date.now() - Date.parse(p.inicio) > 2 * 86_400_000) p.video = null;
    else pendientes.push(p);
  }
  await enParalelo(
    pendientes.map((p) => async () => {
      try {
        const s = await json(`${espnSite}/${liga.espn}/summary?event=${p.id.split(':')[1]}`);
        p.video = videoDe(s);
      } catch {
        p.video = null;
      }
    }),
    4,
  );
  return pendientes.length;
}

// ---------------------------------------------------------------- NFL: los resúmenes del canal de la NFL en YouTube
// ESPN no tiene vídeos de la NFL. El canal oficial (@NFL) publica una lista por semana, «Game Recaps (Week N)»,
// con un «Equipo vs Equipo Game Highlights» por partido. Se lee sin clave: la página de listas del canal da el
// id de cada lista, y el RSS de cada lista da sus vídeos. Si YouTube cambia la página, no pasa nada: los partidos
// se quedan con su búsqueda en YouTube.
const UA_YT = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 'accept-language': 'en-US' };
const plano = (t) => ` ${String(t).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;

async function listasNfl() {
  const r = await fetch('https://www.youtube.com/@NFL/playlists', { headers: UA_YT, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) return new Map();
  const html = await r.text();
  const out = new Map();
  for (const m of html.matchAll(/Game Recaps \(Week (\d+)\)/g)) {
    if (out.has(Number(m[1]))) continue;
    const id = html.slice(m.index, m.index + 4000).match(/"playlistId":"([A-Za-z0-9_-]{10,})"/)?.[1];
    if (id) out.set(Number(m[1]), id);
  }
  return out;
}

async function videosDeLista(id) {
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${id}`, { headers: UA_YT, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) return [];
  const xml = await r.text();
  return [...xml.matchAll(/<entry>[\s\S]*?<yt:videoId>([^<]+)<\/yt:videoId>[\s\S]*?<title>([^<]+)<\/title>/g)].map((m) => ({ id: m[1], titulo: m[2].replace(/&amp;/g, '&') }));
}

/**
 * Pone `video` de YouTube a los partidos terminados de la NFL que no lo tienen.
 * @param nombres  id de equipo -> [nombre completo, nombre corto] (de equipos.json)
 */
export async function videosNflYoutube(calendario, nombres) {
  const semanas = new Set(calendario.partidos.filter((p) => p.estado === 'final' && !p.video && p.jornada).map((p) => p.jornada));
  if (!semanas.size) return 0;
  const listas = await listasNfl();
  let puestos = 0;
  for (const semana of semanas) {
    const lista = listas.get(semana);
    if (!lista) continue;
    const videos = (await videosDeLista(lista)).filter((v) => /highlights/i.test(v.titulo));
    for (const p of calendario.partidos.filter((x) => x.jornada === semana && x.estado === 'final' && !x.video)) {
      const nombra = (id) => (nombres(id) ?? []).filter(Boolean).map(plano);
      const [l, v] = [nombra(p.local.equipo), nombra(p.visitante.equipo)];
      const hit = videos.find((x) => {
        const t = plano(x.titulo);
        return l.some((n) => t.includes(n)) && v.some((n) => t.includes(n));
      });
      if (!hit) continue;
      p.video = { titulo: hit.titulo, mp4: null, youtube: hit.id, poster: `https://i.ytimg.com/vi/${hit.id}/hqdefault.jpg`, web: `https://www.youtube.com/watch?v=${hit.id}`, duracion: null };
      puestos++;
    }
  }
  return puestos;
}
