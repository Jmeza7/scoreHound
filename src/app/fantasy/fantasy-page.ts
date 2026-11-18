import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { FilaRanking, Formato, PosicionFantasy, RankingFantasyService } from '../datos/ranking-fantasy';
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
  protected hace(iso: string): string {
    return haceCuanto(iso, this.reloj.ahora());
  }
  /** Las lesiones de Sleeper, en corto y en español. */
  protected lesion(l: string | null): string | null {
    if (!l) return null;
    return ({ Questionable: 'Duda', Doubtful: 'Muy dudoso', Out: 'Baja', IR: 'Lesionado (IR)', PUP: 'PUP', Sus: 'Sancionado', NA: null } as Record<string, string | null>)[l] ?? l;
  }
}
