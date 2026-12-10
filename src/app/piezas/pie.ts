import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** El pie de todas las páginas: de dónde sale todo (los créditos los pide la licencia de las fotos). */
@Component({
  selector: 'sh-pie',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <footer class="pie">
      <span>scoreHound · resultados de fútbol, NBA, NFL y LoL, sin anuncios</span>
      <span>Datos y vídeos de ESPN · fotos de Wikimedia Commons · <a routerLink="/creditos">Créditos</a></span>
    </footer>
  `,
})
export class Pie {}
