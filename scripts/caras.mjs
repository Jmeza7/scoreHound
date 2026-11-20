// Fotos de personas para el escenario de la portada: la estrella y el entrenador de cada equipo (fútbol, NBA y NFL)
// y los jugadores que se salieron en los partidos recientes, de Wikimedia Commons, con su crédito.
// Se ejecuta a mano (como scripts/estadios.mjs): node scripts/caras.mjs
// Busca el artículo de la persona en la Wikipedia inglesa (que sea de su deporte), su imagen principal en Commons
// con licencia libre y de al menos 900 px, y escribe:
//   public/img/caras/<slug>.jpg     (1280 px de ancho, o el original si es menor)
//   public/img/caras/caras.json     { personas: { "<nombre>": { archivo, autor, licencia, enlace, articulo } },
//                                     equipos: { "nba:18": { estrella, entrenador } } }
// Revisa el resultado a ojo antes de publicarlo: un nombre repetido puede traer a otra persona.
// Node 22, sin dependencias.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const RAIZ = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DATA = join(RAIZ, 'public', 'data');
const SALIDA = join(RAIZ, 'public', 'img', 'caras');
const UA = { 'user-agent': 'portrait-photo-fetcher/1.0 (personal, non-commercial)' };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const MIN_ANCHO = 900;

/** Cómo se busca y cómo se reconoce un artículo de cada deporte. */
const DEPORTE = {
  futbol: { jugador: 'footballer', entrenador: 'football manager', cat: /football|soccer|futbol/i },
  nba: { jugador: 'basketball player', entrenador: 'basketball coach', cat: /basketball|NBA/i },
  nfl: { jugador: 'American football', entrenador: 'American football coach', cat: /American football|NFL/i },
};

async function pide(u, intentos = 5) {
  for (let i = 0; ; i++) {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30_000) });
    if (r.status !== 429 || i >= intentos) {
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return r;
    }
    await espera((Number(r.headers.get('retry-after')) || 5 * (i + 1)) * 1000);
  }
}
const json = async (u) => (await pide(u)).json();
const limpio = (html) => (html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** El título del artículo (sin el paréntesis de desambiguación) lleva el nombre y el apellido de la persona; los apodos conocidos, a mano. */
const APODOS = { 'josep guardiola': 'pep guardiola' };
export function esSuNombre(titulo, nombre) {
  const t = slug(titulo.replace(/\s*\(.*\)$/, ''));
  const n = APODOS[nombre.toLowerCase()] ?? nombre;
  const partes = slug(n).split('-').filter((x) => x.length > 1 && !['jr', 'sr', 'ii', 'iii'].includes(x));
  return partes.length > 0 && [partes[0], partes.at(-1)].every((x) => t.split('-').includes(x));
}
const leeJson = async (p) => (existsSync(p) ? JSON.parse(await readFile(p, 'utf8')) : null);

/** El artículo de la persona y su imagen principal en Commons, si es libre y grande. */
async function imagenDe(nombre, deporte, rol) {
  const d = DEPORTE[deporte];
  const q = new URL('https://en.wikipedia.org/w/api.php');
  Object.entries({
    action: 'query', format: 'json', generator: 'search', gsrsearch: `${nombre} ${rol === 'entrenador' ? d.entrenador : d.jugador}`, gsrlimit: '3',
    prop: 'pageimages|categories', piprop: 'name', cllimit: '80', redirects: '1',
  }).forEach(([k, v]) => q.searchParams.set(k, v));
  const r = await json(q);
  const paginas = Object.values(r.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  // Que sea una persona de su deporte y que el título sea su nombre (nombre y apellido: «Joe Brady» no es «Tom Brady»).
  const buena = paginas.find((p) => p.pageimage && esSuNombre(p.title, nombre) && (p.categories ?? []).some((c) => /births/i.test(c.title)) && (p.categories ?? []).some((c) => d.cat.test(c.title)));
  if (!buena) return null;
  const c = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', titles: `File:${buena.pageimage}`, prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: '1280' }).forEach(([k, v]) => c.searchParams.set(k, v));
  const info = Object.values((await json(c)).query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info || info.width < MIN_ANCHO) return null;
  const md = info.extmetadata ?? {};
  const licencia = limpio(md.LicenseShortName?.value);
  if (!/^(CC|Public domain|PD)/i.test(licencia)) return null;
  return { articulo: buena.title, url: info.thumburl ?? info.url, autor: limpio(md.Artist?.value) || 'autor desconocido', licencia, enlace: info.descriptionurl, ancho: info.width, alto: info.height };
}

/** Quién buscar: por equipo, su estrella (el primero de sus líderes) y su entrenador; y los destacados recientes. */
async function aBuscar() {
  const equipos = (await leeJson(join(DATA, 'equipos.json'))).equipos.filter((e) => e.deporte !== 'lol');
  const porEquipo = {};
  const personas = new Map(); // nombre -> { deporte, rol }
  for (const e of equipos) {
    const f = await leeJson(join(DATA, 'equipos', `${e.id.replace(':', '-')}.json`));
    if (!f) continue;
    const estrella = f.lideres?.[0]?.jugadores?.[0]?.nombre ?? null;
    porEquipo[e.id] = { estrella, entrenador: f.entrenador ?? null };
    if (estrella) personas.set(estrella, { deporte: e.deporte, rol: 'jugador' });
    if (f.entrenador) personas.set(f.entrenador, { deporte: e.deporte, rol: 'entrenador' });
  }
  for (const l of ['laliga', 'premier', 'championship', 'champions', 'nba', 'nfl']) {
    const cal = await leeJson(join(DATA, 'ligas', l, 'calendario.json'));
    const dep = l === 'nba' || l === 'nfl' ? l : 'futbol';
    for (const p of cal?.partidos ?? []) {
      for (const x of [p.destacado, p.estrella]) if (x?.nombre && !personas.has(x.nombre)) personas.set(x.nombre, { deporte: dep, rol: 'jugador' });
    }
  }
  return { porEquipo, personas };
}

async function main() {
  await mkdir(SALIDA, { recursive: true });
  const ruta = join(SALIDA, 'caras.json');
  const registro = (await leeJson(ruta)) ?? { personas: {}, equipos: {}, sinFoto: [] };
  const { porEquipo, personas } = await aBuscar();
  registro.equipos = porEquipo;
  const sinFoto = new Set(registro.sinFoto ?? []);
  for (const [nombre, { deporte, rol }] of personas) {
    if (registro.personas[nombre] || sinFoto.has(nombre)) continue; // ya mirado: se puede relanzar
    try {
      const img = await imagenDe(nombre, deporte, rol);
      if (!img) {
        sinFoto.add(nombre);
        console.warn(`sin foto libre: ${nombre}`);
      } else {
        const archivo = `${slug(nombre)}.jpg`;
        await writeFile(join(SALIDA, archivo), Buffer.from(await (await pide(img.url)).arrayBuffer()));
        registro.personas[nombre] = { archivo: `img/caras/${archivo}`, rol, deporte, vertical: img.alto > img.ancho, articulo: img.articulo, autor: img.autor, licencia: img.licencia, enlace: img.enlace };
        console.log(`ok ${nombre} -> ${img.articulo} (${img.licencia}, ${img.ancho}x${img.alto})`);
      }
    } catch (e) {
      console.warn(`error ${nombre}: ${e.message}`);
    }
    registro.sinFoto = [...sinFoto];
    await writeFile(ruta, JSON.stringify(registro, null, 2) + '\n'); // cada paso: se puede cortar y relanzar
    await espera(1200);
  }
  await writeFile(ruta, JSON.stringify(registro, null, 2) + '\n');
  console.log(`${Object.keys(registro.personas).length} caras en public/img/caras (${sinFoto.size} sin foto libre)`);
}

// Solo al ejecutarlo (node scripts/caras.mjs), no al importar esSuNombre para comprobar.
if (process.argv[1]?.endsWith('caras.mjs')) main();
