import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { SonidoService } from '../datos/sonido.service';

/**
 * El control de sonido: siempre a la vista en la barra. Al pulsarlo se abre un panel con «Silenciar» y el volumen
 * general (se cierra al tocar fuera o con Escape).
 */
@Component({
  selector: 'sh-boton-sonido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'volumen', '(document:pointerdown)': 'fuera($event)', '(keydown.escape)': 'cerrar(true)' },
  template: `
    <button type="button" class="sonido" #boton [attr.aria-expanded]="abierto()" aria-controls="volumen-panel" aria-label="Sonido y volumen" title="Sonido" (click)="abierto.set(!abierto())">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path class="sonido__altavoz" d="M3 7.5h3l4-3.5v12l-4-3.5H3z" />
        @if (!sonido.activo() || sonido.volumen() === 0) {
          <path d="M13.5 7.5l5 5M18.5 7.5l-5 5" />
        } @else if (sonido.volumen() < 0.5) {
          <path d="M13 7.2a4 4 0 0 1 0 5.6" />
        } @else {
          <path d="M13 7.2a4 4 0 0 1 0 5.6M15.4 5a7 7 0 0 1 0 10" />
        }
      </svg>
    </button>
    @if (abierto()) {
      <div class="volumen__panel" id="volumen-panel" role="group" aria-label="Sonido">
        <button type="button" class="volumen__mute" [attr.aria-pressed]="!sonido.activo()" (click)="sonido.alternar()">{{ sonido.activo() ? 'Silenciar' : 'Activar sonido' }}</button>
        <label class="volumen__fila">
          <span class="sr-only">Volumen</span>
          <input type="range" min="0" max="100" step="5" [value]="pct()" [style.--p.%]="pct()" [attr.aria-valuetext]="pct() + ' %'" (input)="sonido.ponerVolumen(+$any($event.target).value / 100)" />
          <output>{{ pct() }} %</output>
        </label>
      </div>
    }
  `,
})
export class BotonSonido {
  protected readonly sonido = inject(SonidoService);
  private readonly el = inject(ElementRef<HTMLElement>);
  protected readonly abierto = signal(false);
  protected pct(): number {
    return this.sonido.activo() ? Math.round(this.sonido.volumen() * 100) : 0;
  }
  protected fuera(e: Event): void {
    if (this.abierto() && !this.el.nativeElement.contains(e.target as Node)) this.cerrar(false);
  }
  protected cerrar(volverAlBoton: boolean): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (volverAlBoton) this.el.nativeElement.querySelector('button.sonido')?.focus();
  }
}
