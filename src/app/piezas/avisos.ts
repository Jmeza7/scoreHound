import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FantasyEnVivoService } from '../datos/fantasy-en-vivo.service';

/**
 * Los avisos del directo de fantasy, en cualquier página: «Touchdown de recepción de Kincaid · +6,8».
 * Se van solos a los pocos segundos; también se pueden cerrar.
 */
@Component({
  selector: 'sh-avisos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="avisos" role="status" aria-live="polite">
      @for (a of envivo.avisos(); track a.clave) {
        <div class="aviso" [class.aviso--grande]="a.grande && !a.mala" [class.aviso--mala]="a.mala">
          <span class="aviso__pos">{{ a.posicion }}</span>
          <a class="aviso__txt" routerLink="/fantasy" fragment="fx-directo">
            <b>{{ a.nombre }}</b>
            <span>{{ a.texto }}</span>
            <small class="aviso__ligas">
              @for (l of a.ligas; track l.nombre; let ultima = $last) {
                {{ l.nombre }}@if (a.puntos === null && l.puntos !== null) { <b class="aviso__liga-pts">{{ l.puntos > 0 ? '+' : '' }}{{ cifra(l.puntos) }}</b> }@if (!ultima) { · }
              }
            </small>
          </a>
          @if (a.puntos !== null) { <span class="aviso__pts">{{ a.puntos > 0 ? '+' : '' }}{{ cifra(a.puntos) }}</span> }
          <button type="button" class="aviso__cerrar" aria-label="Cerrar el aviso" (click)="envivo.quitarAviso(a.clave)">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class Avisos {
  protected readonly envivo = inject(FantasyEnVivoService);
  protected cifra(v: number): string {
    return v.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  }
}
