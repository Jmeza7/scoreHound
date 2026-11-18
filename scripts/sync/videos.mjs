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
