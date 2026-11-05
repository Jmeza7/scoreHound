import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Destacado } from '../data/models';
import { resultado } from '../data/edicion';
import { TextoPipe } from './texto.pipe';

/** El marcador LED de dos líneas: local arriba, visitante abajo, el perdedor atenuado. */
@Component({
  selector: 'sh-marcador',
  imports: [TextoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'board marcador', '[attr.data-lg]': 'liga()', '[style.--i]': 'indice()' },
  template: `
    <p class="filas">
      <span class="fila" [class.atenuada]="gana() === 'visitante'">
        <span class="equipo">{{ partido().home }}</span>
        <span class="led">{{ partido().hs }}</span>
      </span>
      <span class="fila" [class.atenuada]="gana() === 'local'">
        <span class="equipo">{{ partido().away }}</span>
        <span class="led">{{ partido().as }}</span>
      </span>
    </p>
    @if (conNota() && partido().note) {
      <p class="nota">{{ partido().note | texto }}</p>
    }
    <p class="pie">
      <a
        class="video"
        [class.busqueda]="partido().videoKind !== 'oficial'"
        [href]="partido().video"
        target="_blank"
        rel="noopener"
      >
        @if (partido().videoKind === 'oficial') {
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 2.8v10.4L13 8z" fill="currentColor" /></svg>
          Ver highlights
        } @else {
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="6.8" cy="6.8" r="4.3" fill="none" stroke="currentColor" stroke-width="1.8" />
            <path d="M10.2 10.2 14 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
          Buscar highlights
        }
        <span class="visually-hidden">de {{ partido().home }} contra {{ partido().away }}, se abre en una pestaña nueva</span>
      </a>
      <time>{{ partido().label }}</time>
    </p>
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      align-content: start;
      gap: var(--space-sm);
      padding: var(--space-md);
      border-radius: var(--radius-card);
      min-width: 0;
    }
    .filas { display: grid; gap: var(--space-2xs); margin: 0; }
    .fila {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-sm);
      min-height: 44px;
    }
    .equipo { font-weight: 700; font-size: var(--text-lg); line-height: 1.2; overflow-wrap: break-word; min-width: 0; }
    .led { font-size: var(--led-xl); text-align: right; }
    .atenuada .equipo { color: var(--color-board-muted); font-weight: var(--weight-body); }
    .atenuada .led { color: color-mix(in oklab, var(--led) 58%, var(--color-board)); }
    .nota { color: var(--color-board-ink); font-size: var(--text-md); line-height: 1.45; max-width: 52ch; }
    .pie { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-sm); margin: 0; }
    time { color: var(--color-board-muted); font-size: var(--text-sm); }

    /* La única revelación: los dígitos se encienden al entrar en la pestaña. */
    @media (prefers-reduced-motion: no-preference) {
      .led { animation: encender 520ms var(--ease-out) both; animation-delay: calc(var(--i, 0) * 50ms); }
    }
    @keyframes encender { from { opacity: 0.12; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .led { animation: none; } }
  `,
})
export class Marcador {
  readonly partido = input.required<Destacado>();
  readonly liga = input.required<string>();
  readonly conNota = input(true);
  readonly indice = input(0);
  protected readonly gana = computed(() => resultado(this.partido()));
}
