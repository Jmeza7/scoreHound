// Manifiesto de sonidos: lee public/soundtrack/<deporte>/ y public/soundeffects/<deporte>/ y escribe
// public/sonidos.json, que la app lee para saber qué hay (una web estática no puede listar carpetas).
// Se ejecuta solo antes de `npm start` y de `npm run build` (también en Vercel). Node 22, sin dependencias.
//
// Convenciones:
//   soundtrack/<deporte>/      música de fondo de ese deporte (30 s al llegar, sin bucle).
//   soundtrack/menu/           música del menú de inicio (la intro y las cartas).
//   soundeffects/<deporte>/    efectos: los que empiezan por «llegada» suenan al llegar al deporte;
//                              el resto, al hacer clic dentro de él (uno al azar). Si no hay ningún
//                              «llegada», al llegar suena también uno de los de clic.
//   creditos.txt (opcional, en cada subcarpeta): una línea por archivo, se muestra en Créditos.
// Formatos: mp3, m4a, aac, ogg, opus, wav. Un .mp4 de vídeo no vale: extrae el audio a .m4a.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const PUBLIC = new URL('../public/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const DEPORTES = ['futbol', 'nba', 'nfl', 'lol'];
const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.ogg', '.opus', '.wav']);

function archivos(carpeta, deporte) {
  const dir = join(PUBLIC, carpeta, deporte);
  if (!existsSync(dir)) return { lista: [], creditos: [] };
  const todos = readdirSync(dir).sort();
  for (const f of todos) if (extname(f).toLowerCase() === '.mp4') console.warn(`sonidos: ${carpeta}/${deporte}/${f} es un vídeo; extrae el audio a .m4a`);
  const lista = todos.filter((f) => AUDIO.has(extname(f).toLowerCase())).map((f) => `${carpeta}/${deporte}/${encodeURIComponent(f)}`);
  const cred = join(dir, 'creditos.txt');
  const creditos = existsSync(cred) ? readFileSync(cred, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean) : [];
  return { lista, creditos };
}

const manifiesto = { musica: {}, efectos: {}, creditos: [] };
for (const d of DEPORTES) {
  const m = archivos('soundtrack', d);
  const e = archivos('soundeffects', d);
  manifiesto.musica[d] = m.lista;
  const esLlegada = (s) => decodeURIComponent(s.split('/').pop()).toLowerCase().startsWith('llegada');
  manifiesto.efectos[d] = { llegada: e.lista.filter(esLlegada), clic: e.lista.filter((s) => !esLlegada(s)) };
  manifiesto.creditos.push(...m.creditos, ...e.creditos);
}
const menu = archivos('soundtrack', 'menu');
manifiesto.musica.menu = menu.lista;
manifiesto.creditos.push(...menu.creditos);
writeFileSync(join(PUBLIC, 'sonidos.json'), JSON.stringify(manifiesto, null, 2) + '\n');
const n = (o) => Object.values(o).flat().length;
console.log(`sonidos: ${n(manifiesto.musica)} pistas y ${Object.values(manifiesto.efectos).reduce((a, x) => a + x.llegada.length + x.clic.length, 0)} efectos en public/sonidos.json`);
