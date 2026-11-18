import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SonidoService } from '../datos/sonido.service';

/** El control de silencio: siempre a la vista, en la barra de la portada y en la de las secciones. */
@Component({
  selector: 'sh-boton-sonido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="sonido" [attr.aria-pressed]="!sonido.activo()" [attr.aria-label]="sonido.activo() ? 'Silenciar el sonido' : 'Activar el sonido'" [title]="sonido.activo() ? 'Silenciar' : 'Activar el sonido'" (click)="sonido.alternar()">
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path class="sonido__altavoz" d="M3 7.5h3l4-3.5v12l-4-3.5H3z" />
        @if (sonido.activo()) {
          <path d="M13 7.2a4 4 0 0 1 0 5.6M15.4 5a7 7 0 0 1 0 10" />
        } @else {
          <path d="M13.5 7.5l5 5M18.5 7.5l-5 5" />
        }
      </svg>
    </button>
  `,
})
export class BotonSonido {
  protected readonly sonido = inject(SonidoService);
}
