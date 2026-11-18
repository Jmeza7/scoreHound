// Noticias de cada competición: titular, entradilla corta, fuente, fecha y enlace a la original.
// Fuentes: la API de noticias de ESPN en español y los RSS públicos de AS. Nunca se copia el texto
// del artículo ni sus fotos (CLAUDE.md, imágenes). Ver docs/data-contract.md, «noticias.json».

const ESPN_NEWS = (ruta) => `https://site.api.espn.com/apis/site/v2/sports/${ruta}/news?lang=es&region=es&limit=20`;
const AS = 'https://feeds.as.com/mrss-s/pages/as/site/as.com/section';

/** RSS de AS por competición. Premier y Championship no tienen uno propio: solo ESPN. */
const RSS_AS = {
  laliga: `${AS}/futbol/subsection/primera/`,
  champions: `${AS}/futbol/subsection/champions/`,
  nba: `${AS}/baloncesto/subsection/nba/`,
  nfl: `${AS}/masdeporte/subsection/nfl/`,
};

const DIAS = 10;
const MAX = 40;
const DIA = 86_400_000;

const sinCdata = (s) => s.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '');
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const texto = (s) =>
  sinCdata(String(s ?? '').trim())
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTIDADES[e] ?? m,
    )
    .replace(/\s+/g, ' ')
    .trim();
const corta = (s, n = 180) => (s.length > n ? `${s.slice(0, s.lastIndexOf(' ', n))}…` : s);
const etiqueta = (item, nombre) => item.match(new RegExp(`<${nombre}[^>]*>([\\s\\S]*?)</${nombre}>`))?.[1] ?? '';

/** Lee los <item> de un RSS sin dependencias: título, enlace, fecha y entradilla. */
export function leeRss(xml, fuente) {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => ({
    titulo: texto(etiqueta(it, 'title')),
    entradilla: corta(texto(etiqueta(it, 'dcterms:alternative') || etiqueta(it, 'description'))),
    enlace: texto(etiqueta(it, 'link')),
    fuente,
    fecha: new Date(texto(etiqueta(it, 'pubDate'))).toISOString(),
  }));
}

async function rss(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: 'application/rss+xml, application/xml' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

/**
 * @param liga  entrada de config.mjs (slug, espn)
 * @param json  el fetch JSON con reintentos del sync
 */
export async function noticiasDeLiga(liga, json, ahora) {
  const fuentes = await Promise.allSettled([
    json(ESPN_NEWS(liga.espn)).then((j) =>
      (j?.articles ?? []).map((a) => ({
        titulo: texto(a.headline),
        entradilla: corta(texto(a.description)),
        enlace: a.links?.web?.href ?? null,
        fuente: 'ESPN',
        fecha: a.published ? new Date(a.published).toISOString() : null,
      })),
    ),
    RSS_AS[liga.slug] ? rss(RSS_AS[liga.slug]).then((x) => leeRss(x, 'AS')) : Promise.resolve([]),
  ]);
  const desde = Date.parse(ahora) - DIAS * DIA;
  const vistos = new Set();
  const noticias = fuentes
    .flatMap((f) => (f.status === 'fulfilled' ? f.value : []))
    .filter((n) => n.titulo && n.enlace?.startsWith('https://') && n.fecha && Date.parse(n.fecha) >= desde)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .filter((n) => {
      const clave = n.titulo.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 60);
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .slice(0, MAX);
  return { liga: liga.slug, actualizadoEn: ahora, noticias };
}
