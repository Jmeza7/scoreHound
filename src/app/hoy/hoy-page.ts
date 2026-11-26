import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { DESPLAZAMIENTO, claveDia } from '../datos/agrupar';
import { Reloj, hora } from '../datos/formato';
import { Deporte, INFO_LIGA, Partido } from '../datos/tipos';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';

const DEPORTES_HOY = ['futbol', 'nba', 'nfl', 'lol'] as const;
const NOMBRE: Record<string, string> = { todos: 'Todos', futbol: 'Fútbol', nba: 'NBA', nfl: 'NFL', lol: 'LoL' };
// Colores bien distintos entre sí (los acentos de la portada son casi todos naranjas y aquí van juntos).
const TINTE: Record<string, string> = { futbol: '#3ecf7a', nba: '#f0a019', nfl: '#5aa9ff', lol: '#c79b3b' };
const fHoy = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'long', day: 'numeric', month: 'long' });

/**
 * «Hoy»: todo lo que se juega hoy, sea del deporte que sea, en tarjetas: lo que está en juego, lo que queda y lo que ya
 * ha terminado (lo pidió Juan, 26 nov 2026). El día es el de Madrid; en NBA y NFL, la noche (un partido a las 2:00 es
 * de hoy hasta la mañana). Con el reloj de 30 s, al cambiar el día la página pasa sola al siguiente.
 */
@Component({
  selector: 'main[sh-hoy]',
  host: { id: 'top', class: 'app fantasy', '(window:scroll)': 'vista.set(null)', '(document:click)': 'vista.set(null)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Barra, Pie, RouterLink],
  template: `
    <sh-barra />
    <section class="fx hoy-pag" aria-labelledby="hoy-h">
      <header class="hoy-pag__cab">
        <!-- la o de «Hoy» es un ojo del sabueso, como en «Lo último» del menú -->
        <h1 id="hoy-h" class="hoy-pag__h"><span class="sr-only">Hoy</span><span aria-hidden="true">H<svg class="noche__o noche__o--d" viewBox="0 0 40 24"><path class="noche__o-iris" d="M38 3 L2 19 Q9 23.5 20 22 Q33 20 38 3 Z" /><path class="noche__o-pupila" d="M19 10 Q22.5 14.5 18.5 19" /></svg>y</span></h1>
        <div class="hoy-pag__datos">
          <p class="hoy-pag__fecha">{{ fecha() }}</p>
          <p class="hoy-pag__frase">{{ frase() }}</p>
        </div>
      </header>
      @if (linea(); as ln) {
        <!-- el día de un vistazo: cada partido en su hora, del color de su deporte, y la raya de «ahora» -->
        <div class="hoy-pag__dia" #dia aria-hidden="true" (scroll)="vista.set(null)" [class.es-arrastre]="arrastrando()" (pointerdown)="empieza($event)" (pointermove)="mueve($event)" (pointerup)="suelta()" (pointerleave)="suelta()">
          <div class="hoy-pag__pista" [style.--filas]="ln.filas" [style.--horas]="ln.horasTotal">
            @for (h of ln.horas; track h.x) { <span class="hoy-pag__hora" [style.left.%]="h.x">{{ h.txt }}</span> }
            @for (m of ln.marcas; track m.p.id) {
              <button type="button" class="hoy-pag__marca" [attr.data-estado]="m.p.estado" [style.left.%]="m.x" [style.--fila]="m.fila" [style.--tinte]="tinte[deporte(m.p)]" (pointerenter)="ver($event, m.p)" (pointerleave)="$event.pointerType === 'mouse' && vista.set(null)" (click)="fijar($event, m.p)" tabindex="-1"></button>
            }
            @if (ln.ahora !== null) { <span class="hoy-pag__ahora" [style.left.%]="ln.ahora"><b>Ahora</b></span> }
          </div>
        </div>
      }
      @if (vista(); as v) {
        <!-- al pasar por un punto: su partido en pequeño (fuera de la línea, que recorta lo que sobresale) -->
        <div class="hoy-pag__globo" aria-hidden="true" [style.left.px]="v.x" [style.top.px]="v.y" [style.--tinte]="tinte[deporte(v.p)]">
          <p class="hoy-pag__globo-cab" [class.vivo]="v.p.estado === 'en_juego'"><img [src]="info[v.p.liga].logo" alt="" />{{ info[v.p.liga].corto }} · {{ cuando(v.p) }}</p>
          @for (l of lados; track l) {
            <p class="hoy-pag__globo-eq" [class.pierde]="pierde(v.p, l)">
              @if (equipo(v.p[l].equipo)?.escudo; as e) { <img [src]="e" alt="" /> } @else { <span></span> }
              <span>{{ corto(v.p[l].equipo) }}</span><b>{{ v.p[l].marcador ?? '' }}</b>
            </p>
          }
        </div>
      }
      @if (deportes().length > 1) {
        <div class="noche__filtro hoy-pag__filtro" role="group" aria-label="Filtrar por deporte">
          @for (d of ['todos'].concat(deportes()); track d) {
            <button type="button" [attr.aria-pressed]="filtro() === d" [style.--tinte]="tinte[d]" (click)="filtro.set($any(d))">@if (d !== 'todos') { <i class="hoy-pag__punto" aria-hidden="true"></i> }{{ nombre[d] }}<small>{{ cuantos(d) }}</small></button>
          }
        </div>
      }
      @if (store.carga() === 'cargando') {
        <p class="vacio">Rastreando los partidos de hoy…</p>
      }
      @for (b of bloques(); track b.titulo) {
        <section class="hoy-pag__bloque" [attr.aria-label]="b.titulo">
          <h2 class="fx__h hoy-pag__bh">{{ b.titulo }} <span>{{ b.partidos.length }} · {{ b.sub }}</span></h2>
          <ul class="tarjetas">
            @for (p of b.partidos; track p.id; let i = $index) {
              <li class="tarjeta hoy-pag__tarjeta" [style.--i]="i" [style.--tinte]="tinte[deporte(p)]" [attr.data-estado]="p.estado" [class.es-proximo]="p.id === proximo()?.id">
                <a class="hoy-pag__enlace" routerLink="/" [queryParams]="{ d: deporte(p), p: p.id }" [attr.aria-label]="resumen(p)">
                  <p class="tarjeta__cuando" [class.vivo]="p.estado === 'en_juego'"><img [src]="info[p.liga].logo" alt="" />{{ info[p.liga].corto }} · {{ cuando(p) }}@if (p.id === proximo()?.id) { <b class="hoy-pag__pronto">{{ falta(p) }}</b> }</p>
                  @for (l of lados; track l) {
                    <div class="tarjeta__eq">
                      @if (equipo(p[l].equipo)?.escudo; as e) { <img [src]="e" alt="" /> } @else { <span class="tarjeta__hueco"></span> }
                      <span class="tarjeta__nombre" [class.pierde]="pierde(p, l)">{{ equipo(p[l].equipo)?.nombre ?? '?' }}</span>
                      <span class="tarjeta__m">{{ p[l].marcador ?? '' }}</span>
                    </div>
                  }
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        @if (store.carga() === 'listo') { <p class="vacio">Hoy no se juega nada{{ filtro() === 'todos' ? '' : ' de ' + nombre[filtro()] }}. El sabueso aprovecha para dormir la siesta.</p> }
      }
    </section>
    <sh-pie />
  `,
})
export class HoyPage {
  protected readonly store = inject(DatosStore);
  private readonly reloj = inject(Reloj);
  /**
   * ?demo=domingo: la página como estaba el domingo pasado a las 12:00 (o a la hora de ?hora=17:30), con sus partidos
   * reales: lo que empezó antes de esa hora sale terminado o en juego (con el marcador final), y lo de después, por
   * jugar. Solo para ver cómo queda un día cargado; no toca nada guardado.
   */
  readonly demo = input<string>();
  readonly hora = input<string>();
  private readonly ahora = computed(() => {
    if (this.demo() !== 'domingo') return this.reloj.ahora();
    const hoy = new Date(this.reloj.ahora());
    const domingo = new Date(hoy.getTime() - (hoy.getDay() || 7) * 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    const [h, m] = (this.hora() ?? '12:00').split(':');
    return Date.parse(`${domingo}T${h.padStart(2, '0')}:${(m ?? '00').padStart(2, '0')}:00+01:00`);
  });
  /** En la demo, el estado de cada partido según la hora simulada (lo que dura: fútbol 2 h, NBA 2,5 h y NFL 3,25 h). */
  private enDemo(p: Partido): Partido {
    if (this.demo() !== 'domingo') return p;
    const t = Date.parse(p.inicio);
    const dura = { futbol: 2, nba: 2.5, nfl: 3.25, lol: 1 }[this.deporte(p)] * 3_600_000;
    const ahora = this.ahora();
    if (t > ahora) return { ...p, estado: 'programado', detalle: null, local: { ...p.local, marcador: null }, visitante: { ...p.visitante, marcador: null } };
    if (ahora - t < dura) return { ...p, estado: 'en_juego', detalle: 'En juego (demo)' };
    return p;
  }
  protected readonly info = INFO_LIGA;
  protected readonly nombre = NOMBRE;
  protected readonly tinte = TINTE;
  protected readonly horaDe = hora;
  protected readonly lados = ['local', 'visitante'] as const;
  protected readonly filtro = signal<'todos' | Deporte>('todos');

  protected readonly fecha = computed(() => {
    const t = fHoy.format(this.ahora()) + (this.demo() === 'domingo' ? ' (demo)' : '');
    return t.charAt(0).toUpperCase() + t.slice(1);
  });

  /** Los partidos de hoy de todos los deportes (cancelados y aplazados fuera), por hora. */
  protected readonly todos = computed(() => {
    const ahora = this.ahora();
    const hoy = (d: Deporte) => new Date(ahora - DESPLAZAMIENTO[d] * 3_600_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
    return this.store
      .todos()
      .filter((p) => p.estado !== 'cancelado' && p.estado !== 'aplazado' && claveDia(p, this.deporte(p)) === hoy(this.deporte(p)))
      .map((p) => this.enDemo(p))
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  });
  protected readonly deportes = computed(() => DEPORTES_HOY.filter((d) => this.todos().some((p) => this.deporte(p) === d)));
  protected cuantos(d: string): number {
    return d === 'todos' ? this.todos().length : this.todos().filter((p) => this.deporte(p) === d).length;
  }

  /** En juego, por jugar y terminados (los terminados, el último arriba). */
  protected readonly bloques = computed(() => {
    const f = this.filtro();
    const ps = this.todos().filter((p) => f === 'todos' || this.deporte(p) === f);
    return [
      { titulo: 'En juego', sub: 'el sabueso no parpadea', partidos: ps.filter((p) => p.estado === 'en_juego') },
      { titulo: 'Por jugar', sub: 'lo que viene', partidos: ps.filter((p) => p.estado === 'programado') },
      { titulo: 'Terminados', sub: 'ya rastreados', partidos: ps.filter((p) => p.estado === 'final').reverse() },
    ].filter((b) => b.partidos.length);
  });
  private readonly visibles = computed(() => this.todos().filter((p) => this.filtro() === 'todos' || this.deporte(p) === this.filtro()));
  /** El siguiente que empieza (lleva «en 2 h 15 min»). */
  protected readonly proximo = computed(() => this.visibles().find((p) => p.estado === 'programado') ?? null);

  /** Una frase con lo que hay, con algo de humor (como el resto de scoreHound). */
  protected readonly frase = computed(() => {
    const ps = this.visibles();
    const vivos = ps.filter((p) => p.estado === 'en_juego').length;
    const quedan = ps.filter((p) => p.estado === 'programado').length;
    const sig = this.proximo();
    if (!ps.length) return 'Día de descanso: el sabueso no encuentra rastro de partidos.';
    if (vivos) return `${vivos} ${vivos === 1 ? 'partido en juego' : 'partidos en juego'} ahora mismo${quedan ? ` y ${quedan} por llegar` : ''}. El sabueso no parpadea.`;
    if (sig) return `${ps.length} ${ps.length === 1 ? 'partido' : 'partidos'} en el radar. El primero, ${this.corto(sig.local.equipo)} – ${this.corto(sig.visitante.equipo)}, ${this.falta(sig)}.`;
    return `Todo terminado por hoy: ${ps.length} ${ps.length === 1 ? 'resultado rastreado' : 'resultados rastreados'}. El sabueso ya puede dormir.`;
  });

  /** La línea del día: de la primera hora con partido a la última (más lo que dura), al menos 6 h. */
  protected readonly linea = computed(() => {
    const ps = this.visibles();
    if (!ps.length) return null;
    const H = 3_600_000;
    const ts = ps.map((p) => Date.parse(p.inicio));
    const ahora = this.ahora();
    // Si aún no ha empezado nada, la línea arranca ahora: se ve cuánto falta.
    const t0 = Math.floor(Math.min(...ts, ahora) / H) * H;
    const t1 = Math.max(Math.ceil(Math.max(...ts) / H) * H + 2 * H, t0 + 6 * H);
    const x = (t: number) => ((t - t0) / (t1 - t0)) * 100;
    const horas = [];
    for (let t = t0; t <= t1; t += H) horas.push({ x: x(t), txt: hora(new Date(t).toISOString()) });
    // Partidos a la misma hora (o casi): uno debajo de otro, hasta seis filas.
    const ocupadas: number[][] = [[], [], [], [], [], []];
    const marcas = ps.map((p, i) => {
      const xi = x(ts[i]);
      // Con menos de 25 min entre dos, el segundo va debajo.
      const fila = Math.max(0, ocupadas.findIndex((f) => f.every((o) => Math.abs(o - ts[i]) > 25 * 60_000)));
      ocupadas[fila].push(ts[i]);
      return { p, x: xi, fila };
    });
    return { horas, marcas, horasTotal: (t1 - t0) / H, filas: Math.max(...marcas.map((m) => m.fila)) + 1, ahora: ahora >= t0 && ahora <= t1 ? x(ahora) : null };
  });

  /** La línea del día se desliza de lado: al cargar (y al cambiar de filtro), «ahora» queda a un tercio, con lo terminado a la izquierda. */
  private readonly dia = viewChild<ElementRef<HTMLElement>>('dia');
  private readonly centrar = effect(() => {
    const el = this.dia()?.nativeElement;
    const ln = this.linea();
    this.filtro();
    if (!el || !ln) return;
    requestAnimationFrame(() => {
      const pista = el.firstElementChild as HTMLElement;
      // Sin «ahora» en la línea es que el día ya acabó: se ve el final.
      const x = ((ln.ahora ?? 100) / 100) * pista.offsetWidth;
      el.scrollLeft = Math.max(0, x - el.clientWidth / 3);
    });
  });

  /** El partido del punto bajo el ratón, y dónde pintar su tarjeta (encima del punto, sin salirse de la pantalla). */
  protected readonly vista = signal<{ p: Partido; x: number; y: number } | null>(null);
  protected ver(e: PointerEvent, p: Partido): void {
    if (e.pointerType === 'mouse' && !this.arrastrando()) this.mostrar(e.target as HTMLElement, p);
  }
  /** Al tocar un punto (también en el móvil, que no tiene hover): su tarjeta, sin salir de la página. Tocar fuera la cierra. */
  protected fijar(e: MouseEvent, p: Partido): void {
    e.stopPropagation();
    this.mostrar(e.currentTarget as HTMLElement, p);
  }
  private mostrar(el: HTMLElement, p: Partido): void {
    const r = el.getBoundingClientRect();
    this.vista.set({ p, x: Math.min(Math.max(r.left + r.width / 2, 120), innerWidth - 120), y: r.top - 10 });
  }

  /** Con ratón, la línea también se arrastra; mientras se arrastra, los puntos no se pueden pulsar (no abre un partido sin querer). */
  private arrastre: { x: number; s: number } | null = null;
  protected readonly arrastrando = signal(false);
  protected empieza(e: PointerEvent): void {
    if (e.pointerType === 'mouse') this.arrastre = { x: e.clientX, s: (e.currentTarget as HTMLElement).scrollLeft };
  }
  protected mueve(e: PointerEvent): void {
    if (!this.arrastre) return;
    const dx = e.clientX - this.arrastre.x;
    if (Math.abs(dx) > 4) this.arrastrando.set(true);
    if (this.arrastrando()) (e.currentTarget as HTMLElement).scrollLeft = this.arrastre.s - dx;
  }
  protected suelta(): void {
    this.arrastre = null;
    setTimeout(() => this.arrastrando.set(false));
  }

  /** «en 2 h 15 min», «en 20 min» o «empezando». */
  protected falta(p: Partido): string {
    const min = Math.round((Date.parse(p.inicio) - this.ahora()) / 60_000);
    if (min <= 0) return 'empezando';
    const h = Math.floor(min / 60);
    return `en ${h ? `${h} h ` : ''}${min % 60 ? `${min % 60} min` : ''}`.trim().replace(/ /g, ' ');
  }
  protected corto(id: string): string {
    return this.equipo(id)?.corto ?? '?';
  }

  protected deporte(p: Partido): Deporte {
    return INFO_LIGA[p.liga].deporte;
  }
  protected equipo(id: string) {
    return this.store.equipo(id);
  }
  protected cuando(p: Partido): string {
    if (p.estado === 'en_juego') return p.detalle ?? 'En juego';
    if (p.estado === 'final') return p.detalle ?? 'Final';
    return hora(p.inicio);
  }
  protected pierde(p: Partido, l: 'local' | 'visitante'): boolean {
    const otro = l === 'local' ? 'visitante' : 'local';
    return p.estado === 'final' && (p[l].marcador ?? 0) < (p[otro].marcador ?? 0);
  }
  protected resumen(p: Partido): string {
    const n = (id: string) => this.equipo(id)?.nombre ?? '?';
    const m = p.local.marcador !== null ? ` ${p.local.marcador}-${p.visitante.marcador}` : '';
    return `${INFO_LIGA[p.liga].nombre}, ${this.cuando(p)}: ${n(p.local.equipo)} contra ${n(p.visitante.equipo)}${m}. Abrir el partido`;
  }
}
