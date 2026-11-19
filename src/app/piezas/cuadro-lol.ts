import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DatosStore } from '../datos/datos.store';
import { Clasificacion, SerieLol } from '../datos/tipos';
import { dia } from '../datos/formato';

/**
 * LoL, cómo se decide de verdad: el campeón (el de los playoffs, no el primero de la tabla), el cuadro de playoffs
 * (eliminación simple en el Mundial; doble en las ligas, con su cuadro inferior) y, en el Mundial, la fase suiza
 * ronda a ronda: todos empiezan 0-0, en cada ronda se cruzan los que llevan el mismo balance, con 3 victorias se
 * pasa y con 3 derrotas se cae. Sale de `clasificacion.json` (lo escribe scripts/sync/lol.mjs desde Leaguepedia).
 */
@Component({
  selector: 'sh-cuadro-lol',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #serie let-s>
      <div class="lserie" [class.lserie--jugada]="s.ganador">
        @for (lado of ['a', 'b']; track lado) {
          @let x = s[lado];
          <button type="button" class="lserie__eq" [class.gana]="s.ganador === lado" [class.pierde]="s.ganador && s.ganador !== lado" (click)="equipo.emit(x.equipo)">
            @if (escudo(x.equipo); as e) { <img [src]="e" alt="" loading="lazy" /> } @else { <span class="lserie__abr">{{ corto(x.equipo).slice(0, 3) }}</span> }
            <span class="lserie__n">{{ corto(x.equipo) }}</span>
            <b class="num">{{ x.marcador ?? '–' }}</b>
          </button>
        }
        @if (!s.ganador && s.inicio) { <small class="lserie__cuando">{{ dia(s.inicio) }}</small> }
      </div>
    </ng-template>

    @if (c().playoffs; as p) {
      @if (p.campeon; as id) {
        <div class="lcampeon" [style.--tc]="color(id)">
          @if (escudo(id); as e) { <img class="lcampeon__escudo" [src]="e" alt="" /> }
          <div>
            <p class="lcampeon__ante">Campeón · {{ c().temporada?.split(' · ')?.[0] }}</p>
            <button type="button" class="lcampeon__nombre" (click)="equipo.emit(id)">{{ nombre(id) }}</button>
            @if (finalJugada(); as f) {
              <p class="lcampeon__final">Final: <b class="num">{{ f.gana }}–{{ f.pierde }}</b> a {{ nombre(f.rival) }}</p>
            }
          </div>
        </div>
      }

      <section class="lcuadro" aria-labelledby="lcuadro-h">
        <h4 class="lbloque__h" id="lcuadro-h">{{ p.nombre }} <span>{{ dobleEliminacion() ? 'doble eliminación' : 'eliminación directa' }}</span></h4>
        <div class="lcuadro__filas">
          @for (fila of filas(); track fila.cuadro) {
            <div class="lcuadro__fila">
              @if (dobleEliminacion()) { <p class="lcuadro__lado">{{ fila.cuadro === 'superior' ? 'Cuadro superior' : fila.cuadro === 'inferior' ? 'Cuadro inferior' : 'Gran final' }}</p> }
              <div class="lcuadro__rondas" tabindex="0" [attr.aria-label]="fila.cuadro === 'inferior' ? 'Cuadro inferior' : 'Cuadro'">
                @for (r of fila.rondas; track r.nombre) {
                  <div class="lronda" [class.lronda--final]="r.cuadro === 'final'">
                    <h5>{{ r.nombre }}</h5>
                    <div class="lronda__series">
                      @for (s of r.series; track $index) { <ng-container *ngTemplateOutlet="serie; context: { $implicit: s }" /> }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      </section>
    }

    @if (c().suizo?.length) {
      <section class="lsuizo" aria-labelledby="lsuizo-h">
        <h4 class="lbloque__h" id="lsuizo-h">Fase suiza <span>con 3 victorias se pasa, con 3 derrotas se cae</span></h4>
        <div class="lsuizo__rondas" tabindex="0" aria-label="Fase suiza, ronda a ronda">
          @for (r of c().suizo; track r.nombre) {
            <div class="lronda">
              <h5>{{ r.nombre }}</h5>
              @for (g of r.grupos; track g.balance) {
                <div class="lsuizo__pozo" [attr.data-pozo]="pozo(g.balance)">
                  <p class="lsuizo__balance num">{{ g.balance.replace('-', '–') }}</p>
                  <div class="lronda__series">
                    @for (s of g.series; track $index) { <ng-container *ngTemplateOutlet="serie; context: { $implicit: s }" /> }
                  </div>
                </div>
              }
            </div>
          }
        </div>
      </section>
    }
  `,
})
export class CuadroLol {
  private readonly store = inject(DatosStore);
  readonly c = input.required<Clasificacion>();
  readonly equipo = output<string>();
  protected readonly dia = dia;

  protected readonly dobleEliminacion = computed(() => (this.c().playoffs?.rondas ?? []).some((r) => r.cuadro === 'inferior'));
  /** Las rondas por cuadro: superior, inferior y la gran final (en eliminación directa, todo en una fila). */
  protected readonly filas = computed(() => {
    const rondas = this.c().playoffs?.rondas ?? [];
    if (!this.dobleEliminacion()) return [{ cuadro: 'superior', rondas }];
    return (['superior', 'inferior', 'final'] as const).map((cuadro) => ({ cuadro, rondas: rondas.filter((r) => r.cuadro === cuadro) })).filter((f) => f.rondas.length);
  });
  protected readonly finalJugada = computed(() => {
    const p = this.c().playoffs;
    const s: SerieLol | undefined = p?.rondas.filter((r) => r.cuadro === 'final').at(-1)?.series.at(-1);
    if (!s?.ganador) return null;
    const [g, r] = s.ganador === 'a' ? [s.a, s.b] : [s.b, s.a];
    return { gana: g.marcador, pierde: r.marcador, rival: r.equipo };
  });

  /** En el suizo, el pozo de los que se juegan pasar (2 victorias) o caer (2 derrotas). */
  protected pozo(balance: string): string | null {
    const [v, d] = balance.split('-').map(Number);
    return v === 2 && d === 2 ? 'todo' : v === 2 ? 'pasa' : d === 2 ? 'cae' : null;
  }
  protected escudo(id: string): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }
  protected nombre(id: string): string {
    return this.store.equipo(id)?.nombre ?? id.replace('lol:', '');
  }
  protected corto(id: string): string {
    const e = this.store.equipo(id);
    return e?.abrev || e?.corto || id.replace('lol:', '');
  }
  protected color(id: string): string | null {
    return this.store.equipo(id)?.color ?? null;
  }
}
