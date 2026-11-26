import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { InicioJuegoService } from '../datos/inicio-juego.service';
import { DatosStore } from '../datos/datos.store';
import { INFO_LIGA, Partido } from '../datos/tipos';

interface Carta {
  id: 'futbol' | 'nba' | 'nfl' | 'fantasy' | 'lol';
  nombre: string;
  sub: string;
  logos: string[];
  /** El color de la carta al enfocarla (el acento de cada deporte en la portada). */
  tinte: string;
  pronto?: boolean;
}

const CARTAS: Carta[] = [
  { id: 'futbol', nombre: 'Fútbol', sub: 'LaLiga · Premier · Championship · Champions', logos: ['img/ligas/laliga.png', 'img/ligas/premier-oscuro.png', 'img/ligas/champions-oscuro.png', 'img/ligas/championship.png'], tinte: '#fd4610' },
  { id: 'nba', nombre: 'NBA', sub: 'Resultados, clasificación y play-in', logos: ['img/ligas/nba.png'], tinte: '#f0a019' },
  { id: 'nfl', nombre: 'NFL', sub: 'Semana a semana y playoffs', logos: ['img/ligas/nfl.png'], tinte: '#ee4559' },
  { id: 'fantasy', nombre: 'Fantasy', sub: 'Tu liga de Sleeper en directo', logos: ['img/sleeper/robot.png'], tinte: '#3fd6c0' },
  { id: 'lol', nombre: 'LoL Esports', sub: 'Mundial, MSI, LCS, LEC, LCK y LPL', logos: ['img/lol/league-of-legends.svg'], tinte: '#c79b3b' },
];

/** Los logos que pasan por la tragaperras mientras el sabueso «rastrea». */
const RASTREO = ['img/ligas/laliga.png', 'img/ligas/premier-oscuro.png', 'img/ligas/champions-oscuro.png', 'img/ligas/nba.png', 'img/ligas/nfl.png', 'img/sleeper/robot.png', 'img/lol/league-of-legends.svg'];

/** Lo que dura la intro completa hasta que las cartas se pueden pulsar (coincide con juego.css). */
const DURACION_INTRO = 3000;
const DURACION_SALIDA = 340;

/**
 * El inicio tipo videojuego (fase 5B). Coreografía en cuatro actos, toda en CSS (src/juego.css):
 * los ojos se encienden, el lobo y el rótulo aparecen, el logo gira y pasan las ligas como en una
 * tragaperras, y el logo sube mientras se reparten las cartas. Se salta con un clic, una tecla o «Saltar».
 * Con prefers-reduced-motion, todo es un fundido.
 */
@Component({
  selector: 'sh-inicio-juego',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="app juego" [class.juego--lista]="lista()" [class.juego--puerta]="fase() === 'puerta'" [class.juego--intro]="fase() === 'intro'" [class.juego--menu]="fase() === 'menu'" [class.juego--sale]="elegida() !== null"
      aria-label="Elige dónde entrar" (cancel)="$event.preventDefault(); cerrar()" (click)="saltar()" (keydown)="teclaGlobal($event)">
      <div class="juego__luz" aria-hidden="true"></div>
      <div class="juego__marca" #marca aria-hidden="true">
        <div class="juego__logo">
          <img class="juego__lobo" src="img/logo/scorehound-1200.webp" alt="" width="1200" height="676" />
          <img class="juego__rotulo" src="img/logo/scorehound-1200.webp" alt="" width="1200" height="676" />
          <span class="juego__ojo juego__ojo--i"></span><span class="juego__ojo juego__ojo--d"></span>
        </div>
        <div class="juego__rastreo">
          @for (l of rastreo; track l; let i = $index) { <img [src]="l" alt="" [style.--n]="i" /> }
        </div>
      </div>
      <h1 class="sr-only">scoreHound</h1>
      @if (fase() === 'puerta') { <p class="juego__puerta">Toca para entrar</p> }
      @if (noche(); as n) {
        <!-- «Mientras dormías»: los resultados de la noche de todos los deportes, como el marcador final de un juego -->
        <section class="noche" [class.noche--filtrada]="filtrado()" aria-labelledby="noche-h">
          <div class="noche__cab">
            @if (n.titulo === 'Lo último') {
              <!-- «Lo último», en el bosque: las letras salen de la oscuridad entre pinos y niebla, y las dos oes son
                   los ojos del logo (rasgados, naranjas, con la pupila en rendija), lo primero que se ve -->
              <h2 class="noche__h noche__h--bosque" id="noche-h">
                <svg class="noche__bosque" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden="true">
                  <path class="noche__pinos noche__pinos--lejos" d="M-10 60 L-6.5 42.9 L-8.4 42.9 L-4.2 31.4 L-5.7 31.4 L-0.3 21.9 L5.2 31.4 L3.6 31.4 L7.9 42.9 L5.9 42.9 L9 60 Z M5 60 L8.7 43.3 L6.7 43.3 L11.1 32.1 L9.5 32.1 L15.0 22.9 L20.5 32.1 L18.9 32.1 L23.2 43.3 L21.2 43.3 L25 60 Z M19 60 L21.7 43.3 L20.1 43.3 L23.7 32.1 L22.4 32.1 L26.9 22.8 L31.5 32.1 L30.2 32.1 L33.7 43.3 L32.1 43.3 L35 60 Z M30 60 L34.5 46.6 L32.2 46.6 L37.4 37.7 L35.5 37.7 L42.1 30.3 L48.6 37.7 L46.8 37.7 L51.9 46.6 L49.6 46.6 L54 60 Z M45 60 L47.7 40.8 L46.2 40.8 L49.5 28.1 L48.3 28.1 L52.6 17.4 L56.8 28.1 L55.6 28.1 L58.9 40.8 L57.4 40.8 L60 60 Z M56 60 L58.5 39.4 L57.1 39.4 L60.3 25.7 L59.1 25.7 L63.2 14.3 L67.2 25.7 L66.1 25.7 L69.3 39.4 L67.8 39.4 L70 60 Z M67 60 L71.3 42.4 L69.2 42.4 L74.0 30.7 L72.2 30.7 L78.3 20.9 L84.4 30.7 L82.7 30.7 L87.5 42.4 L85.3 42.4 L89 60 Z M80 60 L82.8 43.1 L81.4 43.1 L84.5 31.9 L83.4 31.9 L87.4 22.5 L91.3 31.9 L90.2 31.9 L93.3 43.1 L91.9 43.1 L94 60 Z M88 60 L91.2 45.4 L89.6 45.4 L93.2 35.7 L91.9 35.7 L96.4 27.6 L101.0 35.7 L99.7 35.7 L103.3 45.4 L101.6 45.4 L105 60 Z M97 60 L100.9 43.8 L98.9 43.8 L103.2 33.1 L101.7 33.1 L107.2 24.1 L112.6 33.1 L111.1 33.1 L115.4 43.8 L113.4 43.8 L117 60 Z M112 60 L115.9 42.2 L113.9 42.2 L118.3 30.4 L116.7 30.4 L122.4 20.5 L128.0 30.4 L126.4 30.4 L130.9 42.2 L128.8 42.2 L132 60 Z M126 60 L129.9 43.7 L127.7 43.7 L132.5 32.8 L130.7 32.8 L136.9 23.8 L143.0 32.8 L141.3 32.8 L146.1 43.7 L143.9 43.7 L148 60 Z M140 60 L144.2 39.3 L141.6 39.3 L147.3 25.6 L145.2 25.6 L152.5 14.1 L159.8 25.6 L157.7 25.6 L163.4 39.3 L160.8 39.3 L165 60 Z M159 60 L163.3 44.8 L161.0 44.8 L166.0 34.7 L164.2 34.7 L170.5 26.3 L176.8 34.7 L175.0 34.7 L179.9 44.8 L177.7 44.8 L182 60 Z M173 60 L176.0 46.8 L174.3 46.8 L178.1 38.1 L176.7 38.1 L181.6 30.7 L186.5 38.1 L185.1 38.1 L189.0 46.8 L187.2 46.8 L190 60 Z M186 60 L189.2 40.5 L187.4 40.5 L191.5 27.6 L190.0 27.6 L195.3 16.8 L200.5 27.6 L199.0 27.6 L203.2 40.5 L201.3 40.5 L205 60 Z M198 60 L202.6 40.5 L200.1 40.5 L205.7 27.6 L203.6 27.6 L210.8 16.7 L217.9 27.6 L215.9 27.6 L221.5 40.5 L218.9 40.5 L224 60 Z M212 60 L215.0 40.0 L213.4 40.0 L217.0 26.7 L215.7 26.7 L220.3 15.6 L224.9 26.7 L223.6 26.7 L227.2 40.0 L225.6 40.0 L229 60 Z M223 60 L227.7 44.2 L225.1 44.2 L230.8 33.6 L228.7 33.6 L236.0 24.8 L243.2 33.6 L241.1 33.6 L246.8 44.2 L244.2 44.2 L249 60 Z M238 60 L241.6 41.1 L239.4 41.1 L244.2 28.5 L242.5 28.5 L248.5 18.0 L254.5 28.5 L252.8 28.5 L257.5 41.1 L255.4 41.1 L259 60 Z M251 60 L253.7 44.7 L252.2 44.7 L255.5 34.5 L254.3 34.5 L258.5 26.0 L262.8 34.5 L261.6 34.5 L264.9 44.7 L263.4 44.7 L266 60 Z M263 60 L267.1 46.4 L264.8 46.4 L269.8 37.4 L268.0 37.4 L274.5 29.9 L280.9 37.4 L279.1 37.4 L284.2 46.4 L281.9 46.4 L286 60 Z M277 60 L279.8 46.9 L278.3 46.9 L281.6 38.2 L280.4 38.2 L284.7 30.9 L288.9 38.2 L287.7 38.2 L291.0 46.9 L289.5 46.9 L292 60 Z M288 60 L291.3 42.9 L289.7 42.9 L293.3 31.4 L292.0 31.4 L296.5 21.9 L301.0 31.4 L299.7 31.4 L303.3 42.9 L301.7 42.9 L305 60 Z M299 60 L302.1 41.5 L300.4 41.5 L304.0 29.1 L302.7 29.1 L307.3 18.8 L311.8 29.1 L310.5 29.1 L314.1 41.5 L312.5 41.5 L315 60 Z M309 60 L312.5 46.5 L310.4 46.5 L315.1 37.4 L313.4 37.4 L319.5 29.9 L325.6 37.4 L323.8 37.4 L328.6 46.5 L326.4 46.5 L330 60 Z M323 60 L325.8 45.2 L324.2 45.2 L327.8 35.4 L326.5 35.4 L331.1 27.1 L335.8 35.4 L334.4 35.4 L338.1 45.2 L336.4 45.2 L339 60 Z M336 60 L340.2 44.9 L337.9 44.9 L343.1 34.9 L341.2 34.9 L347.8 26.5 L354.4 34.9 L352.5 34.9 L357.7 44.9 L355.4 44.9 L360 60 Z M354 60 L357.2 44.2 L355.5 44.2 L359.2 33.7 L357.8 33.7 L362.5 24.9 L367.1 33.7 L365.8 33.7 L369.4 44.2 L367.8 44.2 L371 60 Z M367 60 L370.7 46.6 L368.6 46.6 L373.3 37.6 L371.6 37.6 L377.7 30.2 L383.8 37.6 L382.0 37.6 L386.8 46.6 L384.6 46.6 L389 60 Z M384 60 L387.1 45.3 L385.5 45.3 L389.1 35.5 L387.8 35.5 L392.4 27.4 L397.0 35.5 L395.7 35.5 L399.4 45.3 L397.7 45.3 L401 60 Z M396 60 L399.7 45.0 L397.9 45.0 L401.8 35.0 L400.4 35.0 L405.4 26.7 L410.4 35.0 L409.0 35.0 L412.9 45.0 L411.1 45.0 L414 60 Z M407 60 L409.3 42.7 L407.8 42.7 L411.2 31.1 L410.0 31.1 L414.2 21.5 L418.4 31.1 L417.2 31.1 L420.5 42.7 L419.0 42.7 L422 60 Z" />
                  <path class="noche__pinos noche__pinos--cerca" d="M-10 60 L-6.2 40.7 L-8.3 40.7 L-3.6 27.8 L-5.3 27.8 L0.6 17.1 L6.5 27.8 L4.9 27.8 L9.5 40.7 L7.4 40.7 L11 60 Z M4 60 L8.7 39.5 L6.1 39.5 L11.7 25.8 L9.7 25.8 L16.8 14.4 L24.0 25.8 L21.9 25.8 L27.5 39.5 L25.0 39.5 L30 60 Z M22 60 L26.2 42.7 L23.7 42.7 L29.1 31.2 L27.1 31.2 L34.0 21.6 L40.8 31.2 L38.8 31.2 L44.2 42.7 L41.8 42.7 L46 60 Z M36 60 L40.6 35.9 L38.1 35.9 L43.6 19.8 L41.6 19.8 L48.6 6.4 L55.5 19.8 L53.6 19.8 L59.0 35.9 L56.5 35.9 L61 60 Z M51 60 L54.3 36.7 L52.7 36.7 L56.3 21.2 L55.0 21.2 L59.5 8.3 L64.1 21.2 L62.8 21.2 L66.4 36.7 L64.7 36.7 L68 60 Z M64 60 L67.1 34.4 L65.5 34.4 L69.1 17.4 L67.8 17.4 L72.3 3.2 L76.9 17.4 L75.6 17.4 L79.2 34.4 L77.6 34.4 L81 60 Z M77 60 L80.6 40.1 L78.5 40.1 L83.1 26.9 L81.4 26.9 L87.4 15.9 L93.3 26.9 L91.6 26.9 L96.3 40.1 L94.2 40.1 L98 60 Z M89 60 L91.6 34.3 L90.2 34.3 L93.3 17.2 L92.2 17.2 L96.2 2.9 L100.3 17.2 L99.1 17.2 L102.3 34.3 L100.9 34.3 L103 60 Z M98 60 L101.9 41.9 L99.6 41.9 L104.5 29.9 L102.8 29.9 L109.0 19.8 L115.3 29.9 L113.5 29.9 L118.5 41.9 L116.2 41.9 L120 60 Z M115 60 L118.6 41.5 L116.5 41.5 L121.1 29.2 L119.4 29.2 L125.4 19.0 L131.3 29.2 L129.6 29.2 L134.3 41.5 L132.1 41.5 L136 60 Z M127 60 L131.4 44.0 L129.2 44.0 L134.1 33.3 L132.3 33.3 L138.7 24.3 L145.0 33.3 L143.2 33.3 L148.2 44.0 L145.9 44.0 L150 60 Z M141 60 L144.8 35.5 L142.8 35.5 L147.3 19.2 L145.7 19.2 L151.5 5.5 L157.3 19.2 L155.6 19.2 L160.2 35.5 L158.1 35.5 L162 60 Z M156 60 L158.8 34.8 L157.1 34.8 L160.9 18.0 L159.5 18.0 L164.4 4.0 L169.2 18.0 L167.8 18.0 L171.6 34.8 L169.9 34.8 L173 60 Z M166 60 L168.7 41.8 L167.2 41.8 L170.4 29.7 L169.2 29.7 L173.2 19.5 L177.2 29.7 L176.0 29.7 L179.2 41.8 L177.7 41.8 L180 60 Z M175 60 L178.1 42.8 L176.7 42.8 L179.9 31.3 L178.7 31.3 L182.9 21.8 L187.0 31.3 L185.8 31.3 L189.0 42.8 L187.6 42.8 L190 60 Z M185 60 L188.7 43.3 L186.6 43.3 L191.2 32.1 L189.5 32.1 L195.4 22.8 L201.2 32.1 L199.6 32.1 L204.2 43.3 L202.1 43.3 L206 60 Z M198 60 L202.8 34.1 L200.3 34.1 L205.7 16.9 L203.8 16.9 L210.7 2.5 L217.6 16.9 L215.6 16.9 L221.0 34.1 L218.6 34.1 L223 60 Z M216 60 L220.0 38.4 L217.7 38.4 L222.6 24.0 L220.9 24.0 L227.1 12.0 L233.3 24.0 L231.6 24.0 L236.5 38.4 L234.2 38.4 L238 60 Z M229 60 L231.6 44.5 L230.2 44.5 L233.3 34.2 L232.2 34.2 L236.2 25.6 L240.2 34.2 L239.1 34.2 L242.3 44.5 L240.8 44.5 L243 60 Z M240 60 L244.2 34.3 L242.0 34.3 L246.9 17.2 L245.1 17.2 L251.4 2.9 L257.7 17.2 L255.9 17.2 L260.8 34.3 L258.6 34.3 L263 60 Z M253 60 L256.6 39.5 L254.4 39.5 L259.1 25.8 L257.4 25.8 L263.5 14.4 L269.5 25.8 L267.8 25.8 L272.6 39.5 L270.4 39.5 L274 60 Z M269 60 L271.7 33.9 L269.9 33.9 L273.9 16.5 L272.4 16.5 L277.4 2.0 L282.4 16.5 L281.0 16.5 L284.9 33.9 L283.1 33.9 L286 60 Z M279 60 L282.3 36.7 L280.3 36.7 L284.8 21.2 L283.2 21.2 L288.9 8.3 L294.7 21.2 L293.0 21.2 L297.6 36.7 L295.5 36.7 L299 60 Z M295 60 L298.7 37.1 L296.4 37.1 L301.4 21.8 L299.6 21.8 L306.0 9.1 L312.4 21.8 L310.6 21.8 L315.6 37.1 L313.3 37.1 L317 60 Z M312 60 L316.2 40.9 L313.7 40.9 L319.2 28.2 L317.2 28.2 L324.2 17.6 L331.2 28.2 L329.2 28.2 L334.7 40.9 L332.2 40.9 L337 60 Z M330 60 L334.2 35.3 L331.7 35.3 L337.1 18.8 L335.1 18.8 L342.1 5.1 L349.0 18.8 L347.1 18.8 L352.5 35.3 L350.0 35.3 L355 60 Z M346 60 L350.2 35.4 L347.8 35.4 L353.0 19.0 L351.1 19.0 L357.7 5.3 L364.2 19.0 L362.4 19.0 L367.5 35.4 L365.2 35.4 L369 60 Z M362 60 L366.1 40.6 L363.9 40.6 L368.7 27.6 L366.9 27.6 L373.0 16.8 L379.0 27.6 L377.3 27.6 L382.0 40.6 L379.8 40.6 L384 60 Z M377 60 L381.0 43.8 L378.9 43.8 L383.6 33.1 L381.8 33.1 L387.8 24.1 L393.8 33.1 L392.1 33.1 L396.8 43.8 L394.6 43.8 L398 60 Z M392 60 L397.0 35.2 L394.4 35.2 L400.1 18.7 L398.0 18.7 L405.2 4.9 L412.5 18.7 L410.4 18.7 L416.1 35.2 L413.5 35.2 L418 60 Z" />
                </svg>
                <span class="sr-only">Lo último</span><span class="noche__titulo" aria-hidden="true"><span class="noche__letra">L</span><svg class="noche__o noche__o--i" viewBox="0 0 40 24"><path class="noche__o-iris" d="M2 3 L38 19 Q31 23.5 20 22 Q7 20 2 3 Z" /><path class="noche__o-pupila" d="M21 10 Q17.5 14.5 21.5 19" /></svg><span class="noche__letra"> últim</span><svg class="noche__o noche__o--d" viewBox="0 0 40 24"><path class="noche__o-iris" d="M38 3 L2 19 Q9 23.5 20 22 Q33 20 38 3 Z" /><path class="noche__o-pupila" d="M19 10 Q22.5 14.5 18.5 19" /></svg></span>
              </h2>
            } @else {
              <h2 class="noche__h" id="noche-h">{{ n.titulo }}</h2>
            }
            @if (n.deportes.length > 1) {
              <div class="noche__filtro" role="group" aria-label="Filtrar por deporte">
                @for (d of ['todos'].concat(n.deportes); track d) {
                  <button type="button" [attr.aria-pressed]="n.filtro === d" [attr.data-deporte]="d" (click)="$event.stopPropagation(); filtro.set($any(d)); filtrado.set(true)">{{ nombreDeporte[d] }}</button>
                }
              </div>
            }
            <small class="noche__n">{{ n.partidos.length }} {{ n.partidos.length === 1 ? 'resultado' : 'resultados' }} · {{ n.horas }}</small>
          </div>
          <ul class="noche__lista" role="list">
            @for (p of n.partidos; track p.id; let i = $index) {
              <li [style.--i]="i">
                <button type="button" class="noche__p" [attr.data-deporte]="deporteDe(p)" (click)="$event.stopPropagation(); abrirPartido(p)" [attr.aria-label]="resumen(p)">
                  <span class="noche__liga">{{ ligaCorta(p) }}<i>Final</i></span>
                  @for (l of lados; track l) {
                    <span class="noche__eq" [class.noche__eq--gana]="gana(p, l)">
                      @if (escudo(p[l].equipo); as s) { <img [src]="s" alt="" /> } @else { <span class="noche__abr">{{ abrev(p[l].equipo) }}</span> }
                      <b>{{ abrev(p[l].equipo) }}</b>
                      <span class="noche__m">{{ p[l].marcador }}</span>
                    </span>
                  }
                </button>
              </li>
            }
          </ul>
        </section>
      }
      <p class="juego__pide"><span>Elige dónde entrar</span></p>
      <ul class="juego__cartas" role="list" (keydown)="flechas($event)">
        @for (c of cartas; track c.id; let i = $index) {
          <li [style.--i]="i" [class.juego__carta-li--grande]="c.id === 'futbol'">
            <button type="button" class="juego__carta" [class.es-elegida]="elegida() === c.id" [style.--tinte]="c.tinte"
              [disabled]="c.pronto" [attr.aria-describedby]="'juego-sub-' + c.id" (click)="$event.stopPropagation(); elegir(c)">
              <span class="juego__escudos" [class.juego__escudos--ciclo]="c.logos.length > 1" [style.--total]="c.logos.length">
                @for (l of c.logos; track l; let j = $index) { <img [src]="l" alt="" [style.--j]="j" /> }
              </span>
              <span class="juego__nombre">{{ c.nombre }}</span>
              <span class="juego__sub" [id]="'juego-sub-' + c.id">{{ c.pronto ? 'Muy pronto' : c.sub }}</span>
            </button>
          </li>
        }
      </ul>
      @if (!lista()) {
        <button type="button" class="juego__saltar" (click)="$event.stopPropagation(); saltar()">Saltar</button>
      } @else {
        <button type="button" class="juego__saltar" (click)="$event.stopPropagation(); cerrar()">Cerrar</button>
      }
    </dialog>
  `,
})
export class InicioJuego {
  private readonly servicio = inject(InicioJuegoService);
  private readonly router = inject(Router);
  private readonly store = inject(DatosStore);
  protected readonly lados = ['local', 'visitante'] as const;

  /**
   * «Mientras dormías»: lo terminado en las últimas 14 horas en todas las competiciones, de lo más importante a lo
   * menos (como la portada), como mucho 10. Por la mañana se titula «Mientras dormías»; el resto del día, «Lo último».
   * Si en 14 horas no hay nada, mira 48; si tampoco, no sale. Los deportes se reparten por turnos (ver abajo).
   */
  protected readonly noche = computed(() => {
    if (this.store.carga() !== 'listo') return null;
    const ahora = Date.now();
    const finales = (horas: number) => this.store.todos().filter((p) => p.estado === 'final' && ahora - Date.parse(p.inicio) <= horas * 3_600_000 && Date.parse(p.inicio) <= ahora);
    let lista = finales(14);
    if (!lista.length) lista = finales(48);
    if (!lista.length) return null;
    // Reparto por deportes: lo más importante de cada uno primero y luego el resto, por turnos, hasta 10. Así una
    // noche cargada de NBA no deja fuera la jornada de LaLiga ni el domingo de la NFL.
    const deportes = (['futbol', 'nba', 'nfl', 'lol'] as const).filter((d) => lista.some((p) => INFO_LIGA[p.liga].deporte === d));
    const filtro = deportes.includes(this.filtro() as never) ? this.filtro() : 'todos';
    const orden = (a: Partido, b: Partido) => (b.importancia?.puntos ?? 0) - (a.importancia?.puntos ?? 0) || b.inicio.localeCompare(a.inicio);
    const grupos = new Map<string, Partido[]>();
    for (const p of [...lista].sort(orden)) grupos.set(INFO_LIGA[p.liga].deporte, [...(grupos.get(INFO_LIGA[p.liga].deporte) ?? []), p]);
    const colas = [...grupos.values()].sort((x, y) => orden(x[0], y[0]));
    const repartido: Partido[] = [];
    while (repartido.length < 10 && colas.some((c) => c.length)) for (const c of colas) if (c.length && repartido.length < 10) repartido.push(c.shift()!);
    // Con un deporte elegido en las pestañas, solo los suyos (también hasta 10).
    lista = filtro === 'todos' ? repartido : lista.filter((p) => INFO_LIGA[p.liga].deporte === filtro).sort(orden).slice(0, 10);
    const h = Number(new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', hourCycle: 'h23' }).format(ahora));
    const noche = finales(14).length > 0;
    return { titulo: h >= 5 && h < 14 && noche ? 'Mientras dormías' : 'Lo último', horas: noche ? 'últimas 14 h' : 'últimas 48 h', partidos: lista, deportes, filtro };
  });
  /** La pestaña elegida encima de «Lo último»: todos los deportes o uno. */
  protected readonly filtro = signal<'todos' | 'futbol' | 'nba' | 'nfl' | 'lol'>('todos');
  /** Tras tocar una pestaña, las fichas entran ya, sin esperar a la intro (si no, tardaban 2,5 s en salir). */
  protected readonly filtrado = signal(false);
  protected readonly nombreDeporte: Record<string, string> = { todos: 'Todos', futbol: 'Fútbol', nba: 'NBA', nfl: 'NFL', lol: 'LoL' };
  protected deporteDe(p: Partido): string {
    return INFO_LIGA[p.liga].deporte;
  }
  /** La etiqueta de la ficha: la competición; en LoL, «LoL» y la liga (Internacional no cabe junto a «Final»). */
  protected ligaCorta(p: Partido): string {
    const i = INFO_LIGA[p.liga];
    return i.deporte === 'lol' ? (p.liga === 'lolint' ? 'LoL' : `LoL ${i.corto}`) : i.corto;
  }
  protected escudo(id: string): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }
  protected abrev(id: string): string {
    const e = this.store.equipo(id);
    return e?.abrev || e?.corto || '?';
  }
  protected gana(p: Partido, l: 'local' | 'visitante'): boolean {
    const yo = p[l].marcador ?? 0;
    const el = p[l === 'local' ? 'visitante' : 'local'].marcador ?? 0;
    return yo > el;
  }
  protected resumen(p: Partido): string {
    const n = (id: string) => this.store.equipo(id)?.nombre ?? '?';
    return `${INFO_LIGA[p.liga].nombre}: ${n(p.local.equipo)} ${p.local.marcador}, ${n(p.visitante.equipo)} ${p.visitante.marcador}. Abrir el partido`;
  }
  /** Un resultado de la noche lleva a su partido en la portada (?d= y ?p=), con la misma salida que una carta. */
  protected abrirPartido(p: Partido): void {
    if (this.elegida()) return;
    this.elegida.set(INFO_LIGA[p.liga].deporte as Carta['id']);
    void this.router.navigate(['/'], { queryParams: { d: INFO_LIGA[p.liga].deporte, p: p.id } });
    this.temporizador = setTimeout(() => this.cerrar(), reducido() ? 120 : DURACION_SALIDA);
  }
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly marca = viewChild.required<ElementRef<HTMLElement>>('marca');
  protected readonly cartas = CARTAS;
  protected readonly rastreo = RASTREO;
  /** «intro»: la secuencia entera; «menu»: las cartas se reparten rápido (desde la barra o al saltar la intro). */
  /** «puerta»: antes de la intro, solo los ojos y «Toca para entrar»; ese toque deja sonar la música desde el principio (el navegador no deja sin él). */
  protected readonly fase = signal<'puerta' | 'intro' | 'menu'>(this.servicio.modo() === 'intro' ? 'puerta' : 'menu');
  /** Las cartas ya se pueden pulsar: al acabar la intro, al saltarla o desde el principio en el menú. */
  protected readonly lista = signal(this.servicio.modo() !== 'intro');
  protected readonly elegida = signal<Carta['id'] | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => {
      const d = this.dlg().nativeElement;
      // El logo nace en el centro de la pantalla y sube a su sitio: cuánto tiene que bajar para estar centrado.
      // Se mide con el diálogo ya abierto y con offsetTop, que no incluye la transformación de la propia animación.
      d.showModal();
      const m = this.marca().nativeElement;
      d.style.setProperty('--centro', `${Math.round(d.clientHeight / 2 - (m.offsetTop + m.offsetHeight / 2))}px`);
      if (this.fase() === 'menu') this.enfocarPrimera();
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  /** Un clic o una tecla durante la intro la salta; ya en el menú, un clic en el fondo no hace nada. */
  protected saltar(): void {
    if (this.fase() === 'puerta') this.entrar();
    else if (!this.lista()) this.alMenu();
  }

  protected teclaGlobal(e: KeyboardEvent): void {
    if (!this.lista() && e.key !== 'Escape' && e.key !== 'Tab') {
      e.preventDefault();
      this.saltar();
    }
  }

  /** Flechas para moverse por las cartas, como en el menú de un juego. */
  protected flechas(e: KeyboardEvent): void {
    if (!this.lista()) return;
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!paso) return;
    e.preventDefault();
    const botones = [...this.dlg().nativeElement.querySelectorAll<HTMLButtonElement>('.juego__carta:not(:disabled)')];
    const i = botones.indexOf(document.activeElement as HTMLButtonElement);
    botones[(i + paso + botones.length) % botones.length]?.focus();
  }

  protected elegir(c: Carta): void {
    if (c.pronto || this.elegida() || !this.lista()) return;
    this.elegida.set(c.id);
    // La página nueva se pinta debajo mientras la carta elegida crece y el resto se apaga.
    void (c.id === 'fantasy' ? this.router.navigate(['/fantasy']) : this.router.navigate(['/'], { queryParams: { d: c.id } }));
    this.temporizador = setTimeout(() => this.cerrar(), reducido() ? 120 : DURACION_SALIDA);
  }

  protected cerrar(): void {
    clearTimeout(this.temporizador);
    this.dlg().nativeElement.close();
    this.servicio.cerrar();
  }

  /** El toque en la puerta: empieza la intro (y, con ese mismo toque, su música). */
  private entrar(): void {
    this.fase.set('intro');
    this.temporizador = setTimeout(() => this.listaYa(), reducido() ? 0 : DURACION_INTRO);
  }

  /** Saltar la intro: las cartas se reparten ya, en versión rápida. */
  private alMenu(): void {
    this.fase.set('menu');
    this.listaYa();
  }

  private listaYa(): void {
    clearTimeout(this.temporizador);
    this.lista.set(true);
    this.enfocarPrimera();
  }

  private enfocarPrimera(): void {
    queueMicrotask(() => this.dlg().nativeElement.querySelector<HTMLButtonElement>('.juego__carta')?.focus({ preventScroll: true }));
  }
}

function reducido(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
