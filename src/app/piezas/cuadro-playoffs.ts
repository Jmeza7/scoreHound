import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DatosStore } from '../datos/datos.store';
import { Clasificacion, FilaClasificacion } from '../datos/tipos';

/** Un equipo con su puesto de playoffs (el playoffSeed de ESPN, que ya aplica los desempates). */
interface Semilla {
  seed: number;
  equipo: string;
  balance: string;
}
interface Cruce {
  a: Semilla | null;
  b: Semilla | null;
  /** Qué decide o de dónde salen los equipos cuando aún no se sabe. */
  nota?: string;
}
interface Ronda {
  nombre: string;
  cruces: Cruce[];
}
interface Conferencia {
  nombre: string;
  playIn: Cruce[];
  bye: Semilla | null;
  rondas: Ronda[];
}

const balance = (f: FilaClasificacion) => `${f.valores['v']}-${f.valores['d']}${f.valores['e'] ? '-' + f.valores['e'] : ''}`;

/**
 * El cuadro de playoffs «si la temporada terminara hoy», sacado solo de la clasificación de ESPN:
 * NBA, del 1.º al 6.º directos y del 7.º al 10.º al play-in; NFL, siete por conferencia y el 1.º descansa.
 */
@Component({
  selector: 'sh-cuadro-playoffs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  templateUrl: './cuadro-playoffs.html',
})
export class CuadroPlayoffs {
  protected readonly store = inject(DatosStore);
  readonly deporte = input.required<'nba' | 'nfl'>();
  readonly clasificacion = input.required<Clasificacion>();
  readonly cerrar = output<void>();

  protected readonly conferencias = computed<Conferencia[]>(() => (this.deporte() === 'nba' ? this.nba() : this.nfl()));
  protected readonly final = computed(() => (this.deporte() === 'nba' ? 'Finales de la NBA' : 'Super Bowl'));

  private nba(): Conferencia[] {
    return this.clasificacion().grupos.map((g) => {
      const s = (n: number): Semilla | null => {
        const f = g.filas.find((x) => x.pos === n);
        return f ? { seed: n, equipo: f.equipo, balance: balance(f) } : null;
      };
      return {
        nombre: g.nombre.replace('Conferencia ', ''),
        bye: null,
        playIn: [
          { a: s(7), b: s(8), nota: 'El que gana es el 7.º' },
          { a: s(9), b: s(10), nota: 'El que pierde, fuera' },
          { a: null, b: null, nota: 'Perdedor del 7-8 contra ganador del 9-10: el que gana es el 8.º' },
        ],
        rondas: [
          { nombre: 'Primera ronda', cruces: [
            { a: s(1), b: null, nota: '8.º del play-in' },
            { a: s(4), b: s(5) },
            { a: s(3), b: s(6) },
            { a: s(2), b: null, nota: '7.º del play-in' },
          ] },
          { nombre: 'Semifinal de conferencia', cruces: [{ a: null, b: null, nota: 'Ganadores de 1-8 y 4-5' }, { a: null, b: null, nota: 'Ganadores de 2-7 y 3-6' }] },
          { nombre: 'Final de conferencia', cruces: [{ a: null, b: null, nota: 'Los dos ganadores' }] },
        ],
      };
    });
  }

  private nfl(): Conferencia[] {
    const porConf = new Map<string, FilaClasificacion[]>();
    for (const g of this.clasificacion().grupos) {
      const conf = g.nombre.split(' ')[0];
      porConf.set(conf, [...(porConf.get(conf) ?? []), ...g.filas]);
    }
    return [...porConf].map(([nombre, filas]) => {
      const s = (n: number): Semilla | null => {
        const f = filas.find((x) => Number(x.valores['conf']) === n);
        return f ? { seed: n, equipo: f.equipo, balance: balance(f) } : null;
      };
      return {
        nombre,
        playIn: [],
        bye: s(1),
        rondas: [
          { nombre: 'Wild card', cruces: [{ a: s(4), b: s(5) }, { a: s(3), b: s(6) }, { a: s(2), b: s(7) }] },
          { nombre: 'Ronda divisional', cruces: [{ a: s(1), b: null, nota: 'Contra el peor clasificado que siga vivo' }, { a: null, b: null, nota: 'Los otros dos ganadores' }] },
          { nombre: `Final de la ${nombre}`, cruces: [{ a: null, b: null, nota: 'Los dos ganadores' }] },
        ],
      };
    });
  }

  protected nombre(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected escudo(id: string): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }
}
