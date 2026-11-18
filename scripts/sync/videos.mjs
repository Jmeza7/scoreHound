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

/** Los ids de las listas del canal cuyo título casa con `re` (el primer grupo de captura es la clave). */
async function listasDe(canal, re) {
  const r = await fetch(`https://www.youtube.com/@${canal}/playlists`, { headers: UA_YT, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) return new Map();
  const html = await r.text();
  const out = new Map();
  for (const m of html.matchAll(re)) {
    if (out.has(m[1])) continue;
    const id = html.slice(m.index, m.index + 4000).match(/"playlistId":"([A-Za-z0-9_-]{10,})"/)?.[1];
    if (id) out.set(m[1], id);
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
 * Pone `video` de YouTube a los partidos terminados de la NFL que no lo tienen. Primero el resumen en español
 * de Mundo NFL (lista «NFL Highlights 2026»: «Equipo vs. Equipo | Semana 10 - … | Resumen en español»); si no
 * está, el del canal en inglés (listas «Game Recaps (Week N)»). Ninguno se deja incrustar: se abren en YouTube.
 * El RSS de una lista solo da sus 15 vídeos más nuevos; lo encontrado se guarda y no se vuelve a buscar.
 * @param nombres  id de equipo -> [nombre completo, nombre corto] (de equipos.json)
 */
export async function videosNflYoutube(calendario, nombres) {
  const pendientes = calendario.partidos.filter((p) => p.estado === 'final' && !p.video && p.jornada);
  if (!pendientes.length) return 0;
  const nombra = (id) => (nombres(id) ?? []).filter(Boolean).map(plano);
  const casa = (p, titulo) => {
    const t = plano(titulo);
    return nombra(p.local.equipo).some((n) => t.includes(n)) && nombra(p.visitante.equipo).some((n) => t.includes(n));
  };
  const pon = (p, v, fuente) => {
    p.video = { titulo: v.titulo, mp4: null, youtube: v.id, fuente, poster: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, web: `https://www.youtube.com/watch?v=${v.id}`, duracion: null };
  };
  let puestos = 0;
  // 1) Mundo NFL, en español
  const mundo = await listasDe('MundoNFL', /NFL Highlights (\d{4})/g).catch(() => new Map());
  const listaMundo = [...mundo.values()][0];
  const enEspanol = listaMundo ? (await videosDeLista(listaMundo)).filter((v) => /resumen/i.test(v.titulo)) : [];
  for (const p of pendientes) {
    const v = enEspanol.find((x) => new RegExp(`semana ${p.jornada}(?!\\d)`, 'i').test(x.titulo) && casa(p, x.titulo));
    if (v) {
      pon(p, v, 'Mundo NFL');
      puestos++;
    }
  }
  // 2) el canal de la NFL, en inglés, para lo que falte
  const faltan = pendientes.filter((p) => !p.video);
  if (!faltan.length) return puestos;
  const semanas = await listasDe('NFL', /Game Recaps \(Week (\d+)\)/g).catch(() => new Map());
  for (const semana of new Set(faltan.map((p) => p.jornada))) {
    const lista = semanas.get(String(semana));
    if (!lista) continue;
    const videos = (await videosDeLista(lista)).filter((v) => /highlights/i.test(v.titulo));
    for (const p of faltan.filter((x) => x.jornada === semana)) {
      const v = videos.find((x) => casa(p, x.titulo));
      if (v) {
        pon(p, v, 'NFL');
        puestos++;
      }
    }
  }
  return puestos;
}
