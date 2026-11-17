import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { DatosStore, JugadorRanking } from '../datos/datos.store';
import { DEPORTES, Deporte } from '../datos/tipos';

/** Una lista de los mejores de la jornada: puesto, retrato (o escudo en fútbol), nombre, partido y cifra. */
@Component({
  selector: 'sh-ranking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="d-win j-win ui ui-lista">
      <div class="d-main">
        @for (j of filas().slice(0, cuantos()); track j.nombre; let i = $index) {
          <div class="d-row j-row">
            <span class="j-pos">{{ i + 1 + desde() }}</span>
            @if (j.foto) {
              <img class="j-cara" [src]="j.foto" alt="" loading="lazy" />
            } @else if (store.equipo(j.equipo)?.escudo; as e) {
              <img class="j-escudo" [src]="e" alt="" loading="lazy" />
            } @else {
              <span class="d-thumb"></span>
            }
            <div><b>{{ j.nombre }}</b><small>{{ sub(j) }}</small></div>
            <span class="num">{{ j.valor }} {{ unidad(j.valor) }}</span>
          </div>
        } @empty {
          <p class="r-vacio">Sin datos de esta jornada.</p>
        }
      </div>
    </div>
  `,
})
export class Ranking {
  protected readonly store = inject(DatosStore);
  readonly deporte = input.required<Deporte>();
  readonly filas = input.required<JugadorRanking[]>();
  readonly cuantos = input(5);
  /** Puesto del primero menos uno (la segunda columna de un ranking de diez empieza en el 6). */
  readonly desde = input(0);

  protected unidad(v: number): string {
    const u = DEPORTES[this.deporte()].unidad;
    return v === 1 && u === 'goles' ? 'gol' : u;
  }
  protected sub(j: JugadorRanking): string {
    const p = j.partido;
    const c = (id: string) => this.store.equipo(id)?.corto ?? '?';
    return `${c(p.local.equipo)} ${p.local.marcador}-${p.visitante.marcador} ${c(p.visitante.equipo)}`;
  }
}
