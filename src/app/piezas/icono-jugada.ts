import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TipoJugada } from '../datos/fantasy-en-vivo.service';

const NOMBRE: Record<TipoJugada, string> = {
  td: 'Touchdown',
  int: 'Intercepción',
  fumble: 'Balón perdido',
  defensa: 'Jugada de la defensa',
  fg: 'Pateo',
  recepcion: 'Recepción',
  carrera: 'Carrera',
  pase: 'Pase',
  otro: 'Puntos',
};

/** El icono de cada tipo de jugada de fantasy: un balón para el TD, los palos para el pateo… (trazos de 20 px). */
@Component({
  selector: 'sh-icono-jugada',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'icono-jugada', '[attr.data-tipo]': 'tipo()', role: 'img', '[attr.aria-label]': 'nombre[tipo()]' },
  template: `
    <svg viewBox="0 0 20 20" aria-hidden="true">
      @switch (tipo()) {
        @case ('td') { <ellipse cx="10" cy="10" rx="8" ry="4.8" transform="rotate(-35 10 10)" /><path d="M7 12.6l6-5.2M8.2 9.8l1.6 1.6M10.2 8.1l1.6 1.6" /> }
        @case ('int') { <path d="M10 2.5l6 2.4v4.6c0 3.9-2.6 6.6-6 8-3.4-1.4-6-4.1-6-8V4.9z" /><path d="M7.5 8l5 5M12.5 8l-5 5" /> }
        @case ('fumble') { <ellipse cx="9" cy="11" rx="6" ry="3.6" transform="rotate(-35 9 11)" /><path d="M15 2.5v2.5M17.5 5h-2.5M16.8 3.2l-1.6 1.6" /> }
        @case ('defensa') { <path d="M10 2.5l6 2.4v4.6c0 3.9-2.6 6.6-6 8-3.4-1.4-6-4.1-6-8V4.9z" /><path d="M7.5 10l2 2 3.5-4" /> }
        @case ('fg') { <path d="M10 18v-7M4 11h12M4 11V3M16 11V3" /> }
        @case ('recepcion') { <circle cx="10" cy="5" r="2.4" /><path d="M4 9v2.5a6 6 0 0 0 12 0V9" /> }
        @case ('carrera') { <path d="M4 10h10M11 6l4 4-4 4M2 6.5h3M2 13.5h3" /> }
        @case ('pase') { <path d="M3 16C5 8 10 4 17 4" /><path d="M13 2.5L17 4l-1.6 3.8" /> }
        @default { <path d="M10 4v12M4 10h12" /> }
      }
    </svg>
  `,
})
export class IconoJugada {
  readonly tipo = input.required<TipoJugada>();
  protected readonly nombre = NOMBRE;
}
