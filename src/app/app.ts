import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, pairwise, startWith } from 'rxjs';
import { RouterOutlet } from '@angular/router';
import { SonidoService } from './datos/sonido.service';
import { FantasyEnVivoService } from './datos/fantasy-en-vivo.service';
import { Avisos } from './piezas/avisos';
import { demoActiva } from './demo/demo-fantasy';


@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Avisos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
})
export class App {
  /** /fantasy?demo=fantasy: la franja que avisa de que los datos son inventados. */
  protected readonly demo = demoActiva();
  private readonly rutas = inject(Router).events.pipe(
    filter((e): e is NavigationEnd => e instanceof NavigationEnd),
    map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
  );

  constructor() {
    // El directo de fantasy vive en todas las páginas (sus avisos también).
    inject(FantasyEnVivoService);
    // El sonido acompaña al paso de página (portada, Fantasy, Créditos).
    const sonido = inject(SonidoService);
    this.rutas.pipe(startWith(null), pairwise()).subscribe(([antes, ahora]) => {
      if (antes === null || antes === ahora || !ahora) return;
      sonido.pagina();
    });
  }

}
