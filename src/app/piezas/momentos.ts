import { DOCUMENT, DestroyRef, ElementRef, Injector, afterNextRender, effect, inject, untracked } from '@angular/core';

interface Momentos {
  mountAll(root: Element): Promise<unknown>;
  unmountAll(root: Element): void;
}

let modulo: Promise<Momentos> | null = null;
let movimiento: Promise<void> | null = null;

/** La entrada del héroe (motion.js de taste): una vez, en la primera página que se pinta. */
function entradaDelHeroe(doc: Document): void {
  movimiento ??= (import(/* @vite-ignore */ new URL('assets/motion/motion.js', doc.baseURI).href) as Promise<{ init(): void }>)
    .then((m) => m.init())
    .catch(() => doc.documentElement.classList.add('m-enter-done'));
}

/**
 * Monta los momentos de taste (public/assets/moments: cursor-spotlight, iris-opens) de una página
 * en cuanto sus datos están pintados, y los desmonta al salir. El kit se carga como archivo plano,
 * fuera del build. Llamar desde el constructor de una página.
 */
export function usarMomentos(listo: () => boolean): void {
  const host = inject(ElementRef<HTMLElement>).nativeElement;
  const doc = inject(DOCUMENT);
  const injector = inject(Injector);
  let montado = false;
  effect(() => {
    if (!listo() || montado) return;
    montado = true;
    untracked(() =>
      afterNextRender(
        () => {
          // Una URL calculada: el compilador no la toca y el navegador carga el módulo tal cual.
          entradaDelHeroe(doc);
          const url = new URL('assets/moments/moments.js', doc.baseURI).href;
          modulo ??= import(/* @vite-ignore */ url) as Promise<Momentos>;
          void modulo.then((m) => m.mountAll(host)).catch(() => doc.documentElement.classList.add('mo-safe'));
        },
        { injector },
      ),
    );
  });
  inject(DestroyRef).onDestroy(() => void modulo?.then((m) => m.unmountAll(host)));
}
