// Sync diario de scoreHound: descarga de la API pública de ESPN (no oficial) el calendario,
// los resultados, las clasificaciones y los equipos de las seis competiciones, y escribe JSON
// estáticos en public/data/. Lo ejecuta GitHub Actions dos veces al día (.github/workflows/sync-datos.yml).
//
// Reglas: cero datos inventados. Si una competición falla, NO se sobrescriben sus archivos:
// se conserva el último dato bueno y estado.json lo marca como desactualizado.
//
// Uso: node scripts/sync/index.mjs [--salida public/data]
import { conMovimientos } from './movimientos.mjs';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLUMNAS, ESPN_SITE, ESPN_STANDINGS, LIGAS, NOMBRE_GRUPO, VENTANA } from './config.mjs';
import { cortoEs, nombreEs } from './nombres.mjs';
import { idEquipo, partidoDesdeEspn } from '../../api/_lib/partido.mjs';
import { importancia, rangos } from './importancia.mjs';
import { defensaNfl } from './defensa.mjs';
import { lideresDeLiga } from './lideres.mjs';
import { archivoFicha, fichaDeEquipo, ligaPrincipal } from './fichas.mjs';
import { noticiasDeLiga } from './noticias.mjs';
import { bajasDeLiga } from './bajas.mjs';
import { formaDeLiga } from './forma.mjs';
import { videosDeLiga, videosFutbolYoutube, videosNflYoutube } from './videos.mjs';
import { jugadoresFantasy, noticiasFantasy, tendenciasFantasy } from './fantasy.mjs';
import { LIGAS_LOL, datosLol } from './lol.mjs';
import { validaCalendario, validaClasificacion, validaEquipos, validaEstado } from './valida.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argSalida = process.argv.indexOf('--salida');
const SALIDA = resolve(RAIZ, argSalida > -1 ? process.argv[argSalida + 1] : 'public/data');

// ---------------------------------------------------------------- red
async function json(url, intentos = 3) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: 'application/json' } });
      if (r.status === 400 || r.status === 404) return null; // ESPN responde 400 en días sin eventos
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      ultimo = e;
      await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
    }
  }
  throw new Error(`${url}: ${ultimo?.message ?? ultimo}`);
}

/** Ejecuta tareas con como mucho `n` en paralelo (para no saturar a ESPN). */
async function enParalelo(tareas, n = 4) {
  const res = new Array(tareas.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < tareas.length) {
        const k = i++;
        res[k] = await tareas[k]();
      }
    }),
  );
  return res;
}

// ---------------------------------------------------------------- utilidades
const fechaEspn = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');

function diasVentana(hoy = new Date()) {
  const base = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  const out = [];
  for (let k = -VENTANA.atras; k <= VENTANA.adelante; k++) out.push(new Date(base + k * 86_400_000));
  return out;
}

const stat = (entry, nombre) => entry.stats?.find((s) => s.name === nombre);
const numero = (s) => (s && typeof s.value === 'number' && Number.isFinite(s.value) ? s.value : null);

function valorColumna(entry, col) {
  const s = stat(entry, col.espn);
  if (!s) return null;
  if (col.clave === 'pct') return s.displayValue ?? null; // ".889" tal cual
  if (col.clave === 'dg') return s.displayValue ?? numero(s); // "+35"
  if (col.clave === 'dif') return s.displayValue === '-' ? '-' : (s.displayValue ?? numero(s));
  return numero(s);
}

function zonaPorPuesto(pos, zonas = []) {
  for (const [desde, hasta, zona] of zonas) if (pos >= desde && pos <= hasta) return zona;
  return '';
}

// ---------------------------------------------------------------- descarga por liga
async function equiposDeLiga(liga) {
  const j = await json(`${ESPN_SITE}/${liga.espn}/teams?limit=200`);
  const teams = j?.sports?.[0]?.leagues?.[0]?.teams?.map((t) => t.team) ?? [];
  if (!teams.length) throw new Error(`${liga.slug}: ESPN no devolvió equipos`);
  return teams.map((t) => ({
    id: idEquipo(liga.deporte, t.id),
    deporte: liga.deporte,
    nombre: nombreEs(t),
    corto: cortoEs(t),
    abrev: t.abbreviation ?? null,
    escudo: t.logos?.[0]?.href ?? null,
    color: t.color ? `#${t.color}` : null,
    color2: t.alternateColor ? `#${t.alternateColor}` : null,
  }));
}

function filasOrdenadas(entries, deporte) {
  const clave = (e) =>
    deporte === 'futbol' ? (numero(stat(e, 'rank')) ?? 999) : (numero(stat(e, 'playoffSeed')) ?? 999);
  return [...entries].sort((a, b) => clave(a) - clave(b));
}

async function clasificacionDeLiga(liga, ahora) {
  const q = liga.standingsQuery ? `?${liga.standingsQuery}` : '';
  const j = await json(`${ESPN_STANDINGS}/${liga.espn}/standings${q}`);
  if (!j) throw new Error(`${liga.slug}: ESPN no devolvió clasificación`);
  const columnas = COLUMNAS[liga.deporte];

  // NFL: conferencia > división. NBA: conferencias. Fútbol: un solo grupo.
  const hojas = [];
  const recorre = (nodo) => {
    if (nodo.standings?.entries?.length) hojas.push(nodo);
    for (const h of nodo.children ?? []) recorre(h);
  };
  recorre(j);
  if (!hojas.length) throw new Error(`${liga.slug}: clasificación vacía`);

  const grupos = hojas.map((g) => {
    const filas = filasOrdenadas(g.standings.entries, liga.deporte).map((e, i) => {
      const pos = liga.deporte === 'futbol' ? (numero(stat(e, 'rank')) ?? i + 1) : i + 1;
      let zona = zonaPorPuesto(pos, liga.zonas);
      if (liga.slug === 'nfl') {
        const seed = numero(stat(e, 'playoffSeed'));
        zona = i === 0 ? 'top' : seed !== null && seed <= 7 ? 'mid' : '';
      }
      return {
        pos,
        equipo: idEquipo(liga.deporte, e.team.id),
        valores: Object.fromEntries(columnas.map((c) => [c.clave, valorColumna(e, c)])),
        zona,
      };
    });
    const nombre = hojas.length === 1 ? '' : (NOMBRE_GRUPO[g.name] ?? g.name ?? '');
    return { nombre, filas };
  });

  const leyenda = Object.entries(liga.leyenda).map(([zona, etiqueta]) => ({ zona, etiqueta }));
  return {
    liga: liga.slug,
    temporada: j.seasons?.[0]?.displayName ?? j.season?.displayName ?? null,
    actualizadoEn: ahora,
    columnas: columnas.map(({ clave, etiqueta, titulo }) => ({ clave, etiqueta, titulo })),
    grupos,
    leyenda,
  };
}

async function calendarioDeLiga(liga, ahora) {
  const dias = diasVentana(new Date(ahora));
  const respuestas = await enParalelo(
    dias.map((d) => () => json(`${ESPN_SITE}/${liga.espn}/scoreboard?dates=${fechaEspn(d)}&limit=300`)),
    4,
  );
  // NFL: la ventana de 21 días no llega al final de la temporada regular; se piden además sus 18 semanas
  // (de la que ya empezó en adelante cuenta lo que no ha pasado de la ventana).
  if (liga.deporte === 'nfl') {
    const semanas = await enParalelo(
      Array.from({ length: 18 }, (_, i) => () => json(`${ESPN_SITE}/${liga.espn}/scoreboard?seasontype=2&week=${i + 1}&limit=300`).catch(() => null)),
      4,
    );
    const desde = dias[0].toISOString();
    respuestas.push(...semanas.map((r) => (r ? { events: (r.events ?? []).filter((ev) => ev.date >= desde) } : null)));
  }
  const vistos = new Map();
  for (const r of respuestas) {
    for (const ev of r?.events ?? []) {
      const p = partidoDesdeEspn(ev, liga.slug, liga.deporte);
      if (p) vistos.set(p.id, p);
    }
  }
  const partidos = [...vistos.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
  return {
    liga: liga.slug,
    actualizadoEn: ahora,
    desde: dias[0].toISOString().slice(0, 10),
    hasta: dias.at(-1).toISOString().slice(0, 10),
    partidos,
  };
}

// ---------------------------------------------------------------- escritura
async function leeJson(ruta) {
  try {
    return JSON.parse(await readFile(ruta, 'utf8'));
  } catch {
    return null;
  }
}

async function escribe(ruta, datos) {
  await mkdir(dirname(ruta), { recursive: true });
  await writeFile(ruta, JSON.stringify(datos) + '\n', 'utf8');
}

// ---------------------------------------------------------------- LoL Esports
/** Las cinco ligas de LoL: calendario, clasificación, líderes y noticias (vacíos) y sus equipos en equipos.json. */
async function syncLol(ahora, equipos, estado, estadoPrevio) {
  try {
    const { ligas, equipos: eqs } = await datosLol(ahora);
    for (const l of ligas) {
      validaCalendario(l.calendario);
      if (l.clasificacion) validaClasificacion(l.clasificacion);
      const dir = join(SALIDA, 'ligas', l.slug);
      await escribe(join(dir, 'calendario.json'), l.calendario);
      if (l.clasificacion) await escribe(join(dir, 'clasificacion.json'), l.clasificacion);
      await escribe(join(dir, 'lideres.json'), l.lideres);
      await escribe(join(dir, 'noticias.json'), l.noticias);
      estado.ligas[l.slug] = { ok: true, actualizadoEn: ahora, partidos: l.calendario.partidos.length };
    }
    for (const e of eqs) equipos.set(e.id, e);
    console.log(`ok lol: ${ligas.map((l) => `${l.slug} ${l.calendario.partidos.length}`).join(', ')}; ${eqs.length} equipos`);
  } catch (e) {
    for (const { slug } of LIGAS_LOL) {
      const previo = estadoPrevio.ligas?.[slug];
      estado.ligas[slug] = { ok: false, actualizadoEn: previo?.actualizadoEn ?? null, error: String(e?.message ?? e).slice(0, 300) };
    }
    console.error(`aviso lol: ${e?.message ?? e}`);
  }
}

/** node scripts/sync/index.mjs --solo-lol: solo LoL, sobre los equipos.json y estado.json que ya hay. */
async function soloLol() {
  const ahora = new Date().toISOString();
  const rutaEstado = join(SALIDA, 'estado.json');
  const estado = (await leeJson(rutaEstado)) ?? { generadoEn: ahora, fuente: 'ESPN (API pública no oficial)', ligas: {} };
  const previo = structuredClone(estado);
  const equipos = new Map((await leeJson(join(SALIDA, 'equipos.json')))?.equipos?.map((e) => [e.id, e]) ?? []);
  await syncLol(ahora, equipos, estado, previo);
  await escribe(join(SALIDA, 'equipos.json'), { actualizadoEn: ahora, equipos: [...equipos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) });
  await escribe(rutaEstado, estado);
}

// ---------------------------------------------------------------- principal
async function main() {
  const ahora = new Date().toISOString();
  const rutaEstado = join(SALIDA, 'estado.json');
  const estadoPrevio = (await leeJson(rutaEstado)) ?? { ligas: {} };
  const estado = { generadoEn: ahora, fuente: 'ESPN (API pública no oficial)', ligas: {} };
  const equipos = new Map((await leeJson(join(SALIDA, 'equipos.json')))?.equipos?.map((e) => [e.id, e]) ?? []);
  const errores = [];

  for (const liga of LIGAS) {
    try {
      const [eqs, clasificacion, calendario] = await Promise.all([
        equiposDeLiga(liga),
        clasificacionDeLiga(liga, ahora),
        calendarioDeLiga(liga, ahora),
      ]);
      // NFL: los líderes defensivos (sacks e intercepciones) del resumen de cada partido; un extra que puede fallar.
      if (liga.deporte === 'nfl') {
        try {
          const n = await defensaNfl(liga, calendario, await leeJson(join(SALIDA, 'ligas', liga.slug, 'calendario.json')), json, enParalelo, ESPN_SITE);
          console.log(`   nfl: defensa de ${n} partidos`);
        } catch (e) {
          console.warn(`   nfl: sin defensa (${e.message})`);
        }
      }
      // Cada partido terminado lleva su importancia y sus motivos (scripts/sync/importancia.mjs).
      const rango = rangos(clasificacion, liga.deporte);
      for (const p of calendario.partidos) if (p.estado === 'final') p.importancia = importancia(p, liga.deporte, rango);
      // El vídeo resumen de los terminados (un extra: si ESPN falla, van sin vídeo).
      try {
        const previo = await leeJson(join(SALIDA, 'ligas', liga.slug, 'calendario.json'));
        const pedidos = await videosDeLiga(liga, calendario, previo, json, enParalelo, ESPN_SITE);
        if (['premier', 'championship', 'champions'].includes(liga.slug)) {
          const porId = new Map(eqs.map((e) => [e.id, e]));
          const yt = await videosFutbolYoutube(liga, calendario, (id) => [porId.get(id)?.nombre, porId.get(id)?.corto]).catch(() => 0);
          console.log(`   ${liga.slug}: ${yt} resúmenes de YouTube`);
        }
        if (liga.deporte === 'nfl') {
          const porId = new Map(eqs.map((e) => [e.id, e]));
          const yt = await videosNflYoutube(calendario, (id) => [porId.get(id)?.nombre, porId.get(id)?.corto]).catch(() => 0);
          console.log(`   nfl: ${yt} resúmenes del canal de la NFL en YouTube`);
        }
        const con = calendario.partidos.filter((p) => p.video).length;
        console.log(`   ${liga.slug}: ${con} resúmenes en vídeo (${pedidos} consultados)`);
      } catch (e) {
        console.error(`aviso ${liga.slug}: sin vídeos (${e?.message ?? e})`);
      }
      conMovimientos(clasificacion, await leeJson(join(SALIDA, 'ligas', liga.slug, 'clasificacion.json')), calendario.partidos);
      validaClasificacion(clasificacion);
      validaCalendario(calendario);

      for (const e of eqs) {
        const previo = equipos.get(e.id);
        const ligas = new Set([...(previo?.ligas ?? []).filter((l) => l !== liga.slug), liga.slug]);
        equipos.set(e.id, { ...e, ligas: [...ligas].sort() });
      }
      await escribe(join(SALIDA, 'ligas', liga.slug, 'clasificacion.json'), clasificacion);
      await escribe(join(SALIDA, 'ligas', liga.slug, 'calendario.json'), calendario);
      // Los líderes de la temporada son un extra: si fallan, se queda el archivo anterior y la liga sigue bien.
      try {
        const lideres = await lideresDeLiga(liga, json, ahora, ESPN_SITE);
        if (lideres.categorias.length) await escribe(join(SALIDA, 'ligas', liga.slug, 'lideres.json'), lideres);
      } catch (e) {
        console.error(`aviso ${liga.slug}: sin líderes (${e?.message ?? e})`);
      }
      // Las noticias, igual: un extra que si falla deja el archivo anterior.
      try {
        const noticias = await noticiasDeLiga(liga, json, ahora);
        // Sin noticias se conserva el archivo anterior; si no lo hay, se escribe vacío (la web lo pide igual: sin 404).
        const ruta = join(SALIDA, 'ligas', liga.slug, 'noticias.json');
        if (noticias.noticias.length || !existsSync(ruta)) await escribe(ruta, noticias);
      } catch (e) {
        console.error(`aviso ${liga.slug}: sin noticias (${e?.message ?? e})`);
      }
      // Racha y forma: los últimos 5 resultados de cada equipo (un extra; si falla, se queda el archivo anterior).
      try {
        const forma = await formaDeLiga(liga, eqs, json, enParalelo, ESPN_SITE, ahora);
        if (Object.keys(forma.equipos).length) await escribe(join(SALIDA, 'ligas', liga.slug, 'forma.json'), forma);
      } catch (e) {
        console.error(`aviso ${liga.slug}: sin forma (${e?.message ?? e})`);
      }
      // Bajas y lesionados (solo NBA y NFL): otro extra; si falla, se queda el archivo anterior.
      try {
        const bajas = await bajasDeLiga(liga, json, ahora, ESPN_SITE);
        if (bajas) await escribe(join(SALIDA, 'ligas', liga.slug, 'bajas.json'), bajas);
      } catch (e) {
        console.error(`aviso ${liga.slug}: sin bajas (${e?.message ?? e})`);
      }
      estado.ligas[liga.slug] = { ok: true, actualizadoEn: ahora, partidos: calendario.partidos.length };
      console.log(`ok ${liga.slug}: ${eqs.length} equipos, ${calendario.partidos.length} partidos`);
    } catch (e) {
      const previo = estadoPrevio.ligas?.[liga.slug];
      estado.ligas[liga.slug] = {
        ok: false,
        actualizadoEn: previo?.actualizadoEn ?? null,
        error: String(e?.message ?? e).slice(0, 300),
      };
      errores.push(liga.slug);
      console.error(`ERROR ${liga.slug}: ${e?.message ?? e}`);
    }
  }

  // La ficha de cada equipo de las ligas domésticas, NBA y NFL. Un extra: si falla, se queda la anterior.
  const conFicha = [...equipos.values()].map((e) => ({ e, liga: ligaPrincipal(e, LIGAS) })).filter((x) => x.liga && !errores.includes(x.liga.slug));
  let fichas = 0;
  await enParalelo(
    conFicha.map(({ e, liga }) => async () => {
      try {
        await escribe(join(SALIDA, 'equipos', archivoFicha(e.id)), await fichaDeEquipo(e, liga, json, ahora, ESPN_SITE));
        fichas++;
      } catch (err) {
        console.error(`aviso ${e.id}: sin ficha (${err?.message ?? err})`);
      }
    }),
    4,
  );
  console.log(`ok fichas: ${fichas} de ${conFicha.length} equipos`);

  // LoL Esports (Leaguepedia), en el formato de las demás ligas: si falla, se queda lo anterior y estado.json lo marca.
  await syncLol(ahora, equipos, estado, estadoPrevio);

  // Fantasy: noticias, tendencias y la lista de jugadores de Sleeper. Extras: si fallan, se queda lo anterior.
  const dirFantasy = join(SALIDA, 'fantasy');
  for (const [nombre, tarea] of [
    ['noticias', () => noticiasFantasy(json, ESPN_SITE, ahora)],
    ['tendencias', () => tendenciasFantasy(json, ahora)],
    ['jugadores', () => jugadoresFantasy(join(dirFantasy, 'jugadores.json'), ahora, json, ESPN_SITE)],
  ]) {
    try {
      const datos = await tarea();
      if (datos) await escribe(join(dirFantasy, `${nombre}.json`), datos);
      console.log(`ok fantasy ${nombre}${datos ? '' : ' (sin cambios)'}`);
    } catch (e) {
      console.error(`aviso fantasy ${nombre}: ${e?.message ?? e}`);
    }
  }

  const listaEquipos = { actualizadoEn: ahora, equipos: [...equipos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) };
  validaEquipos(listaEquipos);
  validaEstado(estado);
  await escribe(join(SALIDA, 'equipos.json'), listaEquipos);
  await escribe(rutaEstado, estado);

  // Si fallan todas, que el job falle (y GitHub avise por correo). Si fallan algunas, se publica lo bueno.
  if (errores.length === LIGAS.length) {
    console.error('Han fallado todas las competiciones.');
    process.exit(1);
  }
  if (errores.length) console.warn(`Desactualizadas: ${errores.join(', ')}`);
}

(process.argv.includes('--solo-lol') ? soloLol() : main()).catch((e) => {
  console.error(e);
  process.exit(1);
});
