// Fotos de los estadios (fútbol y NFL) y pabellones (NBA) de cada equipo, de Wikimedia Commons, con su crédito.
// Se ejecuta a mano cuando cambian los equipos (ascensos, estadios nuevos): node scripts/estadios.mjs
// Busca el estadio donde cada equipo juega en casa según ESPN (la «sede» de public/data), su artículo en
// la Wikipedia inglesa y la imagen principal de ese artículo en Commons. Escribe:
//   public/img/estadios/<id-espn>.jpg      (1280 px de ancho; NBA y NFL: nba-<id>.jpg, nfl-<id>.jpg, porque los ids se repiten)
//   public/img/estadios/<id-espn>@2x.jpg   (2560 px, para pantallas grandes y retina: node scripts/estadios.mjs --hd)
//   public/img/estadios/estadios.json      { "futbol:83": { archivo, estadio, autor, licencia, enlace } }
// Revisa el resultado a ojo antes de publicarlo: un nombre de estadio ambiguo puede traer otra foto.
// Node 22, sin dependencias.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const RAIZ = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DATA = join(RAIZ, 'public', 'data');
const SALIDA = join(RAIZ, 'public', 'img', 'estadios');
const LIGAS = ['laliga', 'premier', 'championship', 'nba', 'nfl'];
/** El nombre del archivo: los de fútbol, solo el id (como siempre); NBA y NFL, con el deporte delante. */
const archivoDe = (id, sufijo = '') => (id.startsWith('futbol:') ? id.split(':')[1] : id.replace(':', '-')) + sufijo + '.jpg';
/** Estadios cuyo nombre en ESPN no lleva al artículo bueno de la Wikipedia (revisado a mano). */
const TITULOS = {
  'Estadio de Vallecas': 'Campo de Fútbol de Vallecas',
  'Estadio La Cartuja': 'Estadio de La Cartuja',
  'American Express Stadium': 'Falmer Stadium',
  'Cardiff City Stadium': 'Cardiff City Stadium',
  'Swansea.com Stadium': 'Swansea.com Stadium',
  'LNER Stadium': 'Sincil Bank',
  'Coventry Building Society Arena': 'Coventry Building Society Arena',
  'The Hawthorns': 'The Hawthorns',
  // NBA y NFL: la búsqueda se va a otro pabellón o a otro estadio con nombre parecido
  'State Farm Arena': 'State Farm Arena',
  'United Center': 'United Center',
  'Little Caesars Arena': 'Little Caesars Arena',
  'Intuit Dome': 'Intuit Dome',
  'Madison Square Garden': 'Madison Square Garden',
  'Kia Center': 'Kia Center',
  'Target Center': 'Target Center',
  'Mercedes-Benz Stadium': 'Mercedes-Benz Stadium',
  'U.S. Bank Stadium': 'U.S. Bank Stadium',
  'Nissan Stadium': 'Nissan Stadium',
  'Allegiant Stadium': 'Allegiant Stadium',
  'Reliant Stadium': 'NRG Stadium',
};

const UA = { 'user-agent': 'stadium-photo-fetcher/1.0 (personal, non-commercial)' };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Con reintentos: si Wikimedia pide calma (429), se espera lo que diga o unos segundos más cada vez. */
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

/** El estadio de cada equipo: la sede que más se repite en sus partidos en casa. */
async function sedes() {
  const out = new Map();
  for (const l of LIGAS) {
    const cal = JSON.parse(await readFile(join(DATA, 'ligas', l, 'calendario.json'), 'utf8'));
    for (const p of cal.partidos) {
      if (!p.sede) continue;
      const m = out.get(p.local.equipo) ?? new Map();
      m.set(p.sede, (m.get(p.sede) ?? 0) + 1);
      out.set(p.local.equipo, m);
    }
  }
  return new Map([...out].map(([id, m]) => [id, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** El artículo de la Wikipedia inglesa del estadio y su imagen principal en Commons. */
async function imagenDe(estadio, deporte) {
  const q = new URL('https://en.wikipedia.org/w/api.php');
  const busca = TITULOS[estadio]
    ? { titles: TITULOS[estadio] }
    : { generator: 'search', gsrsearch: `${estadio} ${deporte === 'nba' ? 'arena' : 'stadium'}`, gsrlimit: '3' };
  Object.entries({ action: 'query', format: 'json', ...busca, prop: 'pageimages|categories', piprop: 'name', cllimit: '50', redirects: '1' }).forEach(([k, v]) => q.searchParams.set(k, v));
  const r = await json(q);
  const paginas = Object.values(r.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  // Que sea de verdad un estadio (por sus categorías) y que tenga imagen.
  const buena = paginas.find((p) => p.pageimage && (p.categories ?? []).some((c) => /stadium|stadia|venues|grounds|arenas/i.test(c.title)));
  if (!buena) return null;
  const c = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({ action: 'query', format: 'json', titles: `File:${buena.pageimage}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1280' }).forEach(([k, v]) => c.searchParams.set(k, v));
  const ci = await json(c);
  const info = Object.values(ci.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info) return null; // la imagen no está en Commons (p. ej., un archivo local de la Wikipedia, sin licencia libre)
  const md = info.extmetadata ?? {};
  const licencia = limpio(md.LicenseShortName?.value);
  if (!/^(CC|Public domain|PD)/i.test(licencia)) return null;
  return { articulo: buena.title, archivo: buena.pageimage, url: info.thumburl ?? info.url, autor: limpio(md.Artist?.value) || 'autor desconocido', licencia, enlace: info.descriptionurl };
}

async function main() {
  await mkdir(SALIDA, { recursive: true });
  // Lo que ya está bajado se queda (se puede relanzar si se corta); para rehacer uno, bórralo del json.
  const ruta = join(SALIDA, 'estadios.json');
  const registro = existsSync(ruta) ? JSON.parse(await readFile(ruta, 'utf8')) : {};
  for (const [id, estadio] of await sedes()) {
    if (registro[id]) continue;
    try {
      const img = await imagenDe(estadio, id.split(':')[0]);
      if (!img) {
        console.warn(`sin foto libre: ${id} (${estadio})`);
        continue;
      }
      const r = await pide(img.url);
      const nombre = archivoDe(id);
      await writeFile(join(SALIDA, nombre), Buffer.from(await r.arrayBuffer()));
      registro[id] = { archivo: `img/estadios/${nombre}`, estadio, articulo: img.articulo, autor: img.autor, licencia: img.licencia, enlace: img.enlace };
      console.log(`ok ${id}: ${estadio} -> ${img.articulo} (${img.licencia})`);
      await espera(1500); // con calma con la API de Wikimedia
    } catch (e) {
      console.warn(`error ${id} (${estadio}): ${e.message}`);
    }
  }
  await writeFile(join(SALIDA, 'estadios.json'), JSON.stringify(registro, null, 2) + '\n');
  console.log(`${Object.keys(registro).length} estadios en public/img/estadios`);
}

/**
 * --hd: la misma foto de cada estadio del registro, a 2560 px (o la original si es más pequeña), recomprimida con
 * ffmpeg para que no pese de más. Se apunta como `hd` en estadios.json y la portada la sirve con srcset.
 */
async function hd() {
  const ruta = join(SALIDA, 'estadios.json');
  const registro = JSON.parse(await readFile(ruta, 'utf8'));
  for (const [id, e] of Object.entries(registro)) {
    const nombre = archivoDe(id, '@2x');
    if (existsSync(join(SALIDA, nombre))) {
      registro[id] = { ...e, hd: `img/estadios/${nombre}` }; // ya bajada en una pasada anterior
      continue;
    }
    try {
      const titulo = decodeURIComponent(e.enlace.split('/wiki/')[1]);
      const c = new URL('https://commons.wikimedia.org/w/api.php');
      Object.entries({ action: 'query', format: 'json', titles: titulo, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: '2560' }).forEach(([k, v]) => c.searchParams.set(k, v));
      const info = Object.values((await json(c)).query?.pages ?? {})[0]?.imageinfo?.[0];
      if (!info) throw new Error('sin imageinfo');
      const ancho = Math.min(2560, info.width);
      if (ancho <= 1400) {
        console.log(`sin hd ${id}: el original mide ${info.width} px`);
        continue;
      }
      const bruto = join(SALIDA, `_${nombre}`);
      await writeFile(bruto, Buffer.from(await (await pide(info.thumburl ?? info.url)).arrayBuffer()));
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', bruto, '-vf', `scale=${ancho}:-2`, '-q:v', '4', join(SALIDA, nombre)]);
      await import('node:fs/promises').then((f) => f.rm(bruto));
      registro[id] = { ...e, hd: `img/estadios/${nombre}` };
      console.log(`hd ${id}: ${ancho} px`);
      await espera(1200);
    } catch (err) {
      console.warn(`error hd ${id}: ${err.message}`);
    }
    await writeFile(ruta, JSON.stringify(registro, null, 2) + '\n'); // se guarda cada paso: se puede cortar y relanzar
  }
  await writeFile(ruta, JSON.stringify(registro, null, 2) + '\n');
}

if (process.argv.includes('--hd')) hd();
else main();
