import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { DatosStore } from '../datos/datos.store';
import { AvisoDirecto, DirectoService } from '../datos/directo.service';
import { INFO_LIGA } from '../datos/tipos';

/**
 * Los avisos del directo fuera de la portada (en la portada ya se ve en el escenario): un gol o un TD con su autor,
 * y en la NBA el final de cada cuarto. Arriba en el centro (los de fantasy van abajo a la derecha); se van solos a
 * los 7 s y al tocarlos se abre el partido en la portada.
 */
@Component({
  selector: 'sh-avisos-directo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (visibles().length) {
      <div class="avd" role="status" aria-live="polite">
        @for (a of visibles(); track a.clave) {
          <div class="avd__aviso" [attr.data-lado]="a.lado" [attr.data-apuesta]="a.apuesta ?? null" animate.enter="avd--entra" animate.leave="avd--sale">
            <a class="avd__txt" [routerLink]="a.apuesta ? '/apuestas' : '/'" [queryParams]="a.apuesta ? {} : { d: deporte(a), p: a.partido.id }" (click)="directo.quitarAviso(a.clave)">
              <span class="avd__eq">
                @if (escudo(a.partido.local.equipo); as s) { <img [src]="s" alt="" /> }
                <b>{{ a.partido.local.marcador }}<i>–</i>{{ a.partido.visitante.marcador }}</b>
                @if (escudo(a.partido.visitante.equipo); as s) { <img [src]="s" alt="" /> }
              </span>
              <span class="avd__cuerpo">
                <b class="avd__titulo">{{ a.titulo }}</b>
                <span class="avd__sub">{{ corto(a.partido.local.equipo) }} – {{ corto(a.partido.visitante.equipo) }}@if (a.quien) { · {{ a.quien }} }</span>
              </span>
            </a>
            <button type="button" class="avd__cerrar" aria-label="Cerrar el aviso" (click)="directo.quitarAviso(a.clave)">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class AvisosDirecto {
  protected readonly directo = inject(DirectoService);
  private readonly store = inject(DatosStore);
  private readonly router = inject(Router);
  private readonly ruta = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
    ),
    { initialValue: typeof location !== 'undefined' ? location.pathname : '/' },
  );
  /** Fuera de la portada, todos; en la portada (donde el escenario ya cuenta el directo), solo los de tus apuestas. */
  protected readonly fuera = computed(() => this.ruta() !== '/');
  protected readonly visibles = computed(() => (this.fuera() ? this.directo.avisos() : this.directo.avisos().filter((a) => a.apuesta)));
  protected deporte(a: AvisoDirecto): string {
    return INFO_LIGA[a.partido.liga].deporte;
  }
  protected escudo(id: string): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }
  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
}
