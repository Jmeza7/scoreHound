import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { inject, effect } from '@angular/core';
import { ligaPorSlug } from '../data/edicion';
import { Marcador } from '../shared/marcador';
import { TextoPipe } from '../shared/texto.pipe';
import { Resultados } from './resultados';
import { Clasificacion } from './clasificacion';
import { EnDirecto } from '../directo/en-directo';

type Vista = 'resultados' | 'clasificacion';

@Component({
  selector: 'sh-liga-page',
  imports: [RouterLink, Marcador, Resultados, Clasificacion, TextoPipe, EnDirecto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (datos(); as lg) {
      <header class="board cabecera" [attr.data-lg]="lg.slug">
        <div class="container">
          <h1 class="led">{{ lg.name }}</h1>
          <p class="periodo">{{ lg.kicker | texto }}</p>
          <p class="resumen">{{ lg.period | texto }}</p>
        </div>
      </header>

      <div class="container cuerpo">
        <sh-en-directo [liga]="lg.slug" />

        <nav class="vistas" aria-label="Contenido de {{ lg.name }}">
          <a [routerLink]="[]" [queryParams]="{ vista: null }" [attr.aria-current]="vistaActual() === 'resultados' ? 'page' : null">Resultados</a>
          <a [routerLink]="[]" [queryParams]="{ vista: 'clasificacion' }" [attr.aria-current]="vistaActual() === 'clasificacion' ? 'page' : null">Clasificación</a>
        </nav>

        @if (vistaActual() === 'resultados') {
          <section aria-labelledby="destacados">
            <h2 id="destacados">Lo más destacado</h2>
            @if (lg.featured.length) {
              <div class="tira" data-noswipe [style.--cols]="lg.featured.length === 4 ? 4 : 3">
                @for (p of lg.featured; track $index) {
                  <sh-marcador [partido]="p" [liga]="lg.slug" [indice]="$index" />
                }
              </div>
            } @else {
              <p class="vacio">Hoy no hay partidos destacados de {{ lg.name }}.</p>
            }
          </section>
          <section aria-labelledby="todos">
            <h2 id="todos">Todos los resultados</h2>
            <p class="nota-periodo">{{ lg.resultsNote | texto }}</p>
            <sh-resultados [liga]="lg" />
          </section>
        } @else {
          <section aria-labelledby="tabla">
            <h2 id="tabla">Así va la tabla</h2>
            <sh-clasificacion [liga]="lg" />
          </section>
        }
      </div>
    } @else {
      <div class="container cuerpo">
        <h1 class="perdida">Esta competición no está en la edición de hoy</h1>
        <p><a routerLink="/">Volver a Hoy</a></p>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .cabecera { padding-block: var(--space-xl) var(--space-lg); }
    h1 { font-size: var(--text-display); line-height: 1; letter-spacing: 0; }
    .periodo { margin-top: var(--space-sm); font-size: var(--text-sm); color: var(--color-board-muted); }
    .resumen { margin-top: var(--space-sm); font-size: var(--text-lead); line-height: 1.45; max-width: 46ch; }

    .cuerpo { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-xl); padding-block: var(--space-lg) var(--space-2xl); }
    .cuerpo > * { min-width: 0; }
    h2 { font-family: var(--font-body); font-size: var(--text-section); font-weight: 700; line-height: 1.15; margin-bottom: var(--space-md); }
    h2:has(+ .nota-periodo) { margin-bottom: var(--space-2xs); }
    .perdida { font-family: var(--font-body); font-size: var(--text-section); }
    .vacio { color: var(--color-muted); }
    .nota-periodo { font-size: var(--text-sm); color: var(--color-muted); margin-bottom: var(--space-md); }

    .vistas { display: inline-flex; justify-self: start; padding: var(--space-3xs); gap: var(--space-3xs); background: var(--color-paper-2); border-radius: var(--radius-control); }
    .vistas a {
      display: inline-flex; align-items: center; min-height: 44px; padding: 0 var(--space-md);
      border-radius: var(--radius-control); text-decoration: none; font-weight: 700; color: var(--color-ink-2);
      transition: background-color var(--dur-short) var(--ease-out), color var(--dur-short) var(--ease-out);
    }
    .vistas a:hover { color: var(--color-ink); background: var(--color-paper-3); }
    .vistas a[aria-current] { background: var(--color-ink); color: var(--color-paper); }
    .vistas a:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }

    /* Destacados: tira deslizable en el móvil, rejilla en escritorio. */
    .tira {
      display: grid; grid-auto-flow: column; grid-auto-columns: minmax(17rem, 84%);
      gap: var(--gap-columns); overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain;
      padding-bottom: var(--space-xs); margin-inline: calc(var(--gutter) * -1); padding-inline: var(--gutter);
      scroll-padding-inline: var(--gutter);
      scrollbar-width: thin;
      scrollbar-color: var(--color-rule) transparent;
    }
    .tira > * { scroll-snap-align: start; }
    @media (min-width: 60rem) {
      .tira { grid-auto-flow: row; grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr)); overflow: visible; margin-inline: 0; padding-inline: 0; }
    }
  `,
})
export class LigaPage {
  /** Parámetro de ruta /:liga y query param ?vista= (withComponentInputBinding). */
  readonly liga = input.required<string>();
  readonly vista = input<string>();

  protected readonly datos = computed(() => ligaPorSlug(this.liga()));
  protected readonly vistaActual = computed<Vista>(() => (this.vista() === 'clasificacion' ? 'clasificacion' : 'resultados'));

  constructor() {
    const title = inject(Title);
    effect(() => {
      const lg = this.datos();
      if (lg) title.setTitle(`${lg.name}, ${this.vistaActual() === 'clasificacion' ? 'clasificación' : 'resultados'} | scoreHound`);
    });
  }
}
