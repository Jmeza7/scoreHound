import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, pairwise, startWith } from 'rxjs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SonidoService } from './datos/sonido.service';
import { Deporte } from './datos/tipos';
import { BotonSonido } from './piezas/boton-sonido';
import { Logo } from './piezas/logo';

const FLECHA = 'M1 6h8';
const DEPORTES: readonly string[] = ['futbol', 'nba', 'nfl'];

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Logo, BotonSonido],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  /** El menú de pantalla completa del móvil (system.css: .nav.is-open). */
  protected readonly menu = signal(false);
  protected readonly flecha = FLECHA;
  protected readonly anio = new Date().getFullYear();

  private readonly rutas = inject(Router).events.pipe(
    filter((e): e is NavigationEnd => e instanceof NavigationEnd),
    map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
  );

  /** La portada es una pantalla tipo app con su propia barra: sin la cabecera ni el pie de las demás páginas. */
  protected readonly enPortada = toSignal(this.rutas.pipe(map((r) => r === '/')), { initialValue: true });

  constructor() {
    // El sonido acompaña al paso de página; al entrar en un deporte, su firma justo después.
    const sonido = inject(SonidoService);
    this.rutas.pipe(startWith(null), pairwise()).subscribe(([antes, ahora]) => {
      if (antes === null || antes === ahora || !ahora) return;
      sonido.pagina();
      const d = ahora.slice(1);
      if (DEPORTES.includes(d)) setTimeout(() => sonido.deporte(d as Deporte), 220);
    });
  }

  protected cerrarMenu(): void {
    this.menu.set(false);
  }
}
