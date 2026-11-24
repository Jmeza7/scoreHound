import { Injectable, computed, inject, signal } from '@angular/core';
import { DirectoService } from './directo.service';
import { FavoritosService } from './favoritos.service';
import {
  Calendario,
  Clasificacion,
  DEPORTES,
  Deporte,
  Equipo,
  EstadoDatos,
  FilaClasificacion,
  FichaEquipo,
  INFO_LIGA,
  LIGAS,
  LigaSlug,
  Lideres,
  Noticias,
  Partido,
  Bajas,
  Forma,
} from './tipos';

export type Carga = 'cargando' | 'listo' | 'error';

const DIA = 86_400_000;

/** Un jugador en un ranking de la jornada (goles, puntos o yardas), con el partido de donde sale. */
export interface JugadorRanking {
  nombre: string;
  valor: number;
  partido: Partido;
  foto: string | null;
  equipo: string | null;
}

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return (await r.json()) as T;
}

/**
 * Los datos de public/data (sync diario de ESPN) más el directo encima.
 * Todo son señales: la interfaz se recalcula sola cuando llega el directo o cambian los favoritos.
 */
@Injectable({ providedIn: 'root' })
export class DatosStore {
  private readonly directo = inject(DirectoService);
  private readonly favoritos = inject(FavoritosService);

  readonly carga = signal<Carga>('cargando');
  readonly estado = signal<EstadoDatos | null>(null);
  private readonly equiposPorId = signal<ReadonlyMap<string, Equipo>>(new Map());
  private readonly calendarios = signal<Partial<Record<LigaSlug, Calendario>>>({});
  readonly clasificaciones = signal<Partial<Record<LigaSlug, Clasificacion>>>({});
  /** Líderes de la temporada por liga (se cargan aparte: si faltan, la página funciona igual). */
  readonly lideres = signal<Partial<Record<LigaSlug, Lideres>>>({});
  /** Fotos de estadios de Commons por equipo (scripts/estadios.mjs). Extra: si falta, escudos y colores. */
  readonly estadios = signal<Record<string, { archivo: string; hd?: string; estadio: string; autor: string; licencia: string; enlace: string }>>({});
  /** Fotos de Commons de estrellas, entrenadores y destacados (scripts/caras.mjs), para variar el escenario. */
  readonly caras = signal<{
    personas: Record<string, { archivo: string; rol: 'jugador' | 'entrenador'; vertical: boolean; autor: string; licencia: string; enlace: string }>;
    equipos: Record<string, { estrella: string | null; entrenador: string | null }>;
  }>({ personas: {}, equipos: {} });
  /** Titulares de ESPN en español y AS por liga (extra: si faltan, la página funciona igual). */
  readonly noticias = signal<Partial<Record<LigaSlug, Noticias>>>({});
  /** Bajas y lesionados: solo la NBA y la NFL tienen (ESPN no da las del fútbol). */
  readonly bajas = signal<Partial<Record<LigaSlug, Bajas>>>({});
  /** Racha y forma de cada equipo (scripts/sync/forma.mjs); LoL no tiene archivo: la saca la web del calendario. */
  readonly forma = signal<Partial<Record<LigaSlug, Forma>>>({});

  constructor() {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    this.carga.set('cargando');
    try {
      const [estado, equipos, ...porLiga] = await Promise.all([
        json<EstadoDatos>('data/estado.json'),
        json<{ equipos: Equipo[] }>('data/equipos.json'),
        ...LIGAS.map((l) =>
          Promise.all([
            json<Calendario>(`data/ligas/${l}/calendario.json`).catch(() => null),
            json<Clasificacion>(`data/ligas/${l}/clasificacion.json`).catch(() => null),
          ]),
        ),
      ]);
      const cal: Partial<Record<LigaSlug, Calendario>> = {};
      const clas: Partial<Record<LigaSlug, Clasificacion>> = {};
      LIGAS.forEach((l, i) => {
        const [c, t] = porLiga[i];
        if (c) cal[l] = c;
        if (t) clas[l] = t;
      });
      this.estado.set(estado);
      this.equiposPorId.set(new Map(equipos.equipos.map((e) => [e.id, e])));
      this.calendarios.set(cal);
      this.clasificaciones.set(clas);
      this.carga.set('listo');
      this.directo.vigilar(() => this.todos());
      void this.cargarLideres();
    } catch {
      this.carga.set('error');
    }
  }

  private async cargarLideres(): Promise<void> {
    void json<Record<string, { archivo: string; hd?: string; estadio: string; autor: string; licencia: string; enlace: string }>>('img/estadios/estadios.json')
      .then((e) => this.estadios.set(e))
      .catch(() => undefined);
    void json<ReturnType<typeof this.caras>>('img/caras/caras.json')
      .then((c) => this.caras.set({ personas: c.personas ?? {}, equipos: c.equipos ?? {} }))
      .catch(() => undefined);
    this.lideres.set(await this.porLiga<Lideres>('lideres'));
    this.noticias.set(await this.porLiga<Noticias>('noticias'));
    const [nba, nfl] = await Promise.all((['nba', 'nfl'] as const).map((l) => json<Bajas>(`data/ligas/${l}/bajas.json`).catch(() => null)));
    this.bajas.set({ ...(nba ? { nba } : {}), ...(nfl ? { nfl } : {}) });
    const conForma = [...DEPORTES.futbol.ligas, ...DEPORTES.nba.ligas, ...DEPORTES.nfl.ligas];
    const formas = await Promise.all(conForma.map((l) => json<Forma>(`data/ligas/${l}/forma.json`).catch(() => null)));
    this.forma.set(Object.fromEntries(conForma.map((l, i) => [l, formas[i]]).filter(([, f]) => f)));
  }

  /** Un archivo extra por liga; el que falte, simplemente no está. */
  private async porLiga<T>(archivo: string): Promise<Partial<Record<LigaSlug, T>>> {
    const datos = await Promise.all(LIGAS.map((l) => json<T>(`data/ligas/${l}/${archivo}.json`).catch(() => null)));
    const out: Partial<Record<LigaSlug, T>> = {};
    LIGAS.forEach((l, i) => {
      if (datos[i]) out[l] = datos[i]!;
    });
    return out;
  }

  /** Fichas de equipo ya pedidas: undefined = sin pedir, null = no hay ficha, 'cargando' mientras llega. */
  private readonly fichas = signal<ReadonlyMap<string, FichaEquipo | null | 'cargando'>>(new Map());

  /** La ficha de un equipo; la primera vez la pide a public/data/equipos (y la guarda para la próxima). */
  ficha(id: string): FichaEquipo | null | 'cargando' {
    const f = this.fichas().get(id);
    if (f !== undefined) return f;
    queueMicrotask(() => void this.cargarFicha(id));
    return 'cargando';
  }

  private async cargarFicha(id: string): Promise<void> {
    if (this.fichas().has(id)) return;
    const pon = (v: FichaEquipo | null | 'cargando') => this.fichas.update((m) => new Map(m).set(id, v));
    // Los equipos de LoL no tienen ficha ampliada (su plantilla no sale de ESPN): se queda en lo básico, sin pedir nada.
    if (id.startsWith('lol:')) return pon(null);
    pon('cargando');
    pon(await json<FichaEquipo>(`data/equipos/${id.replace(':', '-')}.json`).catch(() => null));
  }

  /** La fila del equipo en cada clasificación donde aparece, con el nombre del grupo y la etiqueta de su zona. */
  posiciones(id: string): { liga: LigaSlug; grupo: string; fila: FilaClasificacion; clas: Clasificacion; zona: string | null }[] {
    const out = [];
    for (const l of LIGAS) {
      const c = this.clasificaciones()[l];
      for (const g of c?.grupos ?? []) {
        const fila = g.filas.find((f) => f.equipo === id);
        if (fila) out.push({ liga: l, grupo: g.nombre, fila, clas: c!, zona: c!.leyenda.find((z) => z.zona === fila.zona)?.etiqueta ?? null });
      }
    }
    return out;
  }

  /** Todos los equipos (para el buscador de la barra). */
  readonly listaEquipos = computed(() => [...this.equiposPorId().values()]);

  equipo(id: string | null | undefined): Equipo | undefined {
    return id ? this.equiposPorId().get(id) : undefined;
  }

  /** Todos los partidos de la ventana del sync, con el directo encima. */
  readonly todos = computed<Partido[]>(() => {
    const vivos = this.directo.porId();
    return Object.values(this.calendarios()).flatMap((c) => c!.partidos.map((p) => {
      const v = vivos.get(p.id);
      // La importancia (y sus motivos) es de partidos terminados: mientras se juega no se arrastra la del calendario.
      return v ? { ...p, ...v, importancia: v.estado === 'final' ? p.importancia : undefined } : p;
    }));
  });

  partidosDe(liga: LigaSlug): Partido[] {
    return this.todos().filter((p) => p.liga === liga);
  }

  /** Favoritos primero; luego la importancia; a igualdad, el más reciente. */
  readonly orden = computed(() => {
    const fav = this.favoritos.ids();
    const esFav = (p: Partido) => (fav.has(p.local.equipo) || fav.has(p.visitante.equipo) ? 1 : 0);
    return (a: Partido, b: Partido) =>
      esFav(b) - esFav(a) || (b.importancia?.puntos ?? 0) - (a.importancia?.puntos ?? 0) || b.inicio.localeCompare(a.inicio);
  });

  /** La última jornada de una liga: los terminados hasta 4 días antes del último partido jugado. */
  ultimos(liga: LigaSlug): Partido[] {
    // Un «final» con fecha futura es un error de la fuente: no cuenta como jornada.
    const finales = this.partidosDe(liga).filter((p) => p.estado === 'final' && Date.parse(p.inicio) <= Date.now());
    if (!finales.length) return [];
    const ultimo = Math.max(...finales.map((p) => Date.parse(p.inicio)));
    return finales.filter((p) => Date.parse(p.inicio) >= ultimo - 4 * DIA).sort(this.orden());
  }

  ultimosDeporte(dep: Deporte): Partido[] {
    return DEPORTES[dep].ligas.flatMap((l) => this.ultimos(l)).sort(this.orden());
  }

  enJuego(liga?: LigaSlug): Partido[] {
    return this.todos().filter((p) => p.estado === 'en_juego' && (!liga || p.liga === liga));
  }

  proximos(liga: LigaSlug, dias = 7): Partido[] {
    const ahora = Date.now();
    return this.partidosDe(liga)
      .filter((p) => p.estado === 'programado' && Date.parse(p.inicio) > ahora && Date.parse(p.inicio) < ahora + dias * DIA)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  }

  /** El partido más importante de cada liga en su última jornada (favoritos primero). */
  readonly destacados = computed(() =>
    LIGAS.map((l) => ({ liga: l, partido: this.ultimos(l)[0] })).filter((x): x is { liga: LigaSlug; partido: Partido } => !!x.partido),
  );

  /** Ranking de la jornada: goleadores (fútbol), anotadores (NBA) o pasadores (NFL). */
  ranking(dep: Deporte, ligas: LigaSlug[] = DEPORTES[dep].ligas): JugadorRanking[] {
    const partidos = ligas.flatMap((l) => this.ultimos(l));
    if (dep !== 'futbol') {
      return partidos
        .filter((p) => p.estrella)
        .map((p) => ({ nombre: p.estrella!.nombre, valor: p.estrella!.valor, partido: p, foto: p.estrella!.foto, equipo: p.estrella!.equipo }))
        .sort((a, b) => b.valor - a.valor);
    }
    const g = new Map<string, JugadorRanking>();
    for (const p of partidos) {
      for (const gol of p.goles ?? []) {
        if (gol.propia || !gol.jugador) continue;
        const v = g.get(gol.jugador) ?? { nombre: gol.jugador, valor: 0, partido: p, foto: null, equipo: gol.equipo };
        v.valor++;
        if (this.orden()(p, v.partido) < 0) v.partido = p;
        g.set(gol.jugador, v);
      }
    }
    return [...g.values()].sort((a, b) => b.valor - a.valor || this.orden()(a.partido, b.partido));
  }

  /**
   * Cómo movió la clasificación el último partido de cada equipo (clave `liga + equipo`): la tabla se recalcula sin ese
   * resultado y se comparan los puestos. `sube` > 0 es que subió. Solo partidos que la tabla ya cuenta (empezados 4 h
   * antes de que se generara). Los empates se ordenan por el puesto actual, así que es una aproximación honesta.
   */
  readonly movimientos = computed(() => {
    const out = new Map<string, { sube: number; pos: number; partido: string }>();
    for (const liga of LIGAS) {
      const c = this.clasificaciones()[liga];
      if (!c || INFO_LIGA[liga].deporte === 'lol') continue;
      const hasta = Date.parse(c.actualizadoEn) - 4 * 3_600_000;
      const ultimo = new Map<string, Partido>();
      for (const p of this.ultimos(liga)) {
        if (Date.parse(p.inicio) > hasta || p.local.marcador === null || p.visitante.marcador === null) continue;
        for (const e of [p.local.equipo, p.visitante.equipo]) if ((ultimo.get(e)?.inicio ?? '') < p.inicio) ultimo.set(e, p);
      }
      if (!ultimo.size) continue;
      const futbol = INFO_LIGA[liga].deporte === 'futbol';
      for (const g of c.grupos) {
        const antes = g.filas.map((f, ahora) => {
          const n = (k: string) => parseInt(String(f.valores[k] ?? 0), 10) || 0;
          let [v, e, d, pts, dg] = [n('v'), n('e'), n('d'), n('pts'), n('dg')];
          const p = ultimo.get(f.equipo);
          if (p) {
            const [mio, suyo] = p.local.equipo === f.equipo ? [p.local.marcador!, p.visitante.marcador!] : [p.visitante.marcador!, p.local.marcador!];
            if (mio > suyo) (v--, (pts -= 3));
            else if (mio < suyo) d--;
            else (e--, (pts -= 1));
            dg -= mio - suyo;
          }
          return { f, ahora, clave: futbol ? pts * 1000 + dg : (v + e / 2) / Math.max(1, v + e + d) };
        });
        antes.sort((a, b) => b.clave - a.clave || a.ahora - b.ahora);
        antes.forEach((x, i) => {
          const p = ultimo.get(x.f.equipo);
          if (p) out.set(liga + x.f.equipo, { sube: i - x.ahora, pos: x.f.pos, partido: p.id });
        });
      }
    }
    return out;
  });

  /** Cuándo se actualizó por última vez el dato más viejo que se está mostrando. */
  readonly actualizadoEn = computed(() => this.directo.actualizadoEn() ?? this.estado()?.generadoEn ?? null);

  /** Ligas cuyo último sync falló: se muestran con su último dato bueno y un aviso. */
  readonly ligasCaidas = computed(() =>
    LIGAS.filter((l) => this.estado()?.ligas[l]?.ok === false).map((l) => INFO_LIGA[l].nombre),
  );
}
