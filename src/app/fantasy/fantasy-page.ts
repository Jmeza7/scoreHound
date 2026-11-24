import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { FilaRanking, Formato, PosicionFantasy, RankingFantasyService, lineaDe } from '../datos/ranking-fantasy';
import { FantasyEnVivoService } from '../datos/fantasy-en-vivo.service';
import { NflSemanaService, PartidoJugador, probabilidadVictoria } from '../datos/nfl-semana.service';
import { EquipoFantasy } from '../datos/sleeper.service';
import { PasoSemana } from '../piezas/paso-semana';
import { Reloj, haceCuanto } from '../datos/formato';
import { SleeperService, avatarSleeper } from '../datos/sleeper.service';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';
import { usarMarcaDeporte } from '../piezas/marca-deporte';
import { Cifra, puntosFantasy } from '../piezas/cifra';
import { CaraJugador } from '../piezas/cara-jugador';
import { IconoJugada } from '../piezas/icono-jugada';
import { Sabueso } from '../piezas/sabueso';
import { logoNfl } from '../datos/nfl-imagenes';
import { DatosStore } from '../datos/datos.store';

type Vista = 'liga' | 'directo' | 'tendencias' | 'noticias';
const VISTAS: { id: Vista; nombre: string }[] = [
  { id: 'liga', nombre: 'Mi liga' },
  { id: 'directo', nombre: 'En directo' },
  { id: 'tendencias', nombre: 'Tendencias' },
  { id: 'noticias', nombre: 'Noticias' },
];
/** El orden de las posiciones en el duelo por posición. */
const ORDEN_POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];

interface Jugador {
  n: string;
  p: string;
  e: string | null;
  l: string | null;
  /** Id de ESPN, para el retrato. */
  x?: string | null;
}
interface NoticiaFantasy {
  titulo: string;
  entradilla: string;
  enlace: string;
  imagen: string | null;
  fecha: string;
  premium: boolean;
}
interface Tendencias {
  temporada: string | null;
  semana: number | null;
  altas: { id: string; veces: number }[];
  bajas: { id: string; veces: number }[];
}

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: { accept: 'application/json' } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Fantasy football: tu cuenta de Sleeper (ligas, tu matchup de la semana, tu plantilla y la tabla),
 * los jugadores que más se fichan y se sueltan, y las noticias de fantasy de ESPN.
 */
@Component({
  selector: 'main[sh-fantasy]',
  host: { id: 'top', class: 'app fantasy' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Barra, Pie, PasoSemana, Cifra, CaraJugador, IconoJugada, Sabueso],
  templateUrl: './fantasy-page.html',
})
export class FantasyPage {
  protected readonly sleeper = inject(SleeperService);
  private readonly reloj = inject(Reloj);
  protected readonly avatar = avatarSleeper;
  /** El menú de tus ligas, bajo el título. */
  protected readonly menuLigas = signal(false);
  protected abrirLiga(id: string): void {
    this.menuLigas.set(false);
    if (id !== this.sleeper.ligaId()) void this.sleeper.elegirLiga(id);
  }
  protected readonly jugadores = signal<Record<string, Jugador>>({});
  protected readonly noticias = signal<NoticiaFantasy[] | null>(null);
  protected readonly tendencias = signal<Tendencias | null>(null);
  protected readonly nombre = signal('');
  /** El equipo desplegado en la clasificación. */
  protected readonly abierto = signal<number | null>(null);
  protected alternar(id: number): void {
    this.abierto.update((a) => (a === id ? null : id));
  }

  protected readonly semana = computed(() => this.sleeper.nfl()?.display_week ?? this.tendencias()?.semana ?? null);

  // ---------------------------------------------------------------- las pestañas (?vista=)
  private readonly router = inject(Router);
  protected readonly vistas = VISTAS;
  private readonly vistaUrl = toSignal(inject(ActivatedRoute).queryParamMap.pipe(map((q) => q.get('vista'))), { initialValue: null });
  /** La de la URL; si no hay, «En directo» cuando hay partidos en juego y «Mi liga» si no. */
  protected readonly vista = computed<Vista>(() => {
    const v = this.vistaUrl();
    return VISTAS.some((x) => x.id === v) ? (v as Vista) : this.envivo.activo() ? 'directo' : 'liga';
  });
  protected readonly indiceVista = computed(() => VISTAS.findIndex((v) => v.id === this.vista()));
  protected cambiarVista(v: Vista): void {
    void this.router.navigate([], { queryParams: { vista: v }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  protected teclasVista(e: KeyboardEvent): void {
    const i = this.indiceVista();
    const j = e.key === 'ArrowRight' ? (i + 1) % VISTAS.length : e.key === 'ArrowLeft' ? (i + VISTAS.length - 1) % VISTAS.length : -1;
    if (j < 0) return;
    e.preventDefault();
    this.cambiarVista(VISTAS[j].id);
    queueMicrotask(() => document.getElementById(`fx-tab-${VISTAS[j].id}`)?.focus());
  }

  // ---------------------------------------------------------------- el matchup, uno a uno
  protected readonly nflSemana = inject(NflSemanaService);
  protected readonly envivo = inject(FantasyEnVivoService);
  /** Qué matchup se ve: el 0 es el mío; al cambiar de liga o de semana, vuelve al mío. */
  protected readonly verMatchup = linkedSignal<string, number>({
    source: () => `${this.sleeper.ligaId()}|${this.sleeper.semana()}`,
    computation: () => 0,
  });
  protected readonly matchup = computed(() => {
    const r = this.sleeper.resultados();
    return r.length ? r[Math.min(this.verMatchup(), r.length - 1)] : null;
  });
  protected moverMatchup(d: number): void {
    const n = this.sleeper.resultados().length;
    if (n) this.verMatchup.set((this.verMatchup() + d + n) % n);
  }
  /** Cada lado del matchup, con rival, cómo va su partido y la proyección de cada titular. */
  protected readonly lados = computed(() => {
    const m = this.matchup();
    const semana = this.sleeper.semana();
    if (!m || !semana) return null;
    const lado = (eq: EquipoFantasy | null) => {
      if (!eq) return null;
      const filas = eq.titulares.map((t) => {
        const j = this.jugador(t.id);
        const partido = this.nflSemana.partidoDe(j.e, semana);
        const proy = this.nflSemana.proyeccion(t.id, semana, this.sleeper.liga()?.scoring_settings);
        return { ...t, jugador: j, partido, proy, linea: this.lineaSemana(t.id, j.p, semana) };
      });
      const actual = eq.puntos ?? 0;
      const proyTotal = filas.reduce((x, f) => x + (f.proy ?? 0), 0);
      // Lo que falta: la proyección de cada uno por la parte de su partido que queda; su incertidumbre, a medida.
      const resto = filas.reduce((x, f) => x + (f.proy ?? 0) * (f.partido?.queda ?? (f.puntos ? 0 : 1)), 0);
      const varianza = filas.reduce((x, f) => x + Math.pow(0.55 * (f.proy ?? 0), 2) * (f.partido?.queda ?? (f.puntos ? 0 : 1)), 0);
      return { eq, filas, actual, proyTotal, resto, varianza };
    };
    const a = lado(m.a);
    const b = lado(m.b);
    const prob = a && b ? probabilidadVictoria(a, b) : null;
    return { a, b, prob, mio: m.mio };
  });
  /** El duelo por posición: lo que suma cada equipo en QB, RB, WR… con barras enfrentadas. */
  protected readonly duelo = computed(() => {
    const l = this.lados();
    if (!l?.a || !l.b) return [];
    const suma = (filas: { jugador: Jugador; puntos: number | null }[], pos: string) => filas.filter((f) => f.jugador.p === pos).reduce((x, f) => x + (f.puntos ?? 0), 0);
    const filas = ORDEN_POS.map((pos) => ({ pos, a: suma(l.a!.filas, pos), b: suma(l.b!.filas, pos) })).filter((f) => l.a!.filas.some((x) => x.jugador.p === f.pos) || l.b!.filas.some((x) => x.jugador.p === f.pos));
    const max = Math.max(1, ...filas.flatMap((f) => [f.a, f.b]));
    return filas.map((f) => ({ ...f, pa: (Math.max(0, f.a) / max) * 100, pb: (Math.max(0, f.b) / max) * 100, gana: f.a > f.b ? 'a' : f.b > f.a ? 'b' : null }));
  });
  /** Lo que lleva un jugador sobre su proyección, para su barrita (con tope en 100 %). */
  protected progreso(puntos: number | null, proy: number | null): number {
    if (!proy || proy <= 0) return puntos ? 100 : 0;
    return Math.max(0, Math.min(100, ((puntos ?? 0) / proy) * 100));
  }
  /** El donut de la probabilidad de victoria: la longitud del arco (r = 42). */
  protected logo(abrev: string | null | undefined): string | null {
    return logoNfl(abrev, 48);
  }

  /** Todo terminado: ya no hay porcentaje, hay resultado. */
  protected readonly terminado = computed(() => {
    const l = this.lados();
    if (!l) return false;
    return [l.a, l.b].every((x) => !x || x.filas.every((f) => f.partido?.estado === 'final' || (f.partido === null && this.sleeper.semana() !== this.semana())));
  });
  private lineaSemana(id: string, pos: string, semana: number): string | null {
    const st = this.nflSemana.stats(id, semana);
    if (!st || !Object.keys(st).length || !['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(pos)) return null;
    return lineaDe(pos as PosicionFantasy, st);
  }
  /** Puntos que acaban de cambiar (destellan un momento con su «+2,4»). */
  protected readonly destellos = signal<ReadonlyMap<string, number>>(new Map());
  /**
   * Cómo va el matchup: los totales de los dos equipos cada vez que el directo los cambia, desde que se abrió la
   * página (Sleeper no da el historial: se dibuja lo que se ha visto, nada inventado). Se vacía al cambiar de matchup.
   */
  protected readonly evolucion = signal<{ clave: string; puntos: { a: number; b: number }[] }>({ clave: '', puntos: [] });
  /** La gráfica de la evolución: dos líneas en un lienzo de 300 × 80, con el máximo arriba. */
  protected readonly grafica = computed(() => {
    const ps = this.evolucion().puntos;
    if (ps.length < 2) return null;
    const max = Math.max(1, ...ps.flatMap((p) => [p.a, p.b]));
    const x = (i: number) => (i / (ps.length - 1)) * 300;
    const y = (v: number) => 76 - (v / max) * 70;
    const linea = (k: 'a' | 'b') => ps.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[k]).toFixed(1)}`).join(' ');
    return { a: linea('a'), b: linea('b'), n: ps.length };
  });
  private puntosVistos = new Map<string, number>();
  protected partidoTexto(p: PartidoJugador | null, equipo?: string | null): string {
    if (!p) return equipo === null ? 'Sin equipo' : this.nflSemana.calendarioListo() ? 'Descansa esta semana' : 'Sin partido';
    return `${p.enCasa ? 'vs' : '@'} ${p.rival} · ${p.texto}`;
  }
  /** La chapa de cada jugador: si juega hoy o ya está jugando. */
  protected marca(p: PartidoJugador | null): string | null {
    return p?.estado === 'en_juego' ? 'En juego' : p?.hoy && p.estado === 'programado' ? 'Hoy' : null;
  }
  /** El partido de un suplente esta semana. */
  protected partidoDe(id: string): PartidoJugador | null {
    const semana = this.sleeper.semana();
    return semana ? this.nflSemana.partidoDe(this.jugador(id).e, semana) : null;
  }
  /** «Mis jugadores» solo con los que juegan hoy. */
  protected readonly soloHoy = signal(false);
  /** De un vistazo: cuántos de mis titulares juegan hoy, cuántos ya jugaron y cuántos descansan. */
  protected readonly resumenHoy = computed(() => {
    const fs = this.misJugadores();
    const n = (f: (p: PartidoJugador | null) => boolean) => fs.filter((x) => f(x.partido)).length;
    const hoy = n((p) => !!p?.hoy && p.estado !== 'final');
    const jugaron = n((p) => p?.estado === 'final');
    const descansan = this.nflSemana.calendarioListo() ? n((p) => !p) : 0;
    return [`Hoy juegan ${hoy} de ${fs.length}`, jugaron ? `${jugaron} ya ${jugaron === 1 ? 'jugó' : 'jugaron'}` : '', descansan ? `${descansan} ${descansan === 1 ? 'descansa' : 'descansan'}` : ''].filter(Boolean).join(' · ');
  });
  protected pct(x: number): string {
    return `${Math.round(x * 100)} %`;
  }
  /** Mis titulares de esta semana, para «Mis jugadores en directo». */
  protected readonly misJugadores = computed(() => {
    const semana = this.sleeper.semanaActual();
    if (!semana) return [];
    return this.sleeper.misTitularesActuales().map((t) => {
      const j = this.jugador(t.id);
      return { ...t, jugador: j, partido: this.nflSemana.partidoDe(j.e, semana), proy: this.nflSemana.proyeccion(t.id, semana, this.sleeper.liga()?.scoring_settings), linea: this.lineaSemana(t.id, j.p, semana) };
    });
  });

  // ---------------------------------------------------------------- los mejores de la semana
  protected readonly ranking = inject(RankingFantasyService);
  private readonly store = inject(DatosStore);
  protected readonly posiciones: PosicionFantasy[] = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  protected readonly formatos: { id: Formato; nombre: string }[] = [
    { id: 'ppr', nombre: 'PPR' },
    { id: 'half_ppr', nombre: 'Half' },
    { id: 'std', nombre: 'Estándar' },
  ];
  protected readonly semanasRanking = computed(() => Array.from({ length: this.semana() ?? 0 }, (_, i) => i + 1));
  /** Por defecto, la semana actual en cuanto termina su primer partido; antes, la anterior. */
  protected readonly rkSemana = linkedSignal<number | null>(() => {
    const s = this.semana();
    if (!s) return null;
    // Terminado, o empezado hace más de 4 h (los datos del sync pueden ir unas horas por detrás).
    const hace4h = Date.now() - 4 * 3_600_000;
    const empezada = this.store.todos().some((p) => p.liga === 'nfl' && p.jornada === s && (p.estado === 'final' || Date.parse(p.inicio) < hace4h));
    return empezada ? s : Math.max(1, s - 1);
  });
  protected readonly rkPos = signal<PosicionFantasy>('QB');
  protected readonly rkFormato = signal<Formato>('ppr');
  /** undefined mientras carga; null si falló. */
  protected readonly rkFilas = signal<FilaRanking[] | null | undefined>(undefined);
  /** El máximo de cada lista de tendencias, para el largo de sus barras. */
  protected readonly rkMax = computed(() => Math.max(1, ...(this.rkFilas() ?? []).map((x) => x.puntos ?? 0)));
  protected maxVeces(lista: { veces: number }[]): number {
    return Math.max(1, ...lista.slice(0, 10).map((x) => x.veces));
  }
  /** Noticias: seis y un «Ver más». */
  protected readonly noticiasVisibles = signal(6);

  constructor() {
    usarMarcaDeporte(() => 'nfl', 'menu'); // el acento de la NFL, con la música del menú de inicio
    void json<{ jugadores: Record<string, Jugador> }>('data/fantasy/jugadores.json').then((j) => this.jugadores.set(j?.jugadores ?? {}));
    void json<{ noticias: NoticiaFantasy[] }>('data/fantasy/noticias.json').then((j) => this.noticias.set(j?.noticias ?? []));
    void json<Tendencias>('data/fantasy/tendencias.json').then((j) => this.tendencias.set(j));
    // Proyecciones, estadísticas y calendario de los jugadores del matchup que se está viendo.
    effect(() => {
      const temporada = this.sleeper.nfl()?.season;
      const m = this.matchup();
      if (!temporada || !m) return;
      const ids = [...(m.a?.titulares ?? []), ...(m.b?.titulares ?? [])].map((t) => t.id);
      untracked(() => {
        this.nflSemana.cargarCalendario(temporada);
        this.nflSemana.cargarJugadores(ids, temporada);
      });
    });
    // La evolución del matchup: un punto nuevo cada vez que cambia alguno de los dos totales.
    effect(() => {
      const l = this.lados();
      const m = this.matchup();
      if (!l?.a || !l.b || !m) return;
      const clave = `${this.sleeper.ligaId()}|${this.sleeper.semana()}|${this.verMatchup()}`;
      const nuevo = { a: l.a.actual, b: l.b.actual };
      untracked(() => {
        const ev = this.evolucion();
        if (ev.clave !== clave) return this.evolucion.set({ clave, puntos: [nuevo] });
        const ult = ev.puntos.at(-1);
        if (ult && ult.a === nuevo.a && ult.b === nuevo.b) return;
        this.evolucion.set({ clave, puntos: [...ev.puntos, nuevo].slice(-120) });
      });
    });
    // Destello de los puntos que cambian con el directo.
    effect(() => {
      const l = this.lados();
      if (!l) return;
      const nuevos = new Map(untracked(this.destellos));
      let hay = false;
      for (const f of [...(l.a?.filas ?? []), ...(l.b?.filas ?? [])]) {
        const antes = this.puntosVistos.get(f.id);
        const ahora = f.puntos ?? 0;
        if (antes !== undefined && antes !== ahora) {
          nuevos.set(f.id, Math.round((ahora - antes) * 100) / 100);
          hay = true;
          setTimeout(() => this.destellos.update((m) => { const c = new Map(m); c.delete(f.id); return c; }), 4000);
        }
        this.puntosVistos.set(f.id, ahora);
      }
      if (hay) untracked(() => this.destellos.set(nuevos));
    });
    effect(() => {
      const temporada = this.tendencias()?.temporada ?? this.sleeper.nfl()?.season;
      const semana = this.rkSemana();
      const pos = this.rkPos();
      const formato = this.rkFormato();
      if (!temporada || !semana) return;
      this.rkFilas.set(undefined);
      void this.ranking.top(temporada, semana, pos, formato).then((f) => {
        if (semana === this.rkSemana() && pos === this.rkPos() && formato === this.rkFormato()) this.rkFilas.set(f);
      });
    });
  }

  protected conectar(e: Event): void {
    e.preventDefault();
    void this.sleeper.conectar(this.nombre());
  }
  protected leerNombre(e: Event): void {
    this.nombre.set((e.target as HTMLInputElement).value);
  }
  protected jugador(id: string): Jugador {
    return this.jugadores()[id] ?? { n: id.length <= 3 ? `Defensa ${id}` : 'Jugador desconocido', p: id.length <= 3 ? 'DEF' : '?', e: id.length <= 3 ? id : null, l: null };
  }
  /** Puntos con dos decimales, como Sleeper («23,08», «0,50»); las proyecciones, con uno. */
  protected puntos(v: number | null): string {
    return puntosFantasy(v);
  }
  protected proy(v: number | null): string {
    return puntosFantasy(v, 1);
  }
  protected horaDe(t: number): string {
    return new Date(t).toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  }
  protected hace(iso: string): string {
    return haceCuanto(iso, this.reloj.ahora());
  }
  /** Las lesiones de Sleeper, en corto y en español. */
  protected lesion(l: string | null): string | null {
    if (!l) return null;
    return ({ Questionable: 'Duda', Doubtful: 'Muy dudoso', Out: 'Baja', IR: 'Lesionado (IR)', PUP: 'PUP', Sus: 'Sancionado', NA: null } as Record<string, string | null>)[l] ?? l;
  }
}
