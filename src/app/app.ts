import { ChangeDetectionStrategy, Component, DOCUMENT, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { LIGAS, META, NOMBRE_PESTANA } from './data/edicion';

type Modo = 'light' | 'dark';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly doc = inject(DOCUMENT);

  protected readonly meta = META;
  protected readonly pestanas = [
    { ruta: '', nombre: 'Hoy', corto: 'Hoy', lg: 'hoy' },
    ...LIGAS.map((l) => ({ ruta: l.slug, nombre: NOMBRE_PESTANA[l.slug].largo, corto: NOMBRE_PESTANA[l.slug].corto, lg: l.slug })),
  ];

  /** Pestaña activa, leída de la URL. */
  protected readonly activa = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0].replace(/^\//, '')),
    ),
    { initialValue: '' },
  );

  protected readonly modo = signal<Modo>(this.modoInicial());

  protected cambiarModo(): void {
    const siguiente: Modo = this.modo() === 'dark' ? 'light' : 'dark';
    this.modo.set(siguiente);
    this.doc.documentElement.dataset['mode'] = siguiente;
    try {
      localStorage.setItem('sh-modo', siguiente);
    } catch {
      /* sin almacenamiento: el modo dura lo que la visita */
    }
  }

  private modoInicial(): Modo {
    const fijado = this.doc.documentElement.dataset['mode'];
    if (fijado === 'dark' || fijado === 'light') return fijado;
    return this.doc.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  // Deslizar a izquierda o derecha en el móvil cambia de competición.
  private inicio: { x: number; y: number } | null = null;

  protected tocar(e: TouchEvent): void {
    const t = e.touches[0];
    const dentroDeScroll = (e.target as Element | null)?.closest('[data-noswipe], .tabla, input, textarea');
    this.inicio = t && !dentroDeScroll ? { x: t.clientX, y: t.clientY } : null;
  }

  protected soltar(e: TouchEvent): void {
    const t = e.changedTouches[0];
    if (!this.inicio || !t) return;
    const dx = t.clientX - this.inicio.x;
    const dy = t.clientY - this.inicio.y;
    this.inicio = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    const i = this.pestanas.findIndex((p) => p.ruta === this.activa());
    const destino = this.pestanas[i + (dx < 0 ? 1 : -1)];
    if (destino) this.router.navigate(['/', destino.ruta]);
  }
}
