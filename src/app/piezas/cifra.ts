import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';

interface Trozo {
  ch: string;
  /** La cifra que había antes en este sitio (solo si cambió). */
  antes: string | null;
  cambia: boolean;
}

/** Puntos con dos decimales, como los da Sleeper: «23,08», «0,50». */
export function puntosFantasy(v: number | null | undefined, decimales = 2, enteros = 1): string {
  return v === null || v === undefined ? '–' : v.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales, minimumIntegerDigits: enteros, useGrouping: decimales > 0 });
}

/**
 * Un número que cambia en directo (receta «number subtle change» de transitions-dev): solo las cifras que
 * cambian se funden en su sitio, subiendo si el número sube y bajando si baja. Con movimiento reducido, cambia
 * sin más. El texto completo va en aria-label; las cifras sueltas, ocultas para el lector.
 */
@Component({
  selector: 'sh-cifra',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cifra', '[attr.aria-label]': 'texto()', role: 'text', '[style.--cifra-dir]': 'dir()' },
  template: `@for (t of trozos(); track $index + ':' + vuelta()) {@if (t.cambia) {<span class="cifra__hueco" aria-hidden="true">@if (t.antes !== null) {<span class="cifra__vieja">{{ t.antes }}</span>}<span class="cifra__nueva">{{ t.ch }}</span></span>} @else {<span aria-hidden="true">{{ t.ch }}</span>}}`,
})
export class Cifra {
  readonly valor = input<number | null>(null);
  readonly decimales = input(2);
  /** Cifras enteras mínimas: 2 para una cuenta atrás («05»). */
  readonly enteros = input(1);
  protected readonly texto = computed(() => puntosFantasy(this.valor(), this.decimales(), this.enteros()));
  /** El texto anterior y el sentido del cambio, para saber qué cifras animar. */
  private readonly previo = linkedSignal<{ texto: string; valor: number | null }, { antes: string | null; dir: number; vuelta: number }>({
    source: () => ({ texto: this.texto(), valor: this.valor() }),
    computation: (ahora, prev) => {
      if (!prev) return { antes: null, dir: 1, vuelta: 0 };
      return { antes: prev.source.texto, dir: (ahora.valor ?? 0) >= (prev.source.valor ?? 0) ? 1 : -1, vuelta: prev.value.vuelta + 1 };
    },
  });
  protected readonly dir = computed(() => this.previo().dir);
  protected readonly vuelta = computed(() => this.previo().vuelta);
  protected readonly trozos = computed<Trozo[]>(() => {
    const ahora = this.texto();
    const antes = this.previo().antes;
    if (antes === null || antes === ahora) return [...ahora].map((ch) => ({ ch, antes: null, cambia: false }));
    const mismaLongitud = antes.length === ahora.length;
    return [...ahora].map((ch, i) => {
      if (mismaLongitud && antes[i] === ch) return { ch, antes: null, cambia: false };
      return { ch, antes: mismaLongitud ? antes[i] : null, cambia: /\d/.test(ch) || !mismaLongitud };
    });
  });
}
