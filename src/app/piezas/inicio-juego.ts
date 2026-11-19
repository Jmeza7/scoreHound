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
      @if (noche(); as n) {
        <!-- «Mientras dormías»: los resultados de la noche de todos los deportes, como el marcador final de un juego -->
        <section class="noche" aria-labelledby="noche-h">
          <div class="noche__cab">
            @if (n.titulo === 'Mientras dormías') {
              <!-- el sabueso de la intro, dormido, que se despierta de golpe al ver los resultados -->
              <span class="noche__hound" aria-hidden="true">
                <img src="img/logo/scorehound-480.webp" alt="" width="480" height="270" />
                <i class="noche__parpado noche__parpado--i"></i><i class="noche__parpado noche__parpado--d"></i>
                <i class="noche__brillo noche__brillo--i"></i><i class="noche__brillo noche__brillo--d"></i>
                <b class="noche__z">z</b><b class="noche__z noche__z--2">z</b><b class="noche__z noche__z--3">Z</b>
                <b class="noche__susto">!</b>
              </span>
              <h2 class="noche__h" id="noche-h">{{ n.titulo }}</h2>
            } @else {
              <!-- «Lo último», con las dos oes convertidas en los ojos del sabueso, que miran a un lado y a otro -->
              <h2 class="noche__h noche__h--ojos" id="noche-h"><span class="sr-only">Lo último</span><span aria-hidden="true">L<i class="noche__o"><i></i></i> últim<i class="noche__o"><i></i></i></span></h2>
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
    const orden = (a: Partido, b: Partido) => (b.importancia?.puntos ?? 0) - (a.importancia?.puntos ?? 0) || b.inicio.localeCompare(a.inicio);
    const grupos = new Map<string, Partido[]>();
    for (const p of [...lista].sort(orden)) grupos.set(INFO_LIGA[p.liga].deporte, [...(grupos.get(INFO_LIGA[p.liga].deporte) ?? []), p]);
    const colas = [...grupos.values()].sort((x, y) => orden(x[0], y[0]));
    const repartido: Partido[] = [];
    while (repartido.length < 10 && colas.some((c) => c.length)) for (const c of colas) if (c.length && repartido.length < 10) repartido.push(c.shift()!);
    lista = repartido;
    const h = Number(new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', hourCycle: 'h23' }).format(ahora));
    const noche = finales(14).length > 0;
    return { titulo: h >= 5 && h < 14 && noche ? 'Mientras dormías' : 'Lo último', horas: noche ? 'últimas 14 h' : 'últimas 48 h', partidos: lista };
  });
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
