import { ChangeDetectionStrategy, Component, DOCUMENT, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatosStore } from '../datos/datos.store';
import { dia, hora } from '../datos/formato';
import { PartidoDetalleService } from '../datos/partido-detalle.service';
import { DetallePartido, EventoPartido, INFO_LIGA, Partido } from '../datos/tipos';
import { Sabueso } from './sabueso';

type Pestana = 'resumen' | 'equipos' | 'jugadores';

/**
 * El partido a fondo (en el <dialog> de la portada): marcador y parciales, la cronología (goles con su
 * asistente, tarjetas, cambios; en la NFL, las jugadas de anotación), las estadísticas de los dos equipos y las
 * de cada jugador. Los datos vienen de /api/partido; si el partido se está jugando, se refresca cada 30 s
 * mientras el panel está abierto y la pestaña visible.
 */
@Component({
  selector: 'sh-ficha-partido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Sabueso],
  templateUrl: './ficha-partido.html',
})
export class FichaPartido {
  protected readonly store = inject(DatosStore);
  private readonly servicio = inject(PartidoDetalleService);
  private readonly doc = inject(DOCUMENT);
  readonly partido = input.required<Partido>();
  readonly cerrar = output<void>();
  readonly verResumen = output<Partido>();

  protected readonly info = INFO_LIGA;
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly detalle = signal<DetallePartido | null | undefined>(undefined);
  protected readonly cargando = this.servicio.cargando;
  protected readonly pestana = signal<Pestana>('resumen');
  protected readonly ladoJugadores = signal<'local' | 'visitante'>('local');
  protected readonly pestanas: { id: Pestana; nombre: string }[] = [
    { id: 'resumen', nombre: 'Resumen' },
    { id: 'equipos', nombre: 'Estadísticas' },
    { id: 'jugadores', nombre: 'Jugadores' },
  ];

  /** El estado más fresco: el del detalle si ya llegó; si no, el del calendario o el directo. */
  protected readonly vivo = computed(() => (this.detalle()?.estado ?? this.partido().estado) === 'en_juego');
  protected readonly gruposJugadores = computed(() => this.detalle()?.jugadores?.[this.ladoJugadores()] ?? []);
  /** Las estadísticas de equipo con la proporción de cada lado, para las barras. */
  protected readonly barras = computed(() =>
    (this.detalle()?.equipo ?? []).map((x) => {
      const a = parseFloat(String(x.local ?? '').replace(',', '.'));
      const b = parseFloat(String(x.visitante ?? '').replace(',', '.'));
      const total = (Number.isFinite(a) ? a : 0) + (Number.isFinite(b) ? b : 0);
      return { ...x, pctLocal: total > 0 && Number.isFinite(a) ? (a / total) * 100 : 50 };
    }),
  );
  /** Las cabeceras de los parciales: «1», «2»… o «1.ª parte». */
  protected readonly parciales = computed(() => {
    const d = this.detalle();
    if (!d || !d.local.parciales.length) return [];
    return d.local.parciales.map((_, i) => (d.deporte === 'futbol' ? `${i + 1}.ª parte` : i < 4 ? `${i + 1}.º` : `Pró. ${i - 3}`));
  });

  constructor() {
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    const programa = () => {
      if (temporizador) clearTimeout(temporizador);
      temporizador = null;
      if (!this.vivo() || this.doc.visibilityState !== 'visible') return;
      temporizador = setTimeout(async () => {
        this.detalle.set(await this.servicio.cargar(this.partido(), true));
        programa();
      }, 30_000);
    };
    effect(() => {
      const p = this.partido();
      untracked(() => {
        this.detalle.set(undefined);
        this.pestana.set('resumen');
        void this.servicio.cargar(p).then((d) => {
          if (this.partido().id === p.id) {
            this.detalle.set(d);
            programa();
          }
        });
      });
    });
    const alCambiar = () => programa();
    this.doc.addEventListener('visibilitychange', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      if (temporizador) clearTimeout(temporizador);
      this.doc.removeEventListener('visibilitychange', alCambiar);
    });
  }

  protected nombre(id: string | null | undefined): string {
    return (id && this.store.equipo(id)?.nombre) || '?';
  }
  protected corto(id: string | null | undefined): string {
    return (id && this.store.equipo(id)?.corto) || '?';
  }
  protected escudo(id: string | null | undefined): string | null {
    return (id && this.store.equipo(id)?.escudo) || null;
  }
  protected lado(e: EventoPartido): 'local' | 'visitante' | null {
    const d = this.detalle();
    if (!d || !e.equipo) return null;
    return e.equipo === d.local.equipo ? 'local' : e.equipo === d.visitante.equipo ? 'visitante' : null;
  }
  protected teclas(e: KeyboardEvent): void {
    const i = this.pestanas.findIndex((p) => p.id === this.pestana());
    const j = e.key === 'ArrowRight' ? (i + 1) % 3 : e.key === 'ArrowLeft' ? (i + 2) % 3 : -1;
    if (j < 0) return;
    e.preventDefault();
    this.pestana.set(this.pestanas[j].id);
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }
  /** Un cero en una tabla de jugadores se ve más flojo que un dato (para que destaquen los goles, los TD…). */
  protected esCero(v: string | number | null): boolean {
    return v === 0 || v === '0' || v === '0-0' || v === null;
  }
}
