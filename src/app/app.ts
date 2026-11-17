import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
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

  protected cerrarMenu(): void {
    this.menu.set(false);
  }
}
