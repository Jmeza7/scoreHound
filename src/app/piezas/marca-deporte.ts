import { DOCUMENT, DestroyRef, effect, inject } from '@angular/core';
import { SonidoService } from '../datos/sonido.service';
import { Deporte } from '../datos/tipos';

/**
 * Pone el deporte que se está viendo en <html data-deporte>, para que la barra, el pie y la página
 * tomen su acento (styles.css, «cada deporte, su estilo»), y suena su música. Se quita al salir de la página.
 */
export function usarMarcaDeporte(deporte: () => Deporte, musica?: 'menu'): void {
  const html = inject(DOCUMENT).documentElement;
  const sonido = inject(SonidoService);
  effect(() => {
    html.dataset['deporte'] = deporte();
    sonido.enDeporte(deporte(), musica ?? deporte());
  });
  inject(DestroyRef).onDestroy(() => delete html.dataset['deporte']);
}
