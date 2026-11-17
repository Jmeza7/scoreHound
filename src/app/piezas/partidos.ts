import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { DatosStore } from '../datos/datos.store';
import { DirectoService } from '../datos/directo.service';
import { dia, hora } from '../datos/formato';
import { INFO_LIGA, Partido } from '../datos/tipos';

export interface GrupoPartidos {
  id: string;
  /** Texto de la pestaña: un verbo y lo que se ve («Ver la NBA»). */
  pestana: string;
  /** Una o dos frases debajo de las pestañas. */
  texto: string;
  partidos: Partido[];
}

/**
 * Resultados con pestañas (tabs-tour de taste): las pestañas y su texto a la izquierda, y a la derecha
 * la ventana de scoreHound con los partidos del grupo elegido. Al cambiar de pestaña las filas entran
 * escalonadas (Emil Kowalski: ease-out, menos de 300 ms; quietas con prefers-reduced-motion).
 */
@Component({
  selector: 'sh-partidos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid grid--top">
      <div class="span-5">
        <ng-content />
        @if (grupos().length > 1) {
          <div class="tabs" role="tablist" [attr.aria-label]="etiqueta()" (keydown)="teclas($event)">
            @for (g of grupos(); track g.id; let i = $index) {
              <button class="tab" type="button" role="tab" [id]="'tab-' + uid + g.id" [attr.aria-controls]="'tp-' + uid" [attr.aria-selected]="i === activa()" [tabIndex]="i === activa() ? 0 : -1" (click)="activa.set(i)">{{ g.pestana }}</button>
            }
          </div>
        }
        <div class="tab-panel" role="tabpanel" [id]="'tp-' + uid" [attr.aria-labelledby]="grupos().length > 1 ? 'tab-' + uid + grupo().id : null">
          <p>{{ grupo().texto }}</p>
        </div>
      </div>
      <div class="frame frame--split span-6 start-7">
        <div class="stage stage--fade-br">
          <div class="at-rise to-edge r-slot">
            <div class="d-win d-win--dark ui ui-marcador">
              <div class="d-win__bar"><span class="d-win__dots"><i></i><i></i><i></i></span><span>scoreHound, {{ grupo().pestana.replace('Ver ', '').replace('el fútbol', 'fútbol') }}</span></div>
              @for (g of [grupo()]; track g.id) {
                <div class="d-main">
                  @for (p of g.partidos.slice(0, limite()); track p.id; let i = $index) {
                    <div class="d-row r-row" [style.--i]="i" [class.r-cambio]="cambiados().has(p.id)">
                      <span class="r-escudos">
                        @if (store.equipo(p.local.equipo)?.escudo; as e) { <img [src]="e" alt="" loading="lazy" /> }
                        @if (store.equipo(p.visitante.equipo)?.escudo; as e) { <img [src]="e" alt="" loading="lazy" /> }
                      </span>
                      <div>
                        <b><span [class.r-pierde]="pierde(p, 'local')">{{ nombre(p.local.equipo) }}</span>{{ ' ' }}<span [class.r-pierde]="pierde(p, 'visitante')">contra {{ nombre(p.visitante.equipo) }}</span></b>
                        <small>{{ quien(p) }}</small>
                      </div>
                      @if (p.estado === 'final' || p.estado === 'en_juego') {
                        <span class="num r-res">{{ p.local.marcador }}<i>-</i>{{ p.visitante.marcador }}</span>
                      } @else {
                        <span class="num r-res r-hora">{{ hora(p.inicio) }}</span>
                      }
                      <span class="r-liga" [class.r-vivo]="p.estado === 'en_juego'">{{ p.estado === 'en_juego' ? (p.detalle ?? 'En juego') : liga(p) }}</span>
                    </div>
                  } @empty {
                    <p class="r-vacio">No hay partidos en esta ventana de fechas.</p>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class Partidos {
  protected readonly store = inject(DatosStore);
  private readonly directo = inject(DirectoService);
  readonly grupos = input.required<GrupoPartidos[]>();
  readonly etiqueta = input('Deporte');
  readonly limite = input(5);
  protected readonly activa = signal(0);
  protected readonly grupo = computed(() => this.grupos()[Math.min(this.activa(), this.grupos().length - 1)]);
  protected readonly cambiados = this.directo.cambiados;
  protected readonly uid = Math.random().toString(36).slice(2, 7);
  protected readonly hora = hora;

  protected nombre(id: string): string {
    return this.store.equipo(id)?.nombre ?? '?';
  }
  protected liga(p: Partido): string {
    return p.estado === 'programado' ? dia(p.inicio) : INFO_LIGA[p.liga].nombre;
  }
  protected pierde(p: Partido, lado: 'local' | 'visitante'): boolean {
    if (p.local.marcador === null || p.visitante.marcador === null) return false;
    const otro = lado === 'local' ? p.visitante.marcador : p.local.marcador;
    return p[lado].marcador! < otro;
  }
  protected quien(p: Partido): string {
    const g = (p.goles ?? []).filter((x) => !x.propia).map((x) => `${x.jugador} ${x.minuto}`);
    if (g.length) return g.length > 3 ? `${g.slice(0, 3).join(', ')} y ${g.length - 3} más` : g.join(', ');
    if (p.estrella) return `${p.estrella.nombre}, ${p.estrella.dato ?? ''}`;
    return p.sede ?? '';
  }

  /** Flechas, Inicio y Fin para moverse entre pestañas. */
  protected teclas(e: KeyboardEvent): void {
    const n = this.grupos().length;
    const i = this.activa();
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    this.activa.set(j);
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }
}
