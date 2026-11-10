import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { LIGAS_RECIENTES, META } from '../data/edicion';
import { Marcador } from '../shared/marcador';
import { TextoPipe } from '../shared/texto.pipe';
import { EnDirecto } from '../directo/en-directo';

/** Portada: el titular del día y un marcador por competición; el detalle vive en cada pestaña. */
@Component({
  selector: 'sh-hoy-page',
  imports: [RouterLink, Marcador, TextoPipe, EnDirecto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="board cabecera" data-lg="hoy">
      <div class="container">
        <h1 class="visually-hidden">Hoy, {{ meta.dateLabel }}</h1>
        <p class="titular">{{ meta.headline | texto }}</p>
      </div>
    </header>

    <sh-en-directo class="container directo" />

    <div class="container rejilla">
      @for (lg of ligas; track lg.slug; let i = $index) {
        <section [attr.aria-labelledby]="'h-' + lg.slug">
          <div class="cabeza">
            <h2 [id]="'h-' + lg.slug">{{ lg.name }}</h2>
            <a [routerLink]="['/', lg.slug]">Ver todo<span class="visually-hidden"> de {{ lg.name }}</span></a>
          </div>
          @if (lg.featured[0]; as p) {
            <sh-marcador [partido]="p" [liga]="lg.slug" [conNota]="false" [indice]="i" />
          } @else {
            <p class="vacio">Sin partidos destacados en esta edición.</p>
          }
        </section>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .cabecera { padding-block: var(--space-xl); }
    .titular { font-size: clamp(1.375rem, 3.2vw, 2rem); line-height: 1.25; font-weight: 700; max-width: 34ch; text-wrap: balance; }
    .directo:has(section) { display: block; padding-top: var(--space-xl); }
    .rejilla { display: grid; gap: var(--space-xl) var(--gap-columns); padding-block: var(--space-xl) var(--space-2xl); }
    @media (min-width: 44rem) { .rejilla { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (min-width: 68rem) { .rejilla { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    section { display: grid; gap: var(--space-sm); align-content: start; min-width: 0; }
    .cabeza { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-sm); }
    h2 { font-family: var(--font-body); font-size: var(--text-xl); font-weight: 700; line-height: 1.1; }
    .cabeza a { font-size: var(--text-sm); font-weight: 700; color: var(--color-ink-2); text-underline-offset: 0.2em; white-space: nowrap; }
    .cabeza a:hover { color: var(--color-ink); }
    .vacio { color: var(--color-muted); padding-block: var(--space-md); border-top: var(--rule-hair) solid var(--color-rule); }
  `,
})
export class HoyPage {
  protected readonly meta = META;
  protected readonly ligas = LIGAS_RECIENTES;

  constructor() {
    inject(Title).setTitle(`Hoy, ${META.dateLabel} | scoreHound`);
  }
}
