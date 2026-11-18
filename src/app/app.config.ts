import { ApplicationConfig, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { ActivatedRouteSnapshot, ViewTransitionInfo, provideRouter, withComponentInputBinding, withInMemoryScrolling, withViewTransitions } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { routes } from './app.routes';

registerLocaleData(localeEs);

/** La ruta de verdad de una navegación (la hoja del árbol): '' es la portada. */
function ruta(s: ActivatedRouteSnapshot): string | undefined {
  while (s.firstChild) s = s.firstChild;
  return s.routeConfig?.path;
}

/**
 * Pasar página (styles.css, «pasar página»): hacia una sección la página se va hacia la izquierda;
 * de vuelta a la portada, la portada vuelve desde la izquierda. Misma ruta (un ancla, otra pestaña): sin transición.
 */
function pasarPagina({ transition, from, to }: ViewTransitionInfo): void {
  const de = ruta(from);
  const a = ruta(to);
  if (de === a) {
    transition.skipTransition();
    return;
  }
  document.documentElement.dataset['paso'] = a === '' ? 'atras' : 'adelante';
  transition.finished.finally(() => delete document.documentElement.dataset['paso']);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: LOCALE_ID, useValue: 'es-ES' },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
      withViewTransitions({ skipInitialTransition: true, onViewTransitionCreated: pasarPagina }),
    ),
  ],
};
