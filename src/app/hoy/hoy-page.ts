import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { DESPLAZAMIENTO, claveDia } from '../datos/agrupar';
import { Reloj, hora } from '../datos/formato';
import { Deporte, INFO_LIGA, Partido } from '../datos/tipos';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';

const DEPORTES_HOY = ['futbol', 'nba', 'nfl', 'lol'] as const;
const NOMBRE: Record<string, string> = { todos: 'Todos', futbol: 'Fútbol', nba: 'NBA', nfl: 'NFL', lol: 'LoL' };
const fHoy = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' });

/**
 * «Hoy»: todo lo que se juega hoy, sea del deporte que sea, en tarjetas: lo que está en juego, lo que queda y lo que ya
 * ha terminado (lo pidió Juan, 26 nov 2026). El día es el de Madrid; en NBA y NFL, la noche (un partido a las 2:00 es
 * de hoy hasta la mañana). Con el reloj de 30 s, al cambiar el día la página pasa sola al siguiente.
 */
@Component({
  selector: 'main[sh-hoy]',
  host: { id: 'top', class: 'app fantasy' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Barra, Pie, RouterLink],
  template: `
    <sh-barra />
    <section class="fx hoy-pag" aria-labelledby="hoy-h">
      <div class="fx__bloque">
        <h1 id="hoy-h" class="fx__titulo">Hoy</h1>
        <p class="fx__nota hoy-pag__fecha">{{ fecha() }} · {{ todos().length }} {{ todos().length === 1 ? 'partido' : 'partidos' }}</p>
      </div>
      @if (deportes().length > 1) {
        <div class="noche__filtro hoy-pag__filtro" role="group" aria-label="Filtrar por deporte">
          @for (d of ['todos'].concat(deportes()); track d) {
            <button type="button" [attr.aria-pressed]="filtro() === d" (click)="filtro.set($any(d))">{{ nombre[d] }}<small>{{ cuantos(d) }}</small></button>
          }
        </div>
      }
      @if (store.carga() === 'cargando') {
        <p class="vacio">Rastreando los partidos de hoy…</p>
      }
      @for (b of bloques(); track b.titulo) {
        <section class="hoy-pag__bloque" [attr.aria-label]="b.titulo">
          <h2 class="fx__h" [class.vivo]="b.vivo">{{ b.titulo }} <span>{{ b.partidos.length }}</span></h2>
          <ul class="tarjetas">
            @for (p of b.partidos; track p.id; let i = $index) {
              <li class="tarjeta hoy-pag__tarjeta" [style.--i]="i">
                <a class="hoy-pag__enlace" routerLink="/" [queryParams]="{ d: deporte(p), p: p.id }" [attr.aria-label]="resumen(p)">
                  <p class="tarjeta__cuando" [class.vivo]="p.estado === 'en_juego'"><img [src]="info[p.liga].logo" alt="" />{{ info[p.liga].corto }} · {{ cuando(p) }}</p>
                  @for (l of lados; track l) {
                    <div class="tarjeta__eq">
                      @if (equipo(p[l].equipo)?.escudo; as e) { <img [src]="e" alt="" /> } @else { <span class="tarjeta__hueco"></span> }
                      <span class="tarjeta__nombre" [class.pierde]="pierde(p, l)">{{ equipo(p[l].equipo)?.nombre ?? '?' }}</span>
                      <span class="tarjeta__m">{{ p[l].marcador ?? '' }}</span>
                    </div>
                  }
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        @if (store.carga() === 'listo') { <p class="vacio">Hoy no se juega nada{{ filtro() === 'todos' ? '' : ' de ' + nombre[filtro()] }}. El sabueso descansa.</p> }
      }
    </section>
    <sh-pie />
  `,
})
export class HoyPage {
  protected readonly store = inject(DatosStore);
  private readonly reloj = inject(Reloj);
  protected readonly info = INFO_LIGA;
  protected readonly nombre = NOMBRE;
  protected readonly lados = ['local', 'visitante'] as const;
  protected readonly filtro = signal<'todos' | Deporte>('todos');

  protected readonly fecha = computed(() => {
    const t = fHoy.format(this.reloj.ahora());
    return t.charAt(0).toUpperCase() + t.slice(1);
  });

  /** Los partidos de hoy de todos los deportes (cancelados y aplazados fuera), por hora. */
  protected readonly todos = computed(() => {
    const ahora = this.reloj.ahora();
    const hoy = (d: Deporte) => new Date(ahora - DESPLAZAMIENTO[d] * 3_600_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    return this.store
      .todos()
      .filter((p) => p.estado !== 'cancelado' && p.estado !== 'aplazado' && claveDia(p, this.deporte(p)) === hoy(this.deporte(p)))
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  });
  protected readonly deportes = computed(() => DEPORTES_HOY.filter((d) => this.todos().some((p) => this.deporte(p) === d)));
  protected cuantos(d: string): number {
    return d === 'todos' ? this.todos().length : this.todos().filter((p) => this.deporte(p) === d).length;
  }

  /** En juego, por jugar y terminados (los terminados, el último arriba). */
  protected readonly bloques = computed(() => {
    const f = this.filtro();
    const ps = this.todos().filter((p) => f === 'todos' || this.deporte(p) === f);
    return [
      { titulo: 'En juego', vivo: true, partidos: ps.filter((p) => p.estado === 'en_juego') },
      { titulo: 'Por jugar', vivo: false, partidos: ps.filter((p) => p.estado === 'programado') },
      { titulo: 'Terminados', vivo: false, partidos: ps.filter((p) => p.estado === 'final').reverse() },
    ].filter((b) => b.partidos.length);
  });

  protected deporte(p: Partido): Deporte {
    return INFO_LIGA[p.liga].deporte;
  }
  protected equipo(id: string) {
    return this.store.equipo(id);
  }
  protected cuando(p: Partido): string {
    if (p.estado === 'en_juego') return p.detalle ?? 'En juego';
    if (p.estado === 'final') return p.detalle ?? 'Final';
    return hora(p.inicio);
  }
  protected pierde(p: Partido, l: 'local' | 'visitante'): boolean {
    const otro = l === 'local' ? 'visitante' : 'local';
    return p.estado === 'final' && (p[l].marcador ?? 0) < (p[otro].marcador ?? 0);
  }
  protected resumen(p: Partido): string {
    const n = (id: string) => this.equipo(id)?.nombre ?? '?';
    const m = p.local.marcador !== null ? ` ${p.local.marcador}-${p.visitante.marcador}` : '';
    return `${INFO_LIGA[p.liga].nombre}, ${this.cuando(p)}: ${n(p.local.equipo)} contra ${n(p.visitante.equipo)}${m}. Abrir el partido`;
  }
}
