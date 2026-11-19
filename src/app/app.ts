import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, first, map, pairwise, startWith } from 'rxjs';
import { RouterOutlet } from '@angular/router';
import { SonidoService } from './datos/sonido.service';
import { FantasyEnVivoService } from './datos/fantasy-en-vivo.service';
import { Avisos } from './piezas/avisos';
import { AvisosDirecto } from './piezas/avisos-directo';
import { DemoDirectoService } from './datos/demo-directo.service';
import { InicioJuego } from './piezas/inicio-juego';
import { InicioJuegoService } from './datos/inicio-juego.service';
import { demoActiva } from './demo/demo-fantasy';
import { ApuestasService } from './datos/apuestas.service';


@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Avisos, AvisosDirecto, InicioJuego],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  /** /fantasy?demo=fantasy: la franja que avisa de que los datos son inventados. */
  protected readonly demo = demoActiva();
  protected readonly juego = inject(InicioJuegoService);
  private readonly rutas = inject(Router).events.pipe(
    filter((e): e is NavigationEnd => e instanceof NavigationEnd),
    map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
  );

  constructor() {
    // El directo de fantasy vive en todas las páginas (sus avisos también).
    inject(FantasyEnVivoService);
    // Tus apuestas se siguen en todas las páginas (y sus avisos salen con los del directo).
    inject(ApuestasService);
    // ?demo=directo: la demostración del directo, en cualquier página (sus avisos también).
    inject(DemoDirectoService);
    // El sonido acompaña al paso de página (portada, Fantasy, Créditos).
    const sonido = inject(SonidoService);
    // El inicio tipo videojuego: la primera vez en la sesión que se entra a la portada sin parámetros.
    inject(Router).events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd), first()).subscribe((e) => this.juego.alEntrar(e.urlAfterRedirects));
    this.rutas.pipe(startWith(null), pairwise()).subscribe(([antes, ahora]) => {
      if (antes === null || antes === ahora || !ahora) return;
      sonido.pagina();
    });
  }

}
