import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SonidoService } from '../datos/sonido.service';
import { DatosStore } from '../datos/datos.store';

/** El registro de créditos: de dónde sale cada foto, logotipo y dato. */
@Component({
  selector: 'main[sh-creditos]',
  host: { id: 'top' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="section sec-simple" aria-labelledby="cred-h">
      <div class="wrap measure">
        <div class="section-head"><h1 id="cred-h" class="h-pagina">Créditos.</h1><p>De dónde sale lo que ves en scoreHound.</p></div>
        <h2 class="eq-sub">Fotos</h2>
        <ul class="creditos">
          <li>Lamine Yamal con la selección española: Biso, CC BY 4.0, Wikimedia Commons.</li>
          <li>Santiago Bernabéu de noche: Luis García (Zaqarbal), CC BY-SA 3.0, Wikimedia Commons.</li>
          <li>Suns contra Raptors en Phoenix: Cltjames, CC0, Wikimedia Commons.</li>
          <li>Partido nocturno en Princeton: Kenneth C. Zirkel, CC BY 4.0, Wikimedia Commons.</li>
        </ul>
        <h2 class="eq-sub">Estadios</h2>
        <p>Fotos de Wikimedia Commons, una por estadio, con su autor y su licencia. Las CC BY-SA se usan sin más cambios que el tamaño y el tinte del escenario, y siguen bajo la misma licencia.</p>
        <ul class="creditos">
          @for (e of estadios(); track e.archivo) { <li>{{ e.estadio }}: {{ e.autor }}, {{ e.licencia }}, <a [href]="e.enlace" target="_blank" rel="noopener">Wikimedia Commons</a>.</li> }
        </ul>
        <h2 class="eq-sub">Datos, escudos y retratos</h2>
        <ul class="creditos">
          <li>Resultados, calendarios, clasificaciones, escudos, logotipos de las ligas y retratos de jugadores de NBA y NFL: API pública de ESPN. Los nombres y logotipos son marcas de sus dueños.</li>
          <li>Se actualizan cada día a las 9:00 y a las 23:45 (hora de Madrid), y en directo mientras se juega.</li>
        </ul>
        <h2 class="eq-sub">Noticias</h2>
        <ul class="creditos">
          <li>Titulares de ESPN en español y de AS (RSS públicos). Solo el titular, una entradilla corta y el enlace a la noticia original: el texto y las fotos son de cada medio.</li>
        </ul>
        <h2 class="eq-sub">Música y efectos</h2>
        <ul class="creditos">
          @for (c of sonido.manifiesto()?.creditos ?? []; track c) { <li>{{ c }}</li> }
          @for (a of sinCredito(); track a) { <li>{{ a }}: origen pendiente de apuntar.</li> }
          <li>El paso de página y los timbres que suenan donde no hay archivo: sintetizados en tu navegador con Web Audio por scoreHound.</li>
        </ul>
        <h2 class="eq-sub">Diseño</h2>
        <ul class="creditos">
          <li>Tipografías Instrument Serif, Instrument Sans y JetBrains Mono, de Google Fonts (SIL Open Font License).</li>
          <li>Logotipo de scoreHound: propio.</li>
        </ul>
      </div>
    </section>
  `,
})
export class CreditosPage {
  protected readonly sonido = inject(SonidoService);
  private readonly store = inject(DatosStore);
  protected readonly estadios = computed(() => Object.values(this.store.estadios()).sort((a, b) => a.estadio.localeCompare(b.estadio, 'es')));
  /** Archivos de sonido que no aparecen en ningún creditos.txt. */
  protected readonly sinCredito = computed(() => {
    const m = this.sonido.manifiesto();
    if (!m) return [];
    const todos = [...Object.values(m.musica).flat(), ...Object.values(m.efectos).flatMap((e) => [...(e?.llegada ?? []), ...(e?.clic ?? [])])];
    const nombres = todos.filter((u): u is string => !!u).map((u) => decodeURIComponent(u.split('/').pop()!));
    return nombres.filter((n) => !m.creditos.some((c) => c.includes(n)));
  });
}
