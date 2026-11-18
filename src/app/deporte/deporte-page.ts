import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { dia, hora } from '../datos/formato';
import { DEPORTES, Deporte, INFO_LIGA, LigaSlug } from '../datos/tipos';
import { AvisoDatos } from '../piezas/aviso-datos';
import { usarMarcaDeporte } from '../piezas/marca-deporte';
import { usarMomentos } from '../piezas/momentos';
import { GrupoPartidos, Partidos } from '../piezas/partidos';
import { Ranking } from '../piezas/ranking';

const FOTO: Record<Deporte, { src: string; alt: string; pos: string }> = {
  futbol: { src: 'img/fotos/bernabeu.jpg', alt: 'El Santiago Bernabéu iluminado de noche', pos: '50% 50%' },
  nba: { src: 'img/fotos/nba-raptors-phoenix.jpg', alt: 'Salto inicial de un Suns contra Raptors en Phoenix', pos: '50% 40%' },
  nfl: { src: 'img/fotos/nfl-princeton-noche.jpg', alt: 'Partido nocturno en el estadio de Princeton', pos: '50% 55%' },
};

const LEAD: Record<Deporte, string> = {
  futbol: 'LaLiga, Premier League, Championship y Champions League: resultados con cada gol, la clasificación y lo que viene esta semana.',
  nba: 'Los partidos de la noche ya están cuando te levantas: resultados con el máximo anotador, la clasificación por conferencia y lo que viene.',
  nfl: 'La semana de la NFL en hora de Madrid: resultados con el mejor pasador de cada partido, la clasificación por división y lo que viene.',
};

@Component({
  selector: 'main[sh-deporte]',
  host: { id: 'top' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoDatos, Partidos, Ranking],
  templateUrl: './deporte-page.html',
})
export class DeportePage {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  /** Del data de la ruta (withComponentInputBinding). */
  readonly deporte = input.required<Deporte>();

  protected readonly info = INFO_LIGA;
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly datos = computed(() => DEPORTES[this.deporte()]);
  protected readonly foto = computed(() => FOTO[this.deporte()]);
  protected readonly lead = computed(() => LEAD[this.deporte()]);

  /** La competición elegida (en fútbol hay cuatro; en NBA y NFL, una). */
  protected readonly elegida = signal<LigaSlug | null>(null);
  protected readonly liga = computed<LigaSlug>(() => {
    const e = this.elegida();
    return e && this.datos().ligas.includes(e) ? e : this.datos().ligas[0];
  });

  constructor() {
    usarMomentos(() => this.store.carga() === 'listo');
    usarMarcaDeporte(this.deporte);
    // Al cambiar de deporte se vuelve a la primera competición.
    effect(() => {
      this.deporte();
      this.elegida.set(null);
    });
  }

  protected readonly grupos = computed<GrupoPartidos[]>(() => {
    const l = this.liga();
    const vivos = this.store.enJuego(l);
    const ultimos = this.store.ultimos(l);
    const proximos = this.store.proximos(l);
    const g: GrupoPartidos[] = [];
    if (vivos.length) g.push({ id: 'vivo', pestana: 'Ver los de ahora', texto: `${vivos.length} en juego. El marcador se actualiza solo cada 30 segundos.`, partidos: vivos });
    g.push({ id: 'ultimos', pestana: 'Ver la última jornada', texto: `${ultimos.length} partidos, del más importante al menos. Tus favoritos, siempre primero.`, partidos: ultimos });
    g.push({ id: 'proximos', pestana: 'Ver lo que viene', texto: proximos.length ? `${proximos.length} partidos en los próximos siete días, en hora de Madrid.` : 'No hay partidos en los próximos siete días.', partidos: proximos });
    return g;
  });

  protected readonly clasificacion = computed(() => this.store.clasificaciones()[this.liga()] ?? null);
  protected readonly ranking = computed(() => this.store.ranking(this.deporte(), [this.liga()]));

  protected nombre(id: string): string {
    return this.store.equipo(id)?.nombre ?? '?';
  }

  protected teclas(e: KeyboardEvent): void {
    const ligas = this.datos().ligas;
    const i = ligas.indexOf(this.liga());
    const j = e.key === 'ArrowRight' ? (i + 1) % ligas.length : e.key === 'ArrowLeft' ? (i - 1 + ligas.length) % ligas.length : e.key === 'Home' ? 0 : e.key === 'End' ? ligas.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    this.elegida.set(ligas[j]);
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }
}
