import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Liga, Zona } from '../data/models';
import { TextoPipe } from '../shared/texto.pipe';

/** Clasificación: una tabla por grupo, posición y equipo fijos, el resto con scroll dentro de la tabla. */
@Component({
  selector: 'sh-clasificacion',
  imports: [TextoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-lg]': 'liga().slug' },
  template: `
    @if (!liga().standings.groups.length) {
      <p class="vacio">Esta edición no trae la clasificación de {{ liga().name }}. Vuelve mañana a las 7:42.</p>
    } @else {
    <div class="grupos" [class.varios]="liga().standings.groups.length > 1">
      @for (grupo of liga().standings.groups; track grupo.name; let gi = $index) {
        <div class="tabla" role="region" tabindex="0" [attr.aria-labelledby]="'tabla-' + gi">
          <table>
            <caption [id]="'tabla-' + gi">{{ grupo.name || 'Clasificación de ' + liga().name }}</caption>
            <thead>
              <tr>
                <th scope="col" class="pos"><abbr title="Posición">Pos</abbr></th>
                <th scope="col" class="equipo">Equipo</th>
                @for (c of liga().standings.columns; track c) {
                  <th scope="col" class="num"><abbr [title]="titulo(c)">{{ c }}</abbr></th>
                }
              </tr>
            </thead>
            <tbody>
              @for (fila of grupo.rows; track fila.team) {
                <tr [attr.data-z]="fila.zone || null">
                  <td class="pos">
                    <span class="marca" [attr.data-z]="fila.zone" aria-hidden="true"></span>{{ fila.pos }}
                    @if (zona(fila.zone); as z) {
                      <span class="visually-hidden">, {{ z }}</span>
                    }
                  </td>
                  <th scope="row" class="equipo">{{ fila.team }}</th>
                  @for (v of fila.cells; track $index; let ultima = $last) {
                    <td class="num" [class.puntos]="ultima">{{ v }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
    <ul class="leyenda" aria-label="Zonas de la tabla">
      @for (l of liga().standings.legend; track l.zone) {
        <li><span class="marca" [attr.data-z]="l.zone" aria-hidden="true"></span>{{ l.label }}</li>
      }
    </ul>
    <p class="nota">{{ liga().standingsNote | texto }}</p>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--space-md); }
    .grupos { display: grid; gap: var(--space-xl); }
    @media (min-width: 60rem) { .grupos.varios { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: var(--space-xl); } }
    .tabla { overflow-x: auto; overscroll-behavior-x: contain; }
    /* Una sola tabla no se estira por todo el escritorio: equipo y puntos quedan cerca. */
    .grupos:not(.varios) .tabla { max-width: 44rem; }
    .vacio { color: var(--color-muted); }
    .tabla:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    caption { text-align: left; font-weight: 700; font-size: var(--text-title); padding-bottom: var(--space-xs); }
    th, td { padding: var(--space-xs) var(--space-xs); border-bottom: var(--rule-hair) solid var(--color-rule); white-space: nowrap; text-align: right; background: var(--color-paper); }
    thead th { font-size: var(--text-sm); font-weight: 700; color: var(--color-muted); border-bottom-color: var(--color-ink-2); }
    abbr { text-decoration: none; }
    .pos { position: sticky; left: 0; z-index: var(--z-raised); width: 3rem; min-width: 3rem; text-align: left; font-weight: 700; color: var(--color-ink-2); }
    .equipo { position: sticky; left: 3rem; z-index: var(--z-raised); text-align: left; font-weight: 700; white-space: normal; min-width: 7.5rem; }
    tbody .equipo { font-weight: var(--weight-body); }
    .num { min-width: 2rem; padding-inline: var(--space-2xs); }
    .num:last-child { padding-right: 0; }
    /* La última columna se enciende: dígitos LED, en tinta sobre papel claro y en el LED de la liga sobre oscuro. */
    .puntos { font-family: var(--font-display); font-weight: 900; font-size: var(--led-md); line-height: 1; color: var(--color-pts); }
    thead .num:last-child { color: var(--color-ink-2); }
    .marca { display: inline-block; width: 10px; height: 10px; margin-right: var(--space-xs); vertical-align: 0; border-radius: 1px; }
    .marca[data-z="top"] { background: var(--color-zone-top); }
    .marca[data-z="mid"] { background: linear-gradient(135deg, var(--color-zone-mid) 50%, transparent 50%); box-shadow: inset 0 0 0 1.5px var(--color-zone-mid); }
    .marca[data-z="conf"] { background: radial-gradient(circle, var(--color-zone-conf) 2px, transparent 2.5px); box-shadow: inset 0 0 0 1.5px var(--color-zone-conf); }
    .marca[data-z="rel"] { box-shadow: inset 0 0 0 1.5px var(--color-zone-rel); background: linear-gradient(45deg, transparent 42%, var(--color-zone-rel) 42% 58%, transparent 58%), linear-gradient(-45deg, transparent 42%, var(--color-zone-rel) 42% 58%, transparent 58%); }
    .leyenda { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-xs) var(--space-lg); font-size: var(--text-sm); color: var(--color-ink-2); }
    .leyenda li { display: inline-flex; align-items: center; }
    .nota { font-size: var(--text-sm); color: var(--color-muted); }
  `,
})
export class Clasificacion {
  readonly liga = input.required<Liga>();

  private readonly etiquetas = computed(() => new Map(this.liga().standings.legend.map((l) => [l.zone, l.label])));
  protected zona(z: Zona): string | undefined {
    return z ? this.etiquetas().get(z) : undefined;
  }

  protected titulo(c: string): string {
    const t: Record<string, string> = {
      PJ: 'Partidos jugados', V: 'Victorias', E: 'Empates', D: 'Derrotas', DG: 'Diferencia de goles',
      Pts: 'Puntos', '%': 'Porcentaje de victorias', Conf: 'Puesto en su conferencia',
    };
    return t[c] ?? c;
  }
}
