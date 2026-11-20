import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SonidoService } from '../datos/sonido.service';
import { DatosStore } from '../datos/datos.store';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';

/** El registro de créditos: de dónde sale cada foto, logotipo y dato. */
@Component({
  selector: 'main[sh-creditos]',
  host: { id: 'top', class: 'app fantasy' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Barra, Pie],
  template: `
    <sh-barra />
    <section class="fx creditos-pag" aria-labelledby="cred-h">
      <div>
        <div class="fx__bloque"><h1 id="cred-h" class="fx__titulo">Créditos</h1><p class="fx__nota">De dónde sale lo que ves y oyes en scoreHound.</p></div>
        <h2 class="fx__h">Fotos</h2>
        <ul class="creditos">
          <li>Lamine Yamal con la selección española: Biso, CC BY 4.0, Wikimedia Commons.</li>
          <li>Santiago Bernabéu de noche: Luis García (Zaqarbal), CC BY-SA 3.0, Wikimedia Commons.</li>
          <li>Suns contra Raptors en Phoenix: Cltjames, CC0, Wikimedia Commons.</li>
          <li>Partido nocturno en Princeton: Kenneth C. Zirkel, CC BY 4.0, Wikimedia Commons.</li>
          <li>LoL, Mundial y MSI: el Pacific Coliseum durante el MSI 2025, y su escenario (LCS), de Yuet Man Lee, CC BY-SA 4.0, Wikimedia Commons.</li>
          <li>LoL, LEC: Fnatic en las semifinales del Mundial 2015, de Bruce Liu, CC BY-SA 3.0, Wikimedia Commons.</li>
          <li>LoL, LCK: el estadio del LoL Park de Seúl, de Altostratus, CC BY-SA 4.0, Wikimedia Commons.</li>
          <li>LoL, LPL: la final del Mundial 2017 en Pekín, de Richard Ye, CC BY-SA 2.0, Wikimedia Commons.</li>
        </ul>
        <h2 class="fx__h">Estadios y pabellones</h2>
        <p>Fotos de Wikimedia Commons, una por estadio o pabellón (fútbol, NBA y NFL), con su autor y su licencia. Las CC BY-SA se usan sin más cambios que el tamaño y el tinte del escenario, y siguen bajo la misma licencia.</p>
        <ul class="creditos">
          @for (e of estadios(); track e.archivo) { <li>{{ e.estadio }}: {{ e.autor }}, {{ e.licencia }}, <a [href]="e.enlace" target="_blank" rel="noopener">Wikimedia Commons</a>.</li> }
        </ul>
        <h2 class="fx__h">Jugadores y entrenadores</h2>
        <p>Fotos de Wikimedia Commons de las estrellas, los entrenadores y los jugadores que se salieron, para el escenario de la portada, con su autor y su licencia. Las CC BY-SA siguen bajo la misma licencia.</p>
        <ul class="creditos">
          @for (c of caras(); track c.nombre) { <li>{{ c.nombre }}: {{ c.autor }}, {{ c.licencia }}, <a [href]="c.enlace" target="_blank" rel="noopener">Wikimedia Commons</a>.</li> }
        </ul>
        <h2 class="fx__h">Datos, escudos y retratos</h2>
        <ul class="creditos">
          <li>Resultados, calendarios, clasificaciones, escudos, logotipos de las ligas y retratos de jugadores de NBA y NFL: API pública de ESPN. Los nombres y logotipos son marcas de sus dueños.</li>
          <li>Se actualizan cada día a las 9:00 y a las 23:45 (hora de Madrid), y en directo mientras se juega.</li>
        </ul>
        <h2 class="fx__h">Noticias</h2>
        <ul class="creditos">
          <li>Titulares de ESPN en español y de AS (RSS públicos). Solo el titular, una entradilla corta y el enlace a la noticia original: el texto y las fotos son de cada medio.</li>
        </ul>
        <h2 class="fx__h">Música y efectos</h2>
        <ul class="creditos">
          @for (c of sonido.manifiesto()?.creditos ?? []; track c) { <li>{{ c }}</li> }
          @for (a of sinCredito(); track a) { <li>{{ a }}: origen pendiente de apuntar.</li> }
          <li>El paso de página y los timbres que suenan donde no hay archivo: sintetizados en tu navegador con Web Audio por scoreHound.</li>
        </ul>
        <h2 class="fx__h">Diseño</h2>
        <ul class="creditos">
          <li>Tipografías Instrument Serif, Instrument Sans y JetBrains Mono, de Google Fonts (SIL Open Font License).</li>
          <li>Logotipo de scoreHound: propio.</li>
          <li>Logotipo de Sleeper (en Fantasy): marca de Sleeper, tomado de sleeper.com solo para señalar de dónde salen los datos de tu liga.</li>
          <li>Logotipos de LaLiga, Premier League, Championship, Champions League, NBA y NFL: de ESPN, como los escudos de los equipos.</li>
          <li>Logotipo de League of Legends: Riot Games, dominio público (texto), <a href="https://commons.wikimedia.org/wiki/File:League_of_Legends_2019_vector.svg" target="_blank" rel="noopener">Wikimedia Commons</a>.</li>
          <li>Datos de LoL Esports (resultados, calendario y clasificaciones): <a href="https://lol.fandom.com" target="_blank" rel="noopener">Leaguepedia</a>, CC BY-SA 3.0. Escudos de los equipos y logos de la LCK y la LPL: los de Leaguepedia, marcas de sus dueños, enlazados para identificar a cada uno.</li>
          <li>Plantillas, fichajes y rumores de LoL: Leaguepedia (convocatorias de cada torneo, cambios oficiales y rumores, cada uno con la fuente que cita, como Sheep Esports o X).</li>
          <li>Logos de la LEC (dominio público) y la LCS (dominio público): Wikimedia Commons.</li>
        </ul>
      </div>
    </section>
    <sh-pie />
  `,
})
export class CreditosPage {
  protected readonly sonido = inject(SonidoService);
  private readonly store = inject(DatosStore);
  protected readonly estadios = computed(() => Object.values(this.store.estadios()).sort((a, b) => a.estadio.localeCompare(b.estadio, 'es')));
  protected readonly caras = computed(() => Object.entries(this.store.caras().personas).map(([nombre, c]) => ({ nombre, ...c })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
  /** Archivos de sonido que no aparecen en ningún creditos.txt. */
  protected readonly sinCredito = computed(() => {
    const m = this.sonido.manifiesto();
    if (!m) return [];
    const todos = [...Object.values(m.musica).flat(), ...Object.values(m.efectos).flatMap((e) => [...(e?.llegada ?? []), ...(e?.clic ?? [])])];
    const nombres = todos.filter((u): u is string => !!u).map((u) => decodeURIComponent(u.split('/').pop()!));
    return nombres.filter((n) => !m.creditos.some((c) => c.includes(n)));
  });
}
