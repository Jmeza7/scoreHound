import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { fotoJugador, logoNfl } from '../datos/nfl-imagenes';

/**
 * La cara de un jugador de fantasy: su retrato de ESPN; en las defensas (o si ESPN no lo tiene), el escudo de su
 * equipo; y si tampoco, su inicial. La posición va en una chapa en la esquina.
 */
@Component({
  selector: 'sh-cara',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cara', '[class.cara--escudo]': '!foto()', '[attr.data-pos]': 'pos()' },
  template: `
    @if (src(); as s) {
      <img [src]="s" alt="" loading="lazy" decoding="async" (error)="fallos.update((n) => n + 1)" />
    } @else {
      <span class="cara__inicial" aria-hidden="true">{{ iniciales() }}</span>
    }
    @if (pos()) { <span class="cara__pos">{{ pos() }}</span> }
  `,
})
export class CaraJugador {
  readonly espn = input<string | null | undefined>(null);
  readonly equipo = input<string | null | undefined>(null);
  readonly pos = input<string | null>(null);
  readonly nombre = input('');
  /** Cuántas imágenes han fallado: primero la foto, luego el escudo, y al final la inicial. */
  protected readonly fallos = signal(0);
  private readonly fuentes = computed(() => [fotoJugador(this.espn()), logoNfl(this.equipo())].filter((x): x is string => !!x));
  protected readonly src = computed(() => this.fuentes()[this.fallos()] ?? null);
  /** «Amon-Ra St. Brown» → «AB»: nombre y último apellido, sin sufijos (Jr., III…). */
  protected readonly iniciales = computed(() => {
    const p = this.nombre().split(' ').filter((w) => w && !/^(jr|sr|ii|iii|iv|v)\.?$/i.test(w));
    return ((p[0]?.charAt(0) ?? '') + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  });
  protected readonly foto = computed(() => this.src() !== null && this.src() === fotoJugador(this.espn()));
}
