import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { DESPLAZAMIENTO, claveDia, tituloDia } from '../datos/agrupar';
import { Calendario, DiaConPartidos } from './calendario';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { dia, hora } from '../datos/formato';
import { FichaEquipo, INFO_LIGA, Partido, PartidoCopa } from '../datos/tipos';

type Pestana = 'competiciones' | 'jugadores' | 'plantilla' | 'partidos';
const PESTANAS: { id: Pestana; nombre: string }[] = [
  { id: 'competiciones', nombre: 'Competiciones' },
  { id: 'jugadores', nombre: 'Jugadores' },
  { id: 'plantilla', nombre: 'Plantilla' },
  { id: 'partidos', nombre: 'Partidos' },
];

/**
 * La ficha de un equipo (dentro del <dialog> de la portada): dónde va en cada competición, sus mejores
 * jugadores, la plantilla y sus partidos. La ficha de ESPN se pide al abrirla (public/data/equipos).
 */
@Component({
  selector: 'sh-ficha-equipo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Calendario],
  templateUrl: './ficha-equipo.html',
})
export class FichaEquipoPieza {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  readonly id = input.required<string>();
  readonly cerrar = output<void>();

  protected readonly info = INFO_LIGA;
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly pestanas = PESTANAS;
  protected readonly pestana = signal<Pestana>('competiciones');

  protected readonly equipo = computed(() => this.store.equipo(this.id()));
  /** La liga doméstica (de ella salen la plantilla y las cifras de la ficha). */
  protected readonly ligaDom = computed(() => this.equipo()?.ligas.find((l) => l !== 'champions') ?? null);
  protected readonly datos = computed(() => this.store.ficha(this.id()));
  protected readonly ficha = computed<FichaEquipo | null>(() => {
    const d = this.datos();
    return d && d !== 'cargando' ? d : null;
  });
  protected readonly posiciones = computed(() => this.store.posiciones(this.id()));
  protected readonly suyos = computed(() => this.store.todos().filter((p) => p.local.equipo === this.id() || p.visitante.equipo === this.id()));
  protected readonly recientes = computed(() => this.suyos().filter((p) => p.estado === 'final').sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 6));
  protected readonly siguientes = computed(() => this.suyos().filter((p) => p.estado === 'programado').sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 5));
  // ---------------------------------------------------------------- su calendario
  protected readonly desplazamiento = computed(() => DESPLAZAMIENTO[this.equipo()?.deporte ?? 'futbol']);
  private readonly porDia = computed(() => {
    const dep = this.equipo()?.deporte ?? 'futbol';
    const m = new Map<string, Partido[]>();
    for (const p of [...this.suyos()].sort((a, b) => a.inicio.localeCompare(b.inicio))) {
      const k = claveDia(p, dep);
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  });
  protected readonly diasCalendario = computed<DiaConPartidos[]>(() => [...this.porDia()].map(([clave, ps]) => ({ clave, n: ps.length, vivo: ps.some((p) => p.estado === 'en_juego') })));
  /** Primero, su próximo partido; si no tiene, el último que jugó. */
  protected readonly diaElegido = linkedSignal<string, string | null>({
    source: () => this.id(),
    computation: () => {
      const dep = this.equipo()?.deporte ?? 'futbol';
      const p = this.siguientes()[0] ?? this.recientes()[0];
      return p ? claveDia(p, dep) : null;
    },
  });
  protected readonly partidosDelDia = computed(() => {
    const d = this.diaElegido();
    return (d ? this.porDia().get(d) : null) ?? [];
  });
  protected tituloDia(k: string): string {
    return tituloDia(k, this.equipo()?.deporte ?? 'futbol');
  }

  /** La plantilla por líneas, en el orden en que llegan (porteros, defensas… / ataque, defensa…). */
  protected readonly lineas = computed(() => {
    const m = new Map<string, FichaEquipo['plantilla']>();
    for (const j of this.ficha()?.plantilla ?? []) m.set(j.grupo, [...(m.get(j.grupo) ?? []), j]);
    return [...m].map(([nombre, jugadores]) => ({ nombre, jugadores }));
  });

  protected elegir(p: Pestana): void {
    this.pestana.set(p);
  }
  protected teclas(e: KeyboardEvent): void {
    const i = PESTANAS.findIndex((p) => p.id === this.pestana());
    const j = e.key === 'ArrowRight' ? (i + 1) % PESTANAS.length : e.key === 'ArrowLeft' ? (i - 1 + PESTANAS.length) % PESTANAS.length : -1;
    if (j < 0) return;
    e.preventDefault();
    this.pestana.set(PESTANAS[j].id);
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }

  // ---------------------------------------------------------------- textos
  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected resultado(p: Partido): 'v' | 'e' | 'd' {
    const yo = p.local.equipo === this.id() ? p.local.marcador : p.visitante.marcador;
    const el = p.local.equipo === this.id() ? p.visitante.marcador : p.local.marcador;
    return (yo ?? 0) > (el ?? 0) ? 'v' : (yo ?? 0) < (el ?? 0) ? 'd' : 'e';
  }
  /** Lo que cuenta de una fila: puntos en fútbol, victorias y derrotas en NBA y NFL. */
  protected cifras(valores: Record<string, string | number>): string {
    if (valores['pts'] !== undefined) return `${valores['pts']} puntos, ${valores['pj'] ?? '?'} jugados`;
    // LoL: series ganadas y perdidas, y las partidas.
    if (valores['pg'] !== undefined) return `${valores['v']}-${valores['d']} en series, ${valores['pg']}-${valores['pp']} en partidas`;
    const e = valores['e'] ? `-${valores['e']}` : '';
    return `${valores['v']}-${valores['d']}${e} (${valores['pct']})`;
  }
  protected estadoCopa(c: FichaEquipo['copas'][number]): string {
    const jugados = c.partidos.filter((p) => p.terminado);
    const ult = jugados.at(-1);
    const sig = c.partidos.find((p) => !p.terminado);
    if (c.estado === 'campeon') return 'Campeón';
    if (c.estado === 'eliminado') return `Eliminado${ult?.ronda ? ` en ${this.minus(ult.ronda)}` : ''}`;
    if (sig) return `Sigue vivo: ${sig.ronda ? this.minus(sig.ronda) + ' ' : ''}contra ${sig.rival}, ${dia(sig.fecha)}`;
    if (ult) return `Pasó ${ult.ronda ? this.minus(ult.ronda) : 'su último partido'}`;
    return 'Aún no ha jugado esta temporada';
  }
  protected marcadorCopa(p: PartidoCopa): string {
    if (!p.terminado || !p.marcador) return `${dia(p.fecha)}, ${hora(p.fecha)}`;
    const pen = p.penaltis === 'gana' ? ', gana en los penaltis' : p.penaltis === 'pierde' ? ', pierde en los penaltis' : p.penaltis ? ', penaltis' : '';
    return `${p.marcador[0]}-${p.marcador[1]}${pen}`;
  }
  private minus(t: string): string {
    return t.charAt(0).toLowerCase() + t.slice(1);
  }
}
