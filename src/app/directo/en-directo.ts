import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LIGAS } from '../data/edicion';
import { LigaSlug } from '../data/models';
import { DirectoService } from './directo.service';

/**
 * Panel «En directo»: solo aparece si hay partidos jugándose.
 * Sin `liga`, muestra todas las competiciones (portada); con `liga`, solo esa.
 */
@Component({
  selector: 'sh-en-directo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (grupos().length) {
      <section class="board directo" data-lg="hoy" aria-labelledby="en-directo">
        <h2 id="en-directo">
          <span class="senal" aria-hidden="true"></span>En directo
        </h2>
        <div class="grupos" aria-live="polite">
          @for (g of grupos(); track g.slug) {
            <div class="grupo" [attr.data-lg]="g.slug">
              @if (!liga()) {
                <h3>{{ g.nombre }}</h3>
              }
              <ul>
                @for (p of g.partidos; track p.id) {
                  <li [class.cambia]="cambiados().has(p.id)">
                    <span class="local" [class.gana]="p.gl > p.gv">{{ p.local }}</span>
                    <span class="led" [attr.aria-label]="p.gl + ' a ' + p.gv">{{ p.gl }}-{{ p.gv }}</span>
                    <span class="visitante" [class.gana]="p.gv > p.gl">{{ p.visitante }}</span>
                    <span class="reloj">{{ p.reloj }}</span>
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    :host:empty { display: none; }
    .directo { border-radius: var(--radius-card); padding: var(--space-sm) 0 var(--space-xs); }
    h2 {
      display: flex; align-items: center; gap: var(--space-xs);
      font-family: var(--font-body); font-size: var(--text-title); font-weight: 700;
      padding: var(--space-2xs) var(--space-md) var(--space-xs); color: var(--color-board-ink);
    }
    /* Señal de estado en vivo: un LED fijo, sin parpadeo. */
    .senal { width: 8px; height: 8px; border-radius: var(--radius-pill); background: var(--color-live); flex-shrink: 0; }
    .grupos { display: grid; }
    @media (min-width: 60rem) { .grupos { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: var(--space-xl); padding-inline: var(--space-xs); } }
    h3 { font-family: var(--font-body); font-size: var(--text-sm); font-weight: 700; color: var(--led); padding: var(--space-xs) var(--space-md) var(--space-2xs); }
    ul { list-style: none; margin: 0; padding: 0; }
    li {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 5.5rem minmax(0, 1fr);
      align-items: center;
      gap: var(--space-2xs) var(--space-xs);
      padding: var(--space-xs) var(--space-md);
      border-top: var(--rule-hair) solid var(--color-board-rule);
    }
    .local { text-align: right; }
    .local, .visitante { color: var(--color-board-muted); line-height: 1.25; overflow-wrap: break-word; min-width: 0; }
    .gana { color: var(--color-board-ink); font-weight: 700; }
    .led { font-size: var(--led-lg); text-align: center; white-space: nowrap; }
    .reloj { grid-column: 1 / -1; text-align: center; font-size: var(--text-xs); color: var(--color-board-muted); }

    /* Firma: cuando cambia un marcador, sus dígitos destellan una vez. */
    @media (prefers-reduced-motion: no-preference) {
      .cambia .led { animation: destello 1.4s var(--ease-out) 2; }
    }
    @keyframes destello { 0% { opacity: 1; } 25% { opacity: 0.15; } 100% { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .cambia .led { animation: none; text-decoration: underline; text-underline-offset: 0.2em; } }
  `,
})
export class EnDirecto {
  readonly liga = input<LigaSlug | undefined>();
  private readonly directo = inject(DirectoService);
  protected readonly cambiados = this.directo.cambiados;

  protected readonly grupos = computed(() => {
    const enJuego = this.directo.enJuego();
    const solo = this.liga();
    return LIGAS.filter((l) => (solo ? l.slug === solo : true))
      .map((l) => ({ slug: l.slug, nombre: l.name, partidos: enJuego[l.slug] ?? [] }))
      .filter((g) => g.partidos.length > 0);
  });
}
