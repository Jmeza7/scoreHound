import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/** Un día con partidos: su clave (AAAA-MM-DD en hora de Madrid) y cuántos hay. */
export interface DiaConPartidos {
  clave: string;
  n: number;
  vivo?: boolean;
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
      @for (m of meses(); track m.titulo) {
        <p class="cal__mes">{{ m.titulo }}</p>
        <div class="cal__rejilla">
          @if ($first) { @for (d of semana; track $index) { <span class="cal__dsem" aria-hidden="true">{{ d }}</span> } }
          @for (c of m.celdas; track c.clave) {
            @if (c.fuera) {
              <span class="cal__hueco"></span>
            } @else if (c.n) {
              <button type="button" class="cal__dia" [class.es-hoy]="c.clave === hoy()" [class.cal__dia--vivo]="c.vivo" [attr.aria-pressed]="c.clave === elegido()" [attr.aria-label]="c.largo + ', ' + c.n + (c.n === 1 ? ' partido' : ' partidos')" [attr.data-clave]="c.clave" data-sonido (click)="elegir.emit(c.clave)">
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

  /** Las semanas completas que cubren los días con partidos, partidas por meses. */
  protected readonly meses = computed(() => {
    const dias = [...this.dias()].sort((a, b) => a.clave.localeCompare(b.clave));
    if (!dias.length) return [];
    const porClave = new Map(dias.map((d) => [d.clave, d]));
    const t = (k: string) => Date.parse(`${k}T00:00:00Z`);
    const desde = t(dias[0].clave);
    const hasta = t(dias.at(-1)!.clave);
    const lunes = desde - ((new Date(desde).getUTCDay() + 6) % 7) * 86_400_000;
    const domingo = hasta + (6 - ((new Date(hasta).getUTCDay() + 6) % 7)) * 86_400_000;
    const out: { titulo: string; celdas: { clave: string; num: number; n: number; vivo: boolean; largo: string; fuera: boolean }[] }[] = [];
    for (let x = lunes; x <= domingo; x += 86_400_000) {
      const f = new Date(x);
      const titulo = fMes.format(f);
      let m = out.at(-1);
      if (!m || m.titulo !== titulo) {
        // Un mes nuevo empieza en su propia rejilla, con huecos hasta su primer día de la semana.
        m = { titulo, celdas: [] };
        const hueco = (f.getUTCDay() + 6) % 7;
        if (out.length) for (let i = 0; i < hueco; i++) m.celdas.push({ clave: `h${x}-${i}`, num: 0, n: 0, vivo: false, largo: '', fuera: true });
        out.push(m);
      }
      const clave = f.toISOString().slice(0, 10);
      const d = porClave.get(clave);
      m.celdas.push({ clave, num: f.getUTCDate(), n: d?.n ?? 0, vivo: !!d?.vivo, largo: fLargo.format(f), fuera: false });
    }
    return out;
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
