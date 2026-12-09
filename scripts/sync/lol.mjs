// LoL Esports para scoreHound, con el mismo formato que las demás ligas (calendario, clasificación, equipos), para
// que la portada lo pinte igual que el fútbol o la NBA. Fuente: Leaguepedia (lol.fandom.com, wiki pública; datos
// CC BY-SA 3.0, citados en Créditos). Su API Cargo no pide clave. Nunca la API de lolesports.com: su clave es de su
// web, no nuestra. Se consulta con calma: unas 25 peticiones por sync, en serie, con 2,5 s entre una y otra y un
// User-Agent que dice quién es.
// Escudos: los de Leaguepedia («<equipo>logo square.png»), por dirección: la web los enlaza y los carga el navegador
// (su CDN pide una comprobación anti-bots a las descargas automáticas, y no se salta).
// Node 22, sin dependencias.

const API = 'https://lol.fandom.com/api.php';
const UA = { 'user-agent': 'scorehound-sync/1.0 (resultados para un grupo de amigos; no comercial)' };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Tiempo máximo para todo LoL en un sync: Leaguepedia frena mucho a los servidores de GitHub («ratelimited») y llegó a
// tardar 6 min, con lo que el sync entero pasaba de su límite y no se guardaba nada (dic 2026). Si se acaba, LoL se
// queda con lo anterior (como cuando falla) y el resto del sync sigue.
const PLAZO_LOL = 4 * 60_000;
let limite = Infinity;
const sinTiempo = (ms = 0) => {
  if (Date.now() + ms > limite) throw new Error('Leaguepedia va lenta: sin tiempo en este sync, se queda lo anterior');
};

/** Los países de los jugadores, en español (Leaguepedia los da en inglés). */
const PAISES = {
  China: 'China', 'South Korea': 'Corea del Sur', Korea: 'Corea del Sur', Taiwan: 'Taiwán', Vietnam: 'Vietnam', Japan: 'Japón', Germany: 'Alemania',
  France: 'Francia', Denmark: 'Dinamarca', Greece: 'Grecia', Spain: 'España', 'United States': 'Estados Unidos', Canada: 'Canadá', Poland: 'Polonia',
  Sweden: 'Suecia', Belgium: 'Bélgica', Netherlands: 'Países Bajos', 'Czech Republic': 'Chequia', Czechia: 'Chequia', Turkey: 'Turquía', Brazil: 'Brasil',
  Australia: 'Australia', 'United Kingdom': 'Reino Unido', Italy: 'Italia', Portugal: 'Portugal', Slovenia: 'Eslovenia', Croatia: 'Croacia',
  Lithuania: 'Lituania', Hungary: 'Hungría', Romania: 'Rumanía', Austria: 'Austria', Finland: 'Finlandia', Norway: 'Noruega', Ireland: 'Irlanda',
  Russia: 'Rusia', Ukraine: 'Ucrania', Bulgaria: 'Bulgaria', Switzerland: 'Suiza', Mexico: 'México', Argentina: 'Argentina', Chile: 'Chile', Peru: 'Perú',
  Philippines: 'Filipinas', Malaysia: 'Malasia', 'Hong Kong': 'Hong Kong', Singapore: 'Singapur', Indonesia: 'Indonesia', Thailand: 'Tailandia',
  Mongolia: 'Mongolia', Israel: 'Israel', Estonia: 'Estonia', Latvia: 'Letonia', Serbia: 'Serbia', Slovakia: 'Eslovaquia', 'New Zealand': 'Nueva Zelanda',
  Belarus: 'Bielorrusia', Kazakhstan: 'Kazajistán', Morocco: 'Marruecos', Uruguay: 'Uruguay', Colombia: 'Colombia', Venezuela: 'Venezuela',
};

/** Las ligas de LoL de scoreHound, con las competiciones de Leaguepedia que entran en cada una. */
export const LIGAS_LOL = [
  { slug: 'lolint', ligas: ['World Championship', 'Mid-Season Invitational'] },
  { slug: 'lcs', ligas: ['League of Legends Championship Series'] },
  { slug: 'lec', ligas: ['LoL EMEA Championship'] },
  { slug: 'lck', ligas: ['LoL Champions Korea'] },
  { slug: 'lpl', ligas: ['Tencent LoL Pro League'] },
];

async function api(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', ...params })) u.searchParams.set(k, v);
  for (let intento = 0; ; intento++) {
    sinTiempo();
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30_000) });
    const j = r.ok ? await r.json().catch(() => null) : null;
    // Leaguepedia pide calma con un error «ratelimited»: se espera y se reintenta.
    if ((j?.error?.code === 'ratelimited' || /rate ?limit/i.test(j?.error?.info ?? '')) && intento < 4) {
      sinTiempo(20_000 * (intento + 1));
      await espera(20_000 * (intento + 1));
      continue;
    }
    if (!j || j.error) throw new Error(`Leaguepedia ${r.status} ${j?.error?.info ?? ''}`.trim());
    await espera(2_500);
    return j;
  }
}
const cargo = async (params) => (await api({ action: 'cargoquery', limit: '50', ...params })).cargoquery.map((x) => x.title);
const lista = (xs) => xs.map((x) => `'${String(x).replace(/'/g, "\\'")}'`).join(',');
const iso = (s) => (s ? `${s.replace(' ', 'T')}Z` : null);
const num = (s) => (s === '' || s == null || Number.isNaN(Number(s)) ? null : Number(s));
/** «LYON (2024 American Team)» → «LYON»: la aclaración de la wiki no es parte del nombre. */
const limpio = (n) => n.replace(/\s*\([^)]*\)$/, '');
const slug = (n) => limpio(n).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const idEquipo = (n) => `lol:${slug(n)}`;

/** Un color estable por equipo, sacado de su nombre (para teñir el escenario, como los colores de ESPN). */
function colorDe(n) {
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const f = (k) => {
    const a = 0.45 * Math.min(0.42, 1 - 0.42);
    const x = (k + h / 30) % 12;
    return Math.round(255 * (0.42 - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** «LEC/2026 Season/Summer Playoffs» → «LEC 2026 · Summer Playoffs»; «… World Championship/Main Event» → «Mundial 2026 · Main Event». */
function nombreTorneo(pagina) {
  const partes = pagina.split('/');
  const anio = pagina.match(/\d{4}/)?.[0] ?? '';
  const fase = partes.length > 1 ? partes.at(-1).replace(/ Season$/, '').replace(/ Split$/, '') : '';
  let liga;
  if (/World Championship/.test(partes[0])) liga = `Mundial ${anio}`;
  else if (/Mid-Season Invitational/.test(partes[0])) liga = `MSI ${anio}`;
  else liga = `${partes[0]} ${anio}`;
  return (fase ? `${liga} · ${fase}` : liga).trim();
}

/** Lo que pesa una serie: la final manda, luego semifinales y cuartos (el escenario abre con la más importante). */
function importancia(m, torneo) {
  const texto = `${m.Tab ?? ''} ${m.OverviewPage}`;
  const puntos = /\bFinals?\b/i.test(m.Tab ?? '') ? 10 : /Semi/i.test(texto) ? 6 : /Quarter/i.test(texto) ? 4 : /Playoff/i.test(texto) ? 3 : 1;
  return { puntos, motivos: [m.Tab ? `${torneo} · ${m.Tab}` : torneo] };
}

/** «Quarterfinals» → «Cuartos de final»; «Round 2» → «Ronda 2». */
function nombreRonda(tab) {
  if (/^Quarter/i.test(tab)) return 'Cuartos de final';
  if (/^Semi/i.test(tab)) return 'Semifinales';
  if (/^Finals?$/i.test(tab)) return 'Final';
  const n = tab.match(/^Round\s+(\d+)/i)?.[1];
  return n ? `Ronda ${n}` : tab;
}

/** Una serie de Leaguepedia en el formato de los cuadros: los dos equipos, su marcador y quién gana. */
function serie(m) {
  const final = m.Winner === '1' || m.Winner === '2';
  return {
    inicio: iso(m['DateTime UTC']),
    bo: num(m.BestOf),
    a: { equipo: idEquipo(m.Team1), marcador: final ? num(m.Team1Score) ?? 0 : null },
    b: { equipo: idEquipo(m.Team2), marcador: final ? num(m.Team2Score) ?? 0 : null },
    ganador: m.Winner === '1' ? 'a' : m.Winner === '2' ? 'b' : null,
  };
}
const conEquipos = (m) => m.Team1 && m.Team2 && m.Team1 !== 'TBD' && m.Team2 !== 'TBD';
const porOrden = (x, y) => (num(x['N TabInPage']) ?? 0) - (num(y['N TabInPage']) ?? 0) || (num(x['N MatchInTab']) ?? 0) - (num(y['N MatchInTab']) ?? 0);

/**
 * El cuadro de playoffs a partir de sus series. Sirve para eliminación simple (el Mundial) y doble (LEC, LCK…):
 * una serie es del cuadro inferior si alguno de los dos ya había perdido antes en estos playoffs. Con la final
 * jugada, el campeón y las posiciones finales: cada equipo cae en su última serie, y los que caen en la misma ronda
 * del mismo cuadro comparten puesto (más tarde = mejor puesto).
 */
function cuadroPlayoffs(partidos, nombre) {
  const orden = partidos.filter(conEquipos).sort((x, y) => (x['DateTime UTC'] ?? '').localeCompare(y['DateTime UTC'] ?? '') || porOrden(x, y));
  const derrotas = new Map();
  const abajo = new Set(); // los que ya juegan en el cuadro inferior (también los que empiezan en él, como el 5.º y el 6.º de la LEC)
  const lado = new Map();
  for (const m of orden) {
    const [t1, t2] = [idEquipo(m.Team1), idEquipo(m.Team2)];
    const inferior = (derrotas.get(t1) ?? 0) + (derrotas.get(t2) ?? 0) > 0 || abajo.has(t1) || abajo.has(t2);
    lado.set(m, /^Finals?$/i.test(m.Tab ?? '') ? 'final' : inferior ? 'inferior' : 'superior');
    if (inferior) abajo.add(t1).add(t2);
    if (m.Winner === '1') derrotas.set(t2, (derrotas.get(t2) ?? 0) + 1);
    if (m.Winner === '2') derrotas.set(t1, (derrotas.get(t1) ?? 0) + 1);
  }
  const rondas = [];
  for (const m of [...orden].sort(porOrden)) {
    const clave = `${m.Tab}|${lado.get(m)}`;
    let r = rondas.find((x) => x.clave === clave);
    if (!r) rondas.push((r = { clave, nombre: nombreRonda(m.Tab ?? ''), cuadro: lado.get(m), series: [] }));
    r.series.push(serie(m));
  }
  const final = orden.filter((m) => lado.get(m) === 'final').at(-1);
  const campeon = final && (final.Winner === '1' || final.Winner === '2') ? idEquipo(final.Winner === '1' ? final.Team1 : final.Team2) : null;
  let posiciones = null;
  if (campeon) {
    // La última serie de cada equipo: ahí cae (salvo el campeón).
    const ultima = new Map();
    orden.forEach((m, i) => { for (const t of [m.Team1, m.Team2]) ultima.set(idEquipo(t), { m, i }); });
    const caidas = new Map();
    for (const [eq, { m, i }] of ultima) {
      if (eq === campeon) continue;
      const clave = `${m.Tab}|${lado.get(m)}`;
      const g = caidas.get(clave) ?? { i, m, equipos: [] };
      g.i = Math.max(g.i, i);
      g.equipos.push(eq);
      caidas.set(clave, g);
    }
    posiciones = [{ pos: 1, equipo: campeon, etiqueta: 'Campeón' }];
    for (const g of [...caidas.values()].sort((x, y) => y.i - x.i)) {
      const pos = posiciones.length + 1;
      const etiqueta = lado.get(g.m) === 'final' ? 'Subcampeón' : `Fuera en ${nombreRonda(g.m.Tab ?? '').toLowerCase()}${lado.get(g.m) === 'inferior' ? ' (cuadro inferior)' : ''}`;
      for (const equipo of g.equipos) posiciones.push({ pos, equipo, etiqueta });
    }
  }
  return { nombre, campeon, rondas: rondas.map(({ clave, ...r }) => r), posiciones };
}

/** La fase suiza del Mundial, ronda a ronda: en cada una, las series agrupadas por el balance con el que llegan. */
function rondasSuizas(partidos) {
  const balance = new Map();
  const rondas = [];
  const porTab = new Map();
  for (const m of [...partidos].filter(conEquipos).sort(porOrden)) porTab.set(m.Tab, [...(porTab.get(m.Tab) ?? []), m]);
  for (const [tab, ms] of porTab) {
    const grupos = new Map();
    for (const m of ms) {
      const [v, d] = balance.get(idEquipo(m.Team1)) ?? [0, 0];
      const clave = `${v}-${d}`;
      grupos.set(clave, [...(grupos.get(clave) ?? []), serie(m)]);
    }
    for (const m of ms) {
      if (m.Winner !== '1' && m.Winner !== '2') continue;
      const [g, p] = m.Winner === '1' ? [m.Team1, m.Team2] : [m.Team2, m.Team1];
      const bg = balance.get(idEquipo(g)) ?? [0, 0];
      const bp = balance.get(idEquipo(p)) ?? [0, 0];
      balance.set(idEquipo(g), [bg[0] + 1, bg[1]]);
      balance.set(idEquipo(p), [bp[0], bp[1] + 1]);
    }
    rondas.push({
      nombre: nombreRonda(tab ?? ''),
      grupos: [...grupos].sort(([a], [b]) => Number(b.split('-')[0]) - Number(a.split('-')[0])).map(([balance, series]) => ({ balance, series })),
    });
  }
  return rondas;
}

export async function datosLol(ahora) {
  limite = Date.now() + PLAZO_LOL;
  const ahoraSql = ahora.slice(0, 19).replace('T', ' ');
  const anio = Number(ahora.slice(0, 4));
  // 1) Los torneos principales de este año, el anterior y el siguiente (sin clasificatorias ni promociones).
  const torneos = await cargo({
    tables: 'Tournaments',
    fields: 'OverviewPage,League,DateStart,Date',
    where: `League IN (${lista(LIGAS_LOL.flatMap((l) => l.ligas))}) AND Year IN (${anio - 1},${anio},${anio + 1}) AND TournamentLevel='Primary' AND OverviewPage NOT LIKE '%Regional%' AND OverviewPage NOT LIKE '%Promotion%' AND OverviewPage NOT LIKE '%Qualifier%'`,
    order_by: 'DateStart DESC',
    limit: '150',
  });
  const nombres = new Set();
  const salida = [];
  for (const liga of LIGAS_LOL) {
    const suyos = torneos.filter((t) => liga.ligas.includes(t.League));
    const paginas = suyos.map((t) => t.OverviewPage);
    if (!paginas.length) throw new Error(`sin torneos de ${liga.slug}`);
    const campos = 'Team1,Team2,Winner,Team1Score,Team2Score,DateTime_UTC,BestOf,OverviewPage,Tab,MatchId';
    // 2) Las 30 últimas series jugadas y 3) las 30 siguientes con los dos equipos decididos.
    const jugadas = await cargo({ tables: 'MatchSchedule', fields: campos, where: `OverviewPage IN (${lista(paginas)}) AND Winner IN ('1','2') AND DateTime_UTC <= '${ahoraSql}'`, order_by: 'DateTime_UTC DESC', limit: '30' });
    const futuras = await cargo({ tables: 'MatchSchedule', fields: campos, where: `OverviewPage IN (${lista(paginas)}) AND DateTime_UTC > '${ahoraSql}' AND Team1 <> 'TBD' AND Team2 <> 'TBD' AND Team1 <> '' AND Team2 <> ''`, order_by: 'DateTime_UTC ASC', limit: '30' });
    // 4) La clasificación del último torneo de la liga que la tenga (la fase regular o la de grupos).
    const tabla = await cargo({ tables: 'Standings', fields: 'OverviewPage,Team,N,Place,WinSeries,LossSeries,WinGames,LossGames', where: `OverviewPage IN (${lista(paginas)})`, limit: '500' });
    const conTabla = suyos.find((t) => tabla.some((f) => f.OverviewPage === t.OverviewPage));

    const partidos = [...jugadas, ...futuras].map((m) => {
      const final = m.Winner === '1' || m.Winner === '2';
      const torneo = nombreTorneo(m.OverviewPage);
      nombres.add(m.Team1);
      nombres.add(m.Team2);
      return {
        id: `lol:${m.MatchId || `${m.OverviewPage}|${m['DateTime UTC']}|${m.Team1}|${m.Team2}`}`,
        liga: liga.slug,
        inicio: iso(m['DateTime UTC']),
        estado: final ? 'final' : 'programado',
        detalle: final ? `Final · ${num(m.BestOf) ? `Bo${num(m.BestOf)}` : 'serie'}` : null,
        local: { equipo: idEquipo(m.Team1), marcador: final ? num(m.Team1Score) ?? 0 : null },
        visitante: { equipo: idEquipo(m.Team2), marcador: final ? num(m.Team2Score) ?? 0 : null },
        jornada: num((m.Tab ?? '').match(/^(?:Week|Day|Round)\s+(\d+)/i)?.[1]),
        sede: m.Tab ? `${torneo} · ${m.Tab}` : torneo,
        ...(final ? { importancia: importancia(m, torneo) } : {}),
      };
    });
    partidos.sort((a, b) => a.inicio.localeCompare(b.inicio));
    // Grupos: dos equipos están en el mismo si se han enfrentado en ese torneo (la LCK y la LPL juegan en grupos;
    // en el Mundial, el suizo los conecta a todos y queda uno). Solo se pregunta si hay posiciones repetidas.
    const grupos = [];
    if (conTabla) {
      const suyas = tabla.filter((x) => x.OverviewPage === conTabla.OverviewPage && x.Team);
      const filaDe = (f) => {
        nombres.add(f.Team);
        const [v, d, pg, pp] = [f.WinSeries, f.LossSeries, f.WinGames, f.LossGames].map((x) => num(x) ?? 0);
        return { pos: num(f.Place) ?? 0, equipo: idEquipo(f.Team), valores: { v, d, pg, pp, dif: `${pg - pp > 0 ? '+' : ''}${pg - pp}` }, zona: '' };
      };
      const repetidas = new Set(suyas.map((f) => f.Place)).size < suyas.length;
      const padre = new Map(suyas.map((f) => [f.Team, f.Team]));
      const raiz = (x) => (padre.get(x) === x ? x : raiz(padre.get(x)));
      if (repetidas) {
        const cruces = await cargo({ tables: 'MatchSchedule', fields: 'Team1,Team2', where: `OverviewPage IN (${lista([conTabla.OverviewPage])})`, limit: '500' });
        for (const c of cruces) if (padre.has(c.Team1) && padre.has(c.Team2)) padre.set(raiz(c.Team1), raiz(c.Team2));
      } else {
        for (const f of suyas) padre.set(f.Team, suyas[0].Team);
      }
      const porRaiz = new Map();
      for (const f of suyas) porRaiz.set(raiz(f.Team), [...(porRaiz.get(raiz(f.Team)) ?? []), filaDe(f)]);
      for (const g of porRaiz.values()) grupos.push(g.sort((x, y) => x.pos - y.pos));
      // El grupo con el mejor equipo, primero (A); a igualdad, el más grande.
      grupos.sort((x, y) => x[0].pos - y[0].pos || y.length - x.length);
    }
    const filas = grupos.flat();
    // El formato: el Mundial juega una fase suiza (se clasifica con 3 victorias, se cae con 3 derrotas) y luego un
    // cuadro de eliminación; las ligas, una temporada regular y sus playoffs. El campeón es el de los playoffs, no
    // el primero de la tabla: las posiciones finales salen del cuadro.
    let formato = null;
    let playoffs = null;
    let suizo = null;
    if (conTabla) {
      const campos = 'Team1,Team2,Winner,Team1Score,Team2Score,DateTime_UTC,BestOf,Tab,N_TabInPage,N_MatchInTab';
      const esSuizo = liga.slug === 'lolint' && filas.length > 0 && filas.every((f) => f.valores.v === 3 || f.valores.d === 3);
      if (esSuizo) {
        formato = 'suizo';
        const todo = await cargo({ tables: 'MatchSchedule', fields: campos, where: `OverviewPage = '${conTabla.OverviewPage.replace(/'/g, "\\'")}'`, limit: '100' });
        const eliminatoria = (m) => /^(Quarter|Semi|Finals?$)/i.test(m.Tab ?? '');
        suizo = rondasSuizas(todo.filter((m) => !eliminatoria(m)));
        const bracket = todo.filter(eliminatoria);
        if (bracket.length) playoffs = cuadroPlayoffs(bracket, 'Playoffs');
      } else {
        formato = 'liga';
        // Los playoffs de esa temporada regular: el primer torneo de la liga con «Playoffs» (en la LPL, «Grand
        // Finals») que empieza después.
        const inicio = conTabla.DateStart ?? '';
        const pagina = suyos
          .filter((t) => /Playoffs|Grand Finals/i.test(t.OverviewPage) && (t.DateStart ?? '') >= inicio)
          .sort((a, b) => (a.DateStart ?? '').localeCompare(b.DateStart ?? ''))[0];
        if (pagina) {
          const todo = await cargo({ tables: 'MatchSchedule', fields: campos, where: `OverviewPage = '${pagina.OverviewPage.replace(/'/g, "\\'")}'`, limit: '100' });
          if (todo.length) playoffs = cuadroPlayoffs(todo, 'Playoffs');
        }
      }
      // Las zonas de la tabla: en el suizo, clasificados y eliminados; en las ligas, quién entró en playoffs.
      const enPlayoffs = new Set((playoffs?.rondas ?? []).flatMap((r) => r.series.flatMap((x) => [x.a.equipo, x.b.equipo])));
      for (const f of filas) f.zona = formato === 'suizo' ? (f.valores.v === 3 ? 'top' : 'rel') : enPlayoffs.has(f.equipo) ? 'top' : '';
    }
    // En el suizo, la tabla se parte en clasificados y eliminados (en vez de los grupos por cruces).
    if (formato === 'suizo') {
      grupos.length = 0;
      grupos.push(filas.filter((f) => f.zona === 'top'), filas.filter((f) => f.zona === 'rel'));
    }
    salida.push({
      slug: liga.slug,
      calendario: { liga: liga.slug, actualizadoEn: ahora, desde: partidos[0]?.inicio ?? ahora, hasta: partidos.at(-1)?.inicio ?? ahora, partidos },
      clasificacion: filas.length
        ? {
            liga: liga.slug,
            temporada: nombreTorneo(conTabla.OverviewPage),
            actualizadoEn: ahora,
            columnas: [
              { clave: 'v', etiqueta: 'V', titulo: 'Series ganadas' },
              { clave: 'd', etiqueta: 'D', titulo: 'Series perdidas' },
              { clave: 'pg', etiqueta: 'PG', titulo: 'Partidas ganadas' },
              { clave: 'pp', etiqueta: 'PP', titulo: 'Partidas perdidas' },
              { clave: 'dif', etiqueta: 'Dif', titulo: 'Diferencia de partidas' },
            ],
            grupos:
              formato === 'suizo'
                ? [{ nombre: 'Clasificados a playoffs', filas: grupos[0] }, { nombre: 'Eliminados', filas: grupos[1] }].filter((g) => g.filas.length)
                : grupos.length > 1
                  ? grupos.map((g, i) => ({ nombre: `Grupo ${'ABCDEFGH'[i]}`, filas: g }))
                  : [{ nombre: '', filas }],
            leyenda:
              formato === 'suizo'
                ? [{ zona: 'top', etiqueta: '3 victorias: a playoffs' }, { zona: 'rel', etiqueta: '3 derrotas: eliminado' }]
                : playoffs
                  ? [{ zona: 'top', etiqueta: 'Playoffs' }]
                  : [],
            formato,
            fase: formato === 'suizo' ? 'Fase suiza' : 'Temporada regular',
            suizo,
            playoffs,
          }
        : null,
      lideres: { liga: liga.slug, actualizadoEn: ahora, categorias: [] },
      noticias: { liga: liga.slug, actualizadoEn: ahora, noticias: [] },
    });
  }
  // 5) Los equipos: siglas y escudo («<equipo>logo square.png», y si no existe, el de su ficha).
  const todos = [...nombres].filter((n) => n && n !== 'TBD');
  const datos = new Map();
  for (let i = 0; i < todos.length; i += 40) {
    for (const t of await cargo({ tables: 'Teams', fields: 'Name,Short,Image', where: `Name IN (${lista(todos.slice(i, i + 40))})`, limit: '50' })) datos.set(t.Name, t);
  }
  const archivo = (n) => `File:${n}logo square.png`;
  const escudos = new Map();
  const titulos = todos.flatMap((n) => [archivo(n), datos.get(n)?.Image ? `File:${datos.get(n).Image}` : null]).filter(Boolean);
  for (let i = 0; i < titulos.length; i += 45) {
    const j = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '160', titles: titulos.slice(i, i + 45).join('|') });
    const normal = new Map((j.query?.normalized ?? []).map((x) => [x.to, x.from]));
    for (const p of Object.values(j.query?.pages ?? {})) {
      const url = p.imageinfo?.[0]?.thumburl;
      if (url) escudos.set(normal.get(p.title) ?? p.title, url);
    }
  }
  const ligasDe = new Map();
  for (const l of salida) {
    for (const p of l.calendario.partidos) for (const e of [p.local.equipo, p.visitante.equipo]) ligasDe.set(e, new Set([...(ligasDe.get(e) ?? []), l.slug]));
    for (const f of l.clasificacion?.grupos.flatMap((g) => g.filas) ?? []) ligasDe.set(f.equipo, new Set([...(ligasDe.get(f.equipo) ?? []), l.slug]));
  }
  // 6) Las plantillas: la convocatoria de cada equipo en su torneo más reciente de los nuestros (los cinco
  // puestos; sin entrenadores). Leaguepedia la da por torneo con el puesto de cada uno, sin dudas de quién juega.
  const ROLES = { Top: 'top', Jungle: 'jungla', Mid: 'mid', Bot: 'adc', Support: 'support' };
  const fechaDe = new Map(torneos.map((t) => [t.OverviewPage, t.DateStart ?? '']));
  const recientes = [...torneos].filter((t) => (t.DateStart ?? '') <= ahora.slice(0, 10)).sort((a, b) => (b.DateStart ?? '').localeCompare(a.DateStart ?? '')).slice(0, 14).map((t) => t.OverviewPage);
  const convocados = await cargo({ tables: 'TournamentPlayers', fields: 'OverviewPage,Team,Player,Role,Flag', where: `OverviewPage IN (${lista(recientes)}) AND Team IN (${lista(todos)}) AND Role IN ('Top','Jungle','Mid','Bot','Support')`, limit: '500' });
  const plantillas = new Map();
  const deTorneo = new Map();
  for (const j of convocados.sort((a, b) => (fechaDe.get(b.OverviewPage) ?? '').localeCompare(fechaDe.get(a.OverviewPage) ?? ''))) {
    // Solo el torneo más reciente de cada equipo (el primero que aparece, por la ordenación).
    if (deTorneo.has(j.Team) && deTorneo.get(j.Team) !== j.OverviewPage) continue;
    deTorneo.set(j.Team, j.OverviewPage);
    const nick = limpio(j.Player ?? '');
    if (!nick || plantillas.get(j.Team)?.some((x) => x.nick === nick)) continue;
    plantillas.set(j.Team, [...(plantillas.get(j.Team) ?? []), { nick, nombre: null, pais: PAISES[j.Flag] ?? (j.Flag || null), rol: ROLES[j.Role], suplente: false }]);
  }
  // 7) La temporada que viene, antes de que empiece: fichajes y salidas oficiales (RosterChanges) desde el último
  // torneo de cada equipo, y rumores abiertos (RosterRumors: los que Leaguepedia recoge de Sheep Esports, X…),
  // solo jugadores de los cinco puestos. Se pinta como plantilla provisional, con cada cambio marcado.
  const desde = new Map([...deTorneo].map(([eq, pag]) => [eq, fechaDe.get(pag) ?? '']));
  const minimo = [...desde.values()].filter(Boolean).sort()[0] ?? `${anio}-09-01`;
  const cambios = new Map(todos.map((n) => [n, { llegan: [], seVan: [] }]));
  const puesto = (r) => ROLES[(r ?? '').split(/[,;]/)[0].trim()] ?? null;
  for (let i = 0; i < todos.length; i += 40) {
    const oficiales = await cargo({ tables: 'RosterChanges', fields: 'Date_Sort,Player,Direction,Team,Role,Source', where: `Team IN (${lista(todos.slice(i, i + 40))}) AND Date_Sort >= '${minimo}' AND Role IN ('Top','Jungle','Mid','Bot','Support')`, order_by: 'Date_Sort ASC', limit: '500' });
    // El último movimiento de cada jugador con cada equipo manda (un «Join» y un «Leave» el mismo día es una renovación).
    const ultimo = new Map();
    for (const c of oficiales) {
      if ((c['Date Sort'] ?? '').slice(0, 10) < (desde.get(c.Team) ?? '')) continue;
      const clave = `${c.Team}|${limpio(c.Player)}`;
      const previo = ultimo.get(clave);
      if (previo && previo['Date Sort'] === c['Date Sort'] && previo.Direction !== c.Direction) ultimo.delete(clave);
      else ultimo.set(clave, c);
    }
    for (const c of ultimo.values()) {
      const lado = c.Direction === 'Join' ? 'llegan' : c.Direction === 'Leave' ? 'seVan' : null;
      if (!lado || !puesto(c.Role)) continue;
      cambios.get(c.Team)?.[lado].push({ nick: limpio(c.Player), rol: puesto(c.Role), estado: 'oficial', otro: null, fuente: null, fecha: (c['Date Sort'] ?? '').slice(0, 10) });
    }
  }
  const rumores = await cargo({
    tables: 'RosterRumors',
    fields: 'Date,Status,Player,TeamStart,TeamEnd,RoleEnd,RoleStart,SourceSite',
    where: `Date >= '${minimo}' AND IsOver = '0' AND NotHappening = '0' AND (TeamEnd IN (${lista(todos)}) OR TeamStart IN (${lista(todos)}))`,
    order_by: 'Date DESC',
    limit: '500',
  });
  for (const r of rumores) {
    const rol = puesto(r.RoleEnd) ?? puesto(r.RoleStart);
    if (!rol || r.TeamStart === r.TeamEnd) continue;
    const base = { nick: limpio(r.Player), rol, estado: 'rumor', fuente: r.SourceSite || null, fecha: r.Date };
    const llega = cambios.get(r.TeamEnd);
    if (llega && !llega.llegan.some((x) => x.nick === base.nick)) llega.llegan.push({ ...base, otro: r.TeamStart ? limpio(r.TeamStart) : null });
    const seVa = cambios.get(r.TeamStart);
    if (seVa && !seVa.seVan.some((x) => x.nick === base.nick)) seVa.seVan.push({ ...base, otro: r.TeamEnd ? limpio(r.TeamEnd) : null });
  }
  const orden = Object.values(ROLES);
  const equipos = todos.map((n) => {
    const t = datos.get(n);
    const corto = limpio(n);
    return {
      id: idEquipo(n),
      deporte: 'lol',
      nombre: corto,
      corto: corto.length > 14 && t?.Short ? t.Short : corto,
      abrev: t?.Short || corto.replace(/[^A-Z0-9]/g, '').slice(0, 4) || corto.slice(0, 3).toUpperCase(),
      escudo: escudos.get(archivo(n)) ?? (t?.Image ? escudos.get(`File:${t.Image}`) : null) ?? null,
      color: colorDe(corto),
      color2: '#ffffff',
      ligas: [...(ligasDe.get(idEquipo(n)) ?? [])],
      plantillaDe: deTorneo.has(n) ? nombreTorneo(deTorneo.get(n)) : null,
      cambios: cambios.get(n),
      plantilla: (plantillas.get(n) ?? []).sort((x, y) => Number(x.suplente) - Number(y.suplente) || orden.indexOf(x.rol) - orden.indexOf(y.rol) || x.nick.localeCompare(y.nick)),
    };
  });
  return { ligas: salida, equipos };
}
