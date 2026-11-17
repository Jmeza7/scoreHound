import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DatosStore } from '../datos/datos.store';
import { Reloj, haceCuanto } from '../datos/formato';

/** La línea de aviso encima del h1 (hero-notice de taste): cuándo se actualizó y qué ligas fallaron. */
@Component({
  selector: 'sh-aviso-datos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hero-notice', role: 'status' },
  template: `{{ texto() }}`,
})
export class AvisoDatos {
  private readonly store = inject(DatosStore);
  private readonly reloj = inject(Reloj);
  protected readonly texto = computed(() => {
    const en = this.store.actualizadoEn();
    if (this.store.carga() === 'cargando') return 'Cargando los resultados…';
    if (this.store.carga() === 'error' || !en) return 'No se han podido cargar los resultados. Prueba a recargar la página.';
    const caidas = this.store.ligasCaidas();
    const base = `Actualizado ${haceCuanto(en, this.reloj.ahora())}`;
    const vivos = this.store.enJuego().length;
    return [base, vivos ? `${vivos} ${vivos === 1 ? 'partido' : 'partidos'} en juego` : '', caidas.length ? `${caidas.join(' y ')}: último dato bueno` : '']
      .filter(Boolean)
      .join('. ') + '.';
  });
}
