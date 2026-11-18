import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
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

interface Jugador {
  n: string;
  p: string;
  e: string | null;
  l: string | null;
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
  imports: [Barra, Pie, PasoSemana],
  templateUrl: './fantasy-page.html',
})
export class FantasyPage {
  protected readonly sleeper = inject(SleeperService);
  private readonly reloj = inject(Reloj);
  protected readonly avatar = avatarSleeper;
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
  private puntosVistos = new Map<string, number>();
  protected partidoTexto(p: PartidoJugador | null): string {
    if (!p) return 'Sin partido';
    return `${p.enCasa ? 'vs' : '@'} ${p.rival} · ${p.texto}`;
  }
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
  protected readonly posiciones: PosicionFantasy[] = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  protected readonly formatos: { id: Formato; nombre: string }[] = [
    { id: 'ppr', nombre: 'PPR' },
    { id: 'half_ppr', nombre: 'Half' },
    { id: 'std', nombre: 'Estándar' },
  ];
  protected readonly semanasRanking = computed(() => Array.from({ length: this.semana() ?? 0 }, (_, i) => i + 1));
  /** Por defecto, la última semana terminada (la actual aún se juega). */
  protected readonly rkSemana = linkedSignal<number | null, number | null>({
    source: () => this.semana(),
    computation: (s) => (s ? Math.max(1, s - 1) : null),
  });
  protected readonly rkPos = signal<PosicionFantasy>('QB');
  protected readonly rkFormato = signal<Formato>('ppr');
  /** undefined mientras carga; null si falló. */
  protected readonly rkFilas = signal<FilaRanking[] | null | undefined>(undefined);

  constructor() {
    usarMarcaDeporte(() => 'nfl');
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

  protected irA(e: Event, id: string): void {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  protected conectar(e: Event): void {
    e.preventDefault();
    void this.sleeper.conectar(this.nombre());
  }
  protected leerNombre(e: Event): void {
    this.nombre.set((e.target as HTMLInputElement).value);
  }
  protected cambiarLiga(e: Event): void {
    void this.sleeper.elegirLiga((e.target as HTMLSelectElement).value);
  }

  protected jugador(id: string): Jugador {
    return this.jugadores()[id] ?? { n: id.length <= 3 ? `Defensa ${id}` : 'Jugador desconocido', p: id.length <= 3 ? 'DEF' : '?', e: id.length <= 3 ? id : null, l: null };
  }
  protected puntos(v: number | null): string {
    return v === null ? '–' : v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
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
