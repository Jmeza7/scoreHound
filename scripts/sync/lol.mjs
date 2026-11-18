// LoL Esports para scoreHound, con el mismo formato que las demás ligas (calendario, clasificación, equipos), para
// que la portada lo pinte igual que el fútbol o la NBA. Fuente: Leaguepedia (lol.fandom.com, wiki pública; datos
// CC BY-SA 3.0, citados en Créditos). Su API Cargo no pide clave. Nunca la API de lolesports.com: su clave es de su
// web, no nuestra. Se consulta con calma: unas 20 peticiones por sync, en serie, con 2,5 s entre una y otra y un
// User-Agent que dice quién es.
// Escudos: los de Leaguepedia («<equipo>logo square.png»), por dirección: la web los enlaza y los carga el navegador
// (su CDN pide una comprobación anti-bots a las descargas automáticas, y no se salta).
// Node 22, sin dependencias.

const API = 'https://lol.fandom.com/api.php';
const UA = { 'user-agent': 'scorehound-sync/1.0 (resultados para un grupo de amigos; no comercial)' };
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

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
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(30_000) });
    const j = r.ok ? await r.json().catch(() => null) : null;
    // Leaguepedia pide calma con un error «ratelimited»: se espera y se reintenta.
    if ((j?.error?.code === 'ratelimited' || /rate ?limit/i.test(j?.error?.info ?? '')) && intento < 4) {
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

export async function datosLol(ahora) {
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
            grupos: grupos.length > 1 ? grupos.map((g, i) => ({ nombre: `Grupo ${'ABCDEFGH'[i]}`, filas: g })) : [{ nombre: '', filas }],
            leyenda: [],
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
    };
  });
  return { ligas: salida, equipos };
}
