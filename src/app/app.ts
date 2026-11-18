import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Logo } from './piezas/logo';

const FLECHA = 'M1 6h8';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  /** El menú de pantalla completa del móvil (system.css: .nav.is-open). */
  protected readonly menu = signal(false);
  protected readonly flecha = FLECHA;
  protected readonly anio = new Date().getFullYear();

  /** La portada es una pantalla tipo app con su propia barra: sin la cabecera ni el pie de las demás páginas. */
  protected readonly enPortada = toSignal(
    inject(Router).events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0] === '/'),
    ),
    { initialValue: true },
  );

  protected cerrarMenu(): void {
    this.menu.set(false);
  }
}
