import { DOCUMENT, DestroyRef, effect, inject } from '@angular/core';
import { Deporte } from '../datos/tipos';

/**
 * Pone el deporte que se está viendo en <html data-deporte>, para que la barra, el pie y la página
 * tomen su acento (styles.css, «cada deporte, su estilo»). Se quita al salir de la página.
 */
export function usarMarcaDeporte(deporte: () => Deporte): void {
  const html = inject(DOCUMENT).documentElement;
  effect(() => (html.dataset['deporte'] = deporte()));
  inject(DestroyRef).onDestroy(() => delete html.dataset['deporte']);
}
