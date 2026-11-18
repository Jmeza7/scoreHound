import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { InicioJuegoService } from '../datos/inicio-juego.service';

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
    <dialog #dlg class="app juego" [class.juego--lista]="lista()" [class.juego--intro]="fase() === 'intro'" [class.juego--menu]="fase() === 'menu'" [class.juego--sale]="elegida() !== null"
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
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly marca = viewChild.required<ElementRef<HTMLElement>>('marca');
  protected readonly cartas = CARTAS;
  protected readonly rastreo = RASTREO;
  /** «intro»: la secuencia entera; «menu»: las cartas se reparten rápido (desde la barra o al saltar la intro). */
  protected readonly fase = signal<'intro' | 'menu'>(this.servicio.modo() === 'intro' ? 'intro' : 'menu');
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
      if (this.fase() === 'intro') this.temporizador = setTimeout(() => this.listaYa(), reducido() ? 0 : DURACION_INTRO);
      else this.enfocarPrimera();
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  /** Un clic o una tecla durante la intro la salta; ya en el menú, un clic en el fondo no hace nada. */
  protected saltar(): void {
    if (!this.lista()) this.alMenu();
  }

  protected teclaGlobal(e: KeyboardEvent): void {
    if (!this.lista() && e.key !== 'Escape' && e.key !== 'Tab') {
      e.preventDefault();
      this.alMenu();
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
