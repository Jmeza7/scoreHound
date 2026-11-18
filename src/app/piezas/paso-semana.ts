import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * Elegir semana en poco sitio: ‹ Semana 8 › con un desplegable en medio. La semana actual lleva un punto y
 * la palabra «actual»; si se está viendo otra, aparece «Ir a la actual».
 */
@Component({
  selector: 'sh-paso-semana',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="paso" role="group" [attr.aria-label]="etiqueta()">
      <button type="button" class="paso__flecha" [disabled]="indice() <= 0" aria-label="Semana anterior" (click)="mover(-1)">
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" /></svg>
      </button>
      <label class="paso__centro" [class.paso__centro--actual]="elegida() === actual()">
        <span class="sr-only">Semana</span>
        <select [value]="elegida()" (change)="elegir.emit(+$any($event.target).value)">
          @for (n of semanas(); track n) { <option [value]="n">Semana {{ n }}{{ n === actual() ? ' · actual' : '' }}</option> }
        </select>
        <span class="paso__texto" aria-hidden="true">@if (elegida() === actual()) { <i></i> }Semana {{ elegida() }}<small>{{ elegida() === actual() ? 'actual' : 'terminada' }}</small></span>
      </label>
      <button type="button" class="paso__flecha" [disabled]="indice() >= semanas().length - 1" aria-label="Semana siguiente" (click)="mover(1)">
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg>
      </button>
      @if (actual() !== null && elegida() !== actual()) {
        <button type="button" class="paso__volver" (click)="elegir.emit(actual()!)">Ir a la actual</button>
      }
    </div>
  `,
})
export class PasoSemana {
  readonly semanas = input.required<number[]>();
  readonly elegida = input.required<number | null>();
  readonly actual = input<number | null>(null);
  readonly etiqueta = input('Semana');
  readonly elegir = output<number>();
  protected readonly indice = computed(() => this.semanas().indexOf(this.elegida() ?? -1));
  protected mover(d: number): void {
    const n = this.semanas()[this.indice() + d];
    if (n !== undefined) this.elegir.emit(n);
  }
}
