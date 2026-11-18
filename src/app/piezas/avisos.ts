import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FantasyEnVivoService } from '../datos/fantasy-en-vivo.service';
import { CaraJugador } from './cara-jugador';
import { puntosFantasy } from './cifra';
import { IconoJugada } from './icono-jugada';

/**
 * Los avisos del directo de fantasy, en cualquier página: «Touchdown de recepción de Kincaid · +6,80».
 * Apilados como en Sonner (receta «banner stacking» de transitions-dev): el último delante y los anteriores
 * detrás, más pequeños; al pasar el ratón o el foco, se despliegan. Se van solos a los pocos segundos.
 */
@Component({
  selector: 'sh-avisos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CaraJugador, IconoJugada],
  template: `
    <div class="avisos" role="status" aria-live="polite" [class.avisos--abiertos]="abiertos()"
      (mouseenter)="abiertos.set(true)" (mouseleave)="abiertos.set(false)" (focusin)="abiertos.set(true)" (focusout)="abiertos.set(false)">
      @for (a of envivo.avisos(); track a.clave; let i = $index) {
        <div class="aviso" [attr.data-depth]="i" [class.aviso--grande]="a.grande && !a.mala" [class.aviso--mala]="a.mala" animate.enter="aviso--entra" animate.leave="aviso--sale">
          <span class="aviso__cara">
            <sh-cara [espn]="a.espn" [equipo]="a.equipo" [nombre]="a.nombre" />
            <span class="aviso__icono"><sh-icono-jugada [tipo]="a.tipo" /></span>
          </span>
          <a class="aviso__txt" routerLink="/fantasy" [queryParams]="{ vista: 'directo' }">
            <b>{{ a.nombre }} <span class="aviso__pos">{{ a.posicion }}</span></b>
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
  /** Desplegados (ratón o foco encima): se ven todos, uno sobre otro. */
  protected readonly abiertos = signal(false);
  protected cifra(v: number): string {
    return puntosFantasy(v);
  }
}
