import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Liga } from '../data/models';
import { TextoPipe } from '../shared/texto.pipe';

/** Todos los resultados del periodo, agrupados por día, sobre el panel del marcador. */
@Component({
  selector: 'sh-resultados',
  imports: [TextoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'board', '[attr.data-lg]': 'liga().slug' },
  template: `
    @for (dia of liga().results; track dia.day) {
      <section [attr.aria-labelledby]="'dia-' + $index">
        <h3 [id]="'dia-' + $index">{{ dia.day | texto }}</h3>
        <ul>
          @for (g of dia.games; track $index) {
            <li>
              <span class="local" [class.gana]="g.hs > g.as">{{ g.home }}</span>
              <span class="led" [attr.aria-label]="g.hs + ' a ' + g.as">{{ g.hs }}-{{ g.as }}</span>
              <span class="visitante" [class.gana]="g.as > g.hs">{{ g.away }}</span>
              @if (g.tag) {
                <span class="etiqueta">{{ g.tag }}</span>
              }
            </li>
          }
        </ul>
      </section>
    } @empty {
      <p class="vacio">Esta edición no trae resultados de {{ liga().name }}.</p>
    }
  `,
  styles: `
    :host { display: block; border-radius: var(--radius-card); padding-block: var(--space-xs); }
    /* En escritorio los días fluyen en dos columnas sin dejar huecos. */
    @media (min-width: 60rem) {
      :host { columns: 2; column-gap: var(--space-xl); padding-inline: var(--space-xs); }
    }
    /* Un día largo puede seguir en la segunda columna; nunca se corta una fila ni se queda un día sin partidos. */
    section { padding-block: var(--space-xs); }
    h3 { break-after: avoid; }
    li { break-inside: avoid; }
    h3 {
      font-family: var(--font-body);
      font-size: var(--text-sm);
      font-weight: 700;
      color: var(--color-board-muted);
      padding: var(--space-sm) var(--space-md) var(--space-xs);
    }
    ul { list-style: none; margin: 0; padding: 0; }
    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 5.5rem minmax(0, 1fr);
      align-items: center;
      gap: var(--space-xs);
      padding: var(--space-sm) var(--space-md);
      border-top: var(--rule-hair) solid var(--color-board-rule);
    }
    .local { text-align: right; }
    .local, .visitante { color: var(--color-board-muted); line-height: 1.25; overflow-wrap: break-word; min-width: 0; }
    .gana { color: var(--color-board-ink); font-weight: 700; }
    .led { font-size: var(--led-lg); text-align: center; white-space: nowrap; }
    .etiqueta { grid-column: 1 / -1; text-align: center; font-size: var(--text-xs); color: var(--color-board-muted); }
    .vacio { padding: var(--space-lg) var(--space-md); color: var(--color-board-muted); }
  `,
})
export class Resultados {
  readonly liga = input.required<Liga>();
}
