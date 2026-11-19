import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * El sabueso de scoreHound en los estados de espera y vacíos: «rastrea» (los ojos encendidos van de un lado a
 * otro y parpadean) mientras carga, y «duerme» (párpados cerrados y unas zetas) cuando no hay nada que enseñar.
 * Los ojos son los del logo. Con movimiento reducido, quieto.
 */
@Component({
  selector: 'sh-sabueso',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'sabueso', '[attr.data-modo]': 'modo()', role: 'status' },
  template: `
    <svg class="sabueso__ojos" viewBox="0 0 72 28" aria-hidden="true">
      @if (modo() === 'duerme') {
        <path class="sabueso__parpado" d="M6 15c5 5 15 5 20 0M46 15c5 5 15 5 20 0" />
        <text class="sabueso__z" x="64" y="8">z</text><text class="sabueso__z sabueso__z--2" x="69" y="3">z</text>
      } @else {
        <g class="sabueso__ojo"><path d="M4 14c6-8 18-9 24-1-6 6-18 7-24 1z" /><circle class="sabueso__pupila" cx="17" cy="13" r="3.4" /></g>
        <g class="sabueso__ojo"><path d="M68 14c-6-8-18-9-24-1 6 6 18 7 24 1z" /><circle class="sabueso__pupila" cx="55" cy="13" r="3.4" /></g>
      }
    </svg>
    <span class="sabueso__txt">{{ texto() }}</span>
  `,
})
export class Sabueso {
  readonly modo = input<'rastrea' | 'duerme'>('rastrea');
  readonly texto = input('Rastreando…');
}
