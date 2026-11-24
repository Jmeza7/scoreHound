import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';

/** Un día con partidos: su clave (AAAA-MM-DD en hora de Madrid) y cuántos hay. */
export interface DiaConPartidos {
  clave: string;
  n: number;
  vivo?: boolean;
  /** En la ficha de un equipo: cómo le fue ese día (ganó, empató o perdió); sin jugar, sin valor. */
  r?: 'v' | 'e' | 'd';
}

const fMes = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fLargo = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** La clave de hoy en hora de Madrid. */
export function claveHoy(desplazamientoH = 0): string {
  return new Date(Date.now() - desplazamientoH * 3_600_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
}

/**
 * Un calendario pequeño, de lunes a domingo, desde la primera hasta la última fecha con partidos.
 * Solo se pueden tocar los días con partidos (con un punto, o con el número si son varios); el día
 * elegido se resalta y hoy lleva un aro. Las flechas mueven entre días con partidos.
 */
@Component({
  selector: 'sh-calendario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cal" [attr.aria-label]="etiqueta()" role="group" (keydown)="teclas($event)">
      @if (meses()[indiceMes()]; as m) {
        <div class="cal__cab">
          @if (meses().length > 1) {
            <button type="button" class="paso__flecha" aria-label="Mes anterior" [disabled]="indiceMes() === 0" (click)="indiceMes.set(indiceMes() - 1)"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" /></svg></button>
          }
          <p class="cal__mes" aria-live="polite">{{ m.titulo }}</p>
          @if (meses().length > 1) {
            <button type="button" class="paso__flecha" aria-label="Mes siguiente" [disabled]="indiceMes() === meses().length - 1" (click)="indiceMes.set(indiceMes() + 1)"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" /></svg></button>
          }
        </div>
        <div class="cal__rejilla">
          @for (d of semana; track $index) { <span class="cal__dsem" aria-hidden="true">{{ d }}</span> }
          @for (c of m.celdas; track c.clave) {
            @if (c.fuera) {
              <span class="cal__hueco"></span>
            } @else if (c.n) {
              <button type="button" class="cal__dia" [class.es-hoy]="c.clave === hoy()" [class.cal__dia--vivo]="c.vivo" [attr.data-r]="c.r" [attr.aria-pressed]="c.clave === elegido()" [attr.aria-label]="c.largo + ', ' + c.n + (c.n === 1 ? ' partido' : ' partidos')" [attr.data-clave]="c.clave" (click)="elegir.emit(c.clave)">
                {{ c.num }}<i aria-hidden="true">@if (marcarNumero() && c.n > 1) { {{ c.n }} }</i>
              </button>
            } @else {
              <span class="cal__dia cal__dia--libre" [class.es-hoy]="c.clave === hoy()" aria-hidden="true">{{ c.num }}</span>
            }
          }
        </div>
      }
    </div>
  `,
})
export class Calendario {
  readonly dias = input.required<DiaConPartidos[]>();
  readonly elegido = input<string | null>(null);
  readonly etiqueta = input('Calendario de partidos');
  /** Con muchos partidos al día (NBA, fútbol), el número; en la ficha de un equipo, solo el punto. */
  readonly marcarNumero = input(true);
  /** Horas que se restan a «ahora» para decidir qué día es hoy (la noche de la NBA y la NFL). */
  readonly desplazamiento = input(0);
  readonly elegir = output<string>();

  protected readonly semana = SEMANA;
  protected readonly hoy = computed(() => claveHoy(this.desplazamiento()));

  /** Los meses que cubren los días con partidos, cada uno en su rejilla de lunes a domingo. */
  protected readonly meses = computed(() => {
    const dias = [...this.dias()].sort((a, b) => a.clave.localeCompare(b.clave));
    if (!dias.length) return [];
    const porClave = new Map(dias.map((d) => [d.clave, d]));
    const t = (k: string) => Date.parse(`${k}T00:00:00Z`);
    const desde = t(dias[0].clave);
    const hasta = t(dias.at(-1)!.clave);
    // Meses enteros, del día 1 al último: con un mes a la vista no quedan meses de cuatro días sueltos.
    const d0 = new Date(desde);
    const d1 = new Date(hasta);
    const lunes = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
    const domingo = Date.UTC(d1.getUTCFullYear(), d1.getUTCMonth() + 1, 0);
    const out: { titulo: string; celdas: { clave: string; num: number; n: number; vivo: boolean; r?: 'v' | 'e' | 'd'; largo: string; fuera: boolean }[] }[] = [];
    for (let x = lunes; x <= domingo; x += 86_400_000) {
      const f = new Date(x);
      const titulo = fMes.format(f);
      let m = out.at(-1);
      if (!m || m.titulo !== titulo) {
        // Un mes nuevo empieza en su propia rejilla, con huecos hasta su primer día de la semana.
        m = { titulo, celdas: [] };
        const hueco = (f.getUTCDay() + 6) % 7;
        for (let i = 0; i < hueco; i++) m.celdas.push({ clave: `h${x}-${i}`, num: 0, n: 0, vivo: false, largo: '', fuera: true });
        out.push(m);
      }
      const clave = f.toISOString().slice(0, 10);
      const d = porClave.get(clave);
      m.celdas.push({ clave, num: f.getUTCDate(), n: d?.n ?? 0, vivo: !!d?.vivo, r: d?.r, largo: fLargo.format(f), fuera: false });
    }
    return out;
  });

  /**
   * Un mes a la vista (antes, todos apilados: en el móvil eran dos meses enteros). Abre en el del día elegido o,
   * si no hay, en el de hoy; las flechas pasan de mes.
   */
  protected readonly indiceMes = linkedSignal(() => {
    const ms = this.meses();
    const buscar = (k: string | null) => (k ? ms.findIndex((m) => m.celdas.some((c) => c.clave === k)) : -1);
    const i = buscar(this.elegido());
    const j = i < 0 ? buscar(this.hoy()) : i;
    return j < 0 ? 0 : j;
  });

  protected teclas(e: KeyboardEvent): void {
    const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    const el = e.target as HTMLElement;
    if (!paso || !el.dataset['clave']) return;
    e.preventDefault();
    const botones = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button[data-clave]')];
    const t = (k: string) => Date.parse(`${k}T00:00:00Z`);
    const objetivo = t(el.dataset['clave']) + paso * 86_400_000;
    // El día con partidos más cercano en esa dirección.
    const siguiente = paso > 0
      ? botones.find((b) => t(b.dataset['clave']!) >= objetivo)
      : [...botones].reverse().find((b) => t(b.dataset['clave']!) <= objetivo);
    siguiente?.focus();
  }
}
