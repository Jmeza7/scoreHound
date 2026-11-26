import { ApplicationRef, ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { Reloj, dia, haceCuanto, hora } from '../datos/formato';
import { DEPORTES, Deporte, Equipo, FilaClasificacion, INFO_LIGA, LigaSlug, Noticia, Partido, ROLES_LOL, RolLol, campeonDe } from '../datos/tipos';
import { Corona } from '../piezas/corona';
import { SleeperService } from '../datos/sleeper.service';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';
import { FichaEquipoPieza } from '../piezas/ficha-equipo';
import { CuadroPlayoffs } from '../piezas/cuadro-playoffs';
import { CuadroLol } from '../piezas/cuadro-lol';
import { FichaPartido } from '../piezas/ficha-partido';
import type { Pestana } from '../piezas/ficha-equipo';
import { Cifra } from '../piezas/cifra';
import { Sabueso } from '../piezas/sabueso';
import { DirectoService, Tanto } from '../datos/directo.service';
import { DemoDirectoService } from '../datos/demo-directo.service';
import { usarMarcaDeporte } from '../piezas/marca-deporte';
import { SonidoService } from '../datos/sonido.service';
import { titular } from './titular';
import { DESPLAZAMIENTO, agrupar, claveDia, tituloDia } from '../datos/agrupar';
import { Calendario, DiaConPartidos } from '../piezas/calendario';

/** Fotos propias: solo cuando encajan con el partido. Si no, el escenario son los dos escudos. */
const FOTO_EQUIPO: Record<string, { src: string; alt: string; pos: string }> = {
  'futbol:83': { src: 'img/fotos/lamine-yamal.jpg', alt: 'Lamine Yamal conduce el balón con la selección española', pos: '50% 26%' },
  'futbol:86': { src: 'img/fotos/bernabeu.jpg', alt: 'El Santiago Bernabéu iluminado de noche', pos: '50% 50%' },
};
/** LoL: una foto por competición, de Wikimedia Commons (con su crédito en el escenario y en Créditos). */
const FOTO_LOL: Partial<Record<LigaSlug, { src: string; srcset: string; alt: string; pos: string; credito: string }>> = {
  lolint: { src: 'img/fotos/lol-lolint.jpg', srcset: 'img/fotos/lol-lolint.jpg 1280w, img/fotos/lol-lolint@2x.jpg 2400w', alt: 'El Pacific Coliseum de Vancouver durante el MSI 2025', pos: '50% 45%', credito: 'Foto: Yuet Man Lee, CC BY-SA 4.0, Wikimedia Commons' },
  lcs: { src: 'img/fotos/lol-lcs.jpg', srcset: 'img/fotos/lol-lcs.jpg 1280w, img/fotos/lol-lcs@2x.jpg 2400w', alt: 'El escenario del MSI 2025 en Vancouver', pos: '50% 50%', credito: 'Foto: Yuet Man Lee, CC BY-SA 4.0, Wikimedia Commons' },
  lec: { src: 'img/fotos/lol-lec.jpg', srcset: 'img/fotos/lol-lec.jpg 1280w, img/fotos/lol-lec@2x.jpg 1920w', alt: 'Fnatic en el escenario de las semifinales del Mundial 2015', pos: '50% 35%', credito: 'Foto: Bruce Liu, CC BY-SA 3.0, Wikimedia Commons' },
  lck: { src: 'img/fotos/lol-lck.jpg', srcset: 'img/fotos/lol-lck.jpg 1280w, img/fotos/lol-lck@2x.jpg 2400w', alt: 'El estadio del LoL Park, en Seúl, sede de la LCK', pos: '50% 40%', credito: 'Foto: Altostratus, CC BY-SA 4.0, Wikimedia Commons' },
  lpl: { src: 'img/fotos/lol-lpl.jpg', srcset: 'img/fotos/lol-lpl.jpg 1280w, img/fotos/lol-lpl@2x.jpg 2400w', alt: 'La final del Mundial 2017 en el Estadio Nacional de Pekín', pos: '50% 45%', credito: 'Foto: Richard Ye, CC BY-SA 2.0, Wikimedia Commons' },
};
const FOTO_DEPORTE: Partial<Record<Deporte, { src: string; alt: string; pos: string }>> = {
  nba: { src: 'img/fotos/nba-raptors-phoenix.jpg', alt: 'Salto inicial de un partido de la NBA en Phoenix', pos: '50% 40%' },
  nfl: { src: 'img/fotos/nfl-princeton-noche.jpg', alt: 'Partido nocturno de fútbol americano', pos: '50% 55%' },
};

/** Una escena del escenario: lo que hay que pintar para un partido. */
interface Escena {
  clave: string;
  partido: Partido;
  foto: { src: string; alt: string; pos: string; srcset?: string } | null;
  /** Crédito de la foto cuando lo pide su licencia (estadios de Commons). */
  credito: string | null;
  /** Los colores de los dos equipos, para teñir el escenario (local a la izquierda). */
  colores: [string, string];
  /** La noticia de ESPN o AS que habla de este partido o de sus equipos, si la hay. */
  noticia: Noticia | null;
}

/** Texto sin tildes ni mayúsculas, para comparar nombres de equipos con titulares. */
const plano = (t: string) => ` ${t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;

function leerModo(): string | null {
  try {
    return localStorage.getItem('sh-modo-partidos');
  } catch {
    return null;
  }
}

@Component({
  selector: 'main[sh-inicio]',
  host: { id: 'top', class: 'app' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Barra, Pie, FichaEquipoPieza, CuadroPlayoffs, CuadroLol, FichaPartido, Calendario, Cifra, Sabueso, Corona],
  templateUrl: './inicio-page.html',
})
export class InicioPage {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  private readonly reloj = inject(Reloj);
  protected readonly info = INFO_LIGA;
  /** El título si el equipo es el campeón de la temporada pasada de la liga que se ve (la corona). */
  protected campeon(equipo: string): string | null {
    return campeonDe(equipo, this.liga())[0] ?? null;
  }
  protected readonly dia = dia;
  protected readonly hora = hora;
  /** El zarpazo: cuatro garras en diagonal parten la escena que se va en cinco tiras (ver `zarpazo()`). */
  protected readonly zarpazo = zarpazo();
  protected readonly deportes = (['futbol', 'nba', 'nfl'] as const).map((id) => ({ id, nombre: DEPORTES[id].nombre }));

  // ---------------------------------------------------------------- lo elegido
  /** ?d=nba: desde otra página, la portada abre con ese deporte. */
  readonly d = input<string>();
  /** ?equipo=futbol:83: el buscador de la barra abre la ficha de ese equipo. */
  readonly equipo = input<string>();
  /** ?p=<id>: abre un partido concreto (desde «Mientras dormías» del inicio): su deporte, su liga y su escena. */
  readonly p = input<string>();
  private readonly router = inject(Router);
  private readonly inyector = inject(Injector);
  protected readonly deporte = signal<Deporte>('futbol');
  private readonly ligaElegida = signal<Partial<Record<Deporte, LigaSlug>>>({});
  protected readonly liga = computed<LigaSlug>(() => this.ligaElegida()[this.deporte()] ?? DEPORTES[this.deporte()].ligas[0]);
  protected readonly ligasDelDeporte = computed(() => DEPORTES[this.deporte()].ligas);
  protected readonly elegido = signal(0);

  private readonly sonido = inject(SonidoService);
  protected readonly nombreDeporte = computed(() => DEPORTES[this.deporte()].nombre);

  // ---------------------------------------------------------------- el partido que se convierte en escenario
  private readonly appRef = inject(ApplicationRef);
  /** Mientras dura la transición del partido al escenario no hay desgarro (los escudos ya cuentan el cambio). */
  private sinDesgarro = false;
  /**
   * Elegir un partido de la lista: sus escudos vuelan hasta el escenario (View Transition), en vez del desgarro.
   * En el móvil, si el escenario está fuera de la vista, sube hasta él. Sin soporte o con movimiento reducido, cambia sin más.
   */
  protected elegirPartido(i: number, ev: Event): void {
    if (i === this.elegido()) return;
    const escenario = document.querySelector<HTMLElement>('.escenario');
    if (escenario && escenario.getBoundingClientRect().bottom < 120) escenario.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };
    if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.elegido.set(i);
      return;
    }
    const nombres = ['vt-local', 'vt-visitante'];
    const de = [...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.partido__eq img')];
    de.forEach((img, k) => (img.style.viewTransitionName = nombres[k] ?? ''));
    this.sinDesgarro = true;
    document.documentElement.classList.add('vt-partido');
    const t = doc.startViewTransition(() => {
      de.forEach((img) => (img.style.viewTransitionName = ''));
      this.elegido.set(i);
      this.appRef.tick();
      document.querySelectorAll<HTMLElement>('.escenario > .capa .capa__escudos img').forEach((img, k) => (img.style.viewTransitionName = nombres[k] ?? ''));
    });
    void t.finished.finally(() => {
      document.querySelectorAll<HTMLElement>('.capa__escudos img').forEach((img) => (img.style.viewTransitionName = ''));
      document.documentElement.classList.remove('vt-partido');
      this.sinDesgarro = false;
    });
  }

  // ---------------------------------------------------------------- el momento del tanto en directo
  private readonly directo = inject(DirectoService);
  /** ?demo=directo: la demostración del directo (datos/demo-directo.service.ts); aquí, su partido va al escenario. */
  private readonly demo = inject(DemoDirectoService);
  protected readonly demoDirecto = this.demo.activa;
  protected tantoDe(id: string): Tanto | null {
    return this.directo.tantos().get(id) ?? null;
  }

  protected elegirDeporte(d: Deporte): void {
    if (d !== this.deporte()) this.sonido.llegada(d);
    this.deporte.set(d);
    this.elegido.set(0);
  }
  protected elegirLiga(l: LigaSlug): void {
    this.ligaElegida.update((m) => ({ ...m, [this.deporte()]: l }));
    this.elegido.set(0);
  }

  /**
   * Qué manda en la portada, como en Partidos: lo que se juega ahora; si no, lo que esté más cerca en el
   * tiempo, la última jornada jugada o los próximos partidos.
   */
  protected readonly modo = computed<'vivo' | 'resultados' | 'proximos'>(() => {
    const l = this.liga();
    if (this.store.enJuego(l).length) return 'vivo';
    const ahora = this.reloj.ahora();
    const ultimo = this.store.ultimos(l).reduce((m, p) => Math.max(m, Date.parse(p.inicio)), 0);
    const sig = this.store.proximos(l, 21)[0];
    if (!sig) return 'resultados';
    if (!ultimo) return 'proximos';
    return Date.parse(sig.inicio) - ahora < ahora - ultimo ? 'proximos' : 'resultados';
  });

  /**
   * Los partidos de la columna, al menos 5: lo que se juega ahora, los últimos jugados (hasta 5) y lo que queda
   * de esa jornada (hasta 5). Si lo que viene está más cerca, va primero (y es el escenario); si no, el último
   * jugado. En la NBA y la NFL los jugados van del más reciente hacia atrás; en fútbol y LoL, por importancia.
   * La jornada: la semana en la NFL y LoL; sin ella, lo que se juega hasta 4 días después del último partido
   * (fútbol) o en los dos próximos días (la NBA juega a diario).
   * NBA: solo la última noche (hasta 5, los más importantes) y luego 3 de los de hoy (favoritos y mejor clasificados).
   * NFL: con la semana ya empezada, solo sus partidos (el último jugado primero) y los que le quedan.
   */
  protected readonly porFecha = computed(() => ['nba', 'nfl'].includes(INFO_LIGA[this.liga()].deporte));
  protected readonly destacados = computed(() => {
    const l = this.liga();
    const vivos = this.store.enJuego(l);
    const jugados = this.store.ultimos(l).filter((p) => !vivos.some((v) => v.id === p.id));
    const ultimos = this.porFecha() ? [...jugados].sort((a, b) => b.inicio.localeCompare(a.inicio)) : jugados;
    const futuros = this.store.proximos(l, 21);
    const reciente = [...jugados].sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
    // La jornada en curso: la del partido que se juega ahora o, si no, la del último jugado.
    const jornada = (vivos[0] ?? reciente)?.jornada ?? null;
    const hasta = reciente ? Date.parse(reciente.inicio) + 4 * 86_400_000 : 0;
    const deJornada = futuros.filter((p) =>
      jornada !== null ? p.jornada === jornada : INFO_LIGA[l].deporte === 'nba' ? Date.parse(p.inicio) < Date.now() + 2 * 86_400_000 : Date.parse(p.inicio) < hasta,
    );
    const dep = INFO_LIGA[l].deporte;
    if (dep === 'nba') {
      const ultima = reciente ? Date.parse(reciente.inicio) : 0;
      const noche = jugados.filter((p) => Date.parse(p.inicio) >= ultima - 12 * 3_600_000).slice(0, 5);
      const hoy = [...this.store.proximos(l, 1)].sort((a, b) => this.peso(a) - this.peso(b)).slice(0, 3);
      return [...vivos, ...noche, ...hoy];
    }
    if (dep === 'nfl') return this.columnaNfl(l, vivos);
    if (dep === 'futbol') {
      // Si la jornada nueva ya ha empezado (tiene partidos jugados y por jugar), la anterior sale de la columna.
      const enCurso = jornadaFutbol(this.store.partidosDe(l), vivos[0] ?? reciente);
      if (enCurso.some((p) => p.estado === 'programado')) {
        const jug = jugados.filter((p) => enCurso.includes(p));
        const pen = enCurso.filter((p) => p.estado === 'programado' && Date.parse(p.inicio) > Date.now());
        return [...vivos, ...jug.slice(0, 5), ...pen.slice(0, 5)];
      }
    }
    const pendientes = (deJornada.length ? deJornada : futuros).slice(0, 5);
    const lista = this.modo() === 'proximos' ? [...vivos, ...pendientes, ...ultimos.slice(0, 5)] : [...vivos, ...ultimos.slice(0, 5), ...pendientes];
    // Al menos 5: se completa con lo que venga después y, si aún faltan, con más resultados.
    for (const p of [...futuros, ...ultimos]) {
      if (lista.length >= 5) break;
      if (!lista.includes(p)) lista.push(p);
    }
    return lista;
  });

  /**
   * La columna de la NFL según el día (hora de Madrid) y la franja de cada partido (día en la costa este):
   * vie y sáb, el resultado del jueves y la primera tanda del domingo; dom, todo el domingo y abajo el jueves;
   * lun, el del lunes por la noche y los resultados del domingo; mar, el del lunes y los del domingo;
   * mié y jue, el del jueves que viene, el del lunes y algunos del domingo. Lo que se juega ahora, siempre arriba.
   */
  private columnaNfl(l: LigaSlug, vivos: Partido[]): Partido[] {
    const ahora = this.reloj.ahora();
    const H = 3_600_000;
    const todos = this.store.partidosDe(l);
    const orden = this.store.orden();
    const franja = (p: Partido) => diaSemana(Date.parse(p.inicio), 'America/New_York');
    const jugados = (dia: string, horas: number) =>
      todos.filter((p) => p.estado === 'final' && franja(p) === dia && ahora - Date.parse(p.inicio) < horas * H).sort(orden);
    const vienen = (dia: string, horas: number) =>
      todos.filter((p) => p.estado === 'programado' && franja(p) === dia && Date.parse(p.inicio) > ahora && Date.parse(p.inicio) - ahora < horas * H).sort((a, b) => a.inicio.localeCompare(b.inicio));
    const domingo = vienen('Sun', 72);
    const primeraTanda = domingo.filter((p) => p.inicio === domingo[0]?.inicio);
    const hoy = diaSemana(ahora, 'Europe/Madrid');
    const partes: Partido[][] = {
      Fri: [jugados('Thu', 72), primeraTanda],
      Sat: [jugados('Sat', 24), jugados('Thu', 96), vienen('Sat', 24), primeraTanda],
      Sun: [jugados('Sun', 30), vienen('Sun', 30), jugados('Thu', 96)],
      Mon: [vienen('Mon', 30), jugados('Sun', 48)],
      Tue: [jugados('Mon', 48), jugados('Sun', 72)],
      Wed: [vienen('Thu', 48), jugados('Mon', 72), jugados('Sun', 96).slice(0, 3)],
      Thu: [vienen('Thu', 30), jugados('Mon', 96), jugados('Sun', 120).slice(0, 3)],
    }[hoy] ?? [];
    const lista = [...vivos];
    for (const p of partes.flat()) if (!lista.includes(p)) lista.push(p);
    // Al menos 5: se completa con los últimos resultados.
    for (const p of this.store.ultimos(l)) {
      if (lista.length >= 5) break;
      if (!lista.includes(p)) lista.push(p);
    }
    return lista;
  }

  /** Lo destacado de un partido por jugar: los favoritos primero y luego los de mejor clasificación (menos es más). */
  private peso(p: Partido): number {
    const fav = this.fav.es(p.local.equipo) || this.fav.es(p.visitante.equipo) ? -1000 : 0;
    const filas = this.store.clasificaciones()[p.liga]?.grupos.flatMap((g) => g.filas) ?? [];
    const pos = (id: string) => filas.find((f) => f.equipo === id)?.pos ?? 15;
    return fav + pos(p.local.equipo) + pos(p.visitante.equipo);
  }

  protected readonly hayProximos = computed(() => this.destacados().some((p) => p.estado === 'programado'));

  protected readonly escena = computed<Escena | null>(() => {
    const p = this.destacados()[Math.min(this.elegido(), this.destacados().length - 1)];
    if (!p) return null;
    const dep = INFO_LIGA[p.liga].deporte;
    // Fútbol, NBA y NFL: la foto propia del equipo si la hay; si no, el estadio (o pabellón) donde se juega: el de
    // la sede si es otro (la NFL en Madrid o Londres) y si no, el del que juega en casa (Commons). Sin foto, la del deporte.
    const estadios = this.store.estadios();
    const est = (p.sede ? Object.values(estadios).find((e) => e.estadio === p.sede) : undefined) ?? estadios[p.local.equipo];
    const propia = FOTO_EQUIPO[p.local.equipo] ?? FOTO_EQUIPO[p.visitante.equipo] ?? null;
    const lol = dep === 'lol' ? FOTO_LOL[p.liga] ?? null : null;
    const lugar = dep === 'nba' ? 'el pabellón' : 'el estadio';
    const deEst = est ? { src: est.archivo, srcset: est.hd ? `${est.archivo} 1280w, ${est.hd} 2560w` : undefined, alt: `${est.estadio}, ${lugar} ${dep === 'futbol' ? 'del' : 'de los'} ${this.corto(p.local.equipo)}`, pos: '50% 50%' } : null;
    // Para variar: el estadio, las estrellas de los dos equipos o el entrenador del de casa. Si el partido ya tiene a
    // alguien que se salió y hay foto suya, va él; si no, se elige con el id del partido (siempre la misma para ese partido).
    const caras = this.store.caras();
    const cara = (nombre: string | null | undefined, que: string) => {
      const c = nombre ? caras.personas[nombre] : undefined;
      return c ? { foto: { src: c.archivo, alt: `${nombre}, ${que}`, pos: c.vertical ? '50% 18%' : '50% 35%' }, credito: `Foto: ${c.autor}, ${c.licencia}, Wikimedia Commons` } : null;
    };
    const de = (id: string) => `${dep === 'futbol' ? 'del' : 'de los'} ${this.corto(id)}`;
    const quien = p.destacado?.nombre ?? (p.estado !== 'programado' ? p.estrella?.nombre : null);
    const estrella = cara(quien, p.destacado ? `que se salió en el partido` : `la figura del partido`);
    const opciones = [
      deEst ? { foto: deEst, credito: `Foto: ${est!.autor}, ${est!.licencia}, Wikimedia Commons` } : null,
      cara(caras.equipos[p.local.equipo]?.estrella, `la estrella ${de(p.local.equipo)}`),
      cara(caras.equipos[p.visitante.equipo]?.estrella, `la estrella ${de(p.visitante.equipo)}`),
      cara(caras.equipos[p.local.equipo]?.entrenador, `entrenador ${de(p.local.equipo)}`),
    ].filter((o) => o !== null);
    const hash = [...p.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const elegida = lol || propia ? null : estrella ?? opciones[hash % Math.max(1, opciones.length)] ?? null;
    const foto = lol ?? propia ?? elegida?.foto ?? FOTO_DEPORTE[dep] ?? null;
    const credito = lol?.credito ?? (propia ? null : elegida?.credito ?? null);
    return {
      clave: p.id,
      partido: p,
      foto,
      credito,
      colores: [this.color(p.local.equipo), this.color(p.visitante.equipo)],
      noticia: this.noticiaDe(p),
    };
  });

  /** El color de un equipo (ESPN); si es casi negro o falta, uno neutro. */
  private color(id: string): string {
    const c = this.store.equipo(id)?.color;
    if (!c) return '#3a3935';
    const hex = c.startsWith('#') ? c : `#${c}`;
    const n = parseInt(hex.slice(1, 7), 16);
    const luz = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return luz < 28 ? this.store.equipo(id)?.color2 ? `#${this.store.equipo(id)!.color2!.replace('#', '')}` : '#3a3935' : hex;
  }


  protected readonly titular = computed(() => {
    const e = this.escena();
    return e ? titular(e.partido, (id) => this.store.equipo(id)) : '';
  });

  // ---------------------------------------------------------------- la noticia del partido
  /** Cómo se puede nombrar a un equipo en un titular: «FC Barcelona», «Barcelona», «Barça»… */
  private nombres(id: string): string[] {
    const e = this.store.equipo(id);
    if (!e) return [];
    const quita = (t: string) => t.replace(/^(fc|cf|cd|ud|sd|rcd|rc|ca|club|afc)\s+/i, '').replace(/\s+(fc|cf|afc)$/i, '');
    return [...new Set([e.nombre, e.corto, quita(e.nombre)].map((n) => plano(n).trim()).filter((n) => n.length >= 4))];
  }

  /**
   * La noticia que mejor cuenta algo de este partido: la que nombra a los dos equipos gana a la que
   * nombra a uno; si es un partido jugado, mejor la publicada después de empezar; a igualdad, la más reciente.
   */
  private noticiaDe(p: Partido): Noticia | null {
    const lista = this.store.noticias()[p.liga]?.noticias ?? [];
    const nl = this.nombres(p.local.equipo);
    const nv = this.nombres(p.visitante.equipo);
    const inicio = Date.parse(p.inicio);
    let mejor: { n: Noticia; puntos: number } | null = null;
    for (const n of lista) {
      const t = plano(`${n.titulo} ${n.entradilla}`);
      const enTitulo = plano(n.titulo);
      const l = nl.some((x) => t.includes(` ${x} `));
      const v = nv.some((x) => t.includes(` ${x} `));
      if (!l && !v) continue;
      const enCabecera = nl.concat(nv).some((x) => enTitulo.includes(` ${x} `));
      // Con un solo equipo, tiene que estar en el titular: si solo sale en la entradilla, la noticia va de otra cosa.
      if (!(l && v) && !enCabecera) continue;
      let puntos = (l && v ? 10 : 4) + (enCabecera ? 2 : 0);
      if (p.estado === 'final' && Date.parse(n.fecha) >= inicio) puntos += 3;
      if (!mejor || puntos > mejor.puntos || (puntos === mejor.puntos && n.fecha > mejor.n.fecha)) mejor = { n, puntos };
    }
    return mejor?.n ?? null;
  }

  // ---------------------------------------------------------------- el desgarro entre escenas
  /** La escena que se va: se pinta en cinco tiras encima de la nueva y un zarpazo la desgarra. */
  protected readonly saliente = signal<{ escena: Escena; titular: string } | null>(null);
  private anterior: { escena: Escena; titular: string } | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    usarMarcaDeporte(this.deporte);
    effect(() => {
      const d = this.d();
      if (d === 'futbol' || d === 'nba' || d === 'nfl' || d === 'lol') untracked(() => this.elegirDeporte(d));
    });
    // Sin liga elegida, se abre la que tiene un partido en juego (Juan, 24 nov 2026); si no hay ninguno, la primera.
    effect(() => {
      const dep = this.deporte();
      if (this.store.carga() !== 'listo' || untracked(this.ligaElegida)[dep]) return;
      const l = DEPORTES[dep].ligas.find((x) => this.store.enJuego(x).length);
      if (l) untracked(() => this.ligaElegida.update((m) => ({ ...m, [dep]: l })));
    });
    // ?p=<id>: su deporte, su liga y, si está entre los destacados, su escena; si no, sus estadísticas.
    effect(() => {
      const id = this.p();
      if (!id || this.store.carga() !== 'listo') return;
      const par = this.store.todos().find((x) => x.id === id);
      untracked(() => {
        if (par) {
          const dep = INFO_LIGA[par.liga].deporte;
          if (dep !== this.deporte()) this.elegirDeporte(dep);
          this.ligaElegida.update((m) => ({ ...m, [dep]: par.liga }));
          const i = this.destacados().findIndex((x) => x.id === id);
          if (i >= 0) this.elegido.set(i);
          else if (this.conEstadisticas(par)) afterNextRender(() => this.abrirPartido(par), { injector: this.inyector });
        }
        void this.router.navigate([], { queryParams: { p: null }, queryParamsHandling: 'merge', replaceUrl: true });
      });
    });
    if (this.demoDirecto) {
      effect(() => {
        const l = this.liga();
        untracked(() => this.demo.cambiarLiga(l));
      });
      effect(() => {
        const p = this.demo.partido();
        const ds = this.destacados();
        if (!p) return;
        const k = ds.findIndex((y) => y.id === p.id);
        if (k >= 0 && k !== untracked(this.elegido)) untracked(() => this.elegido.set(k));
      });
    }
    effect(() => {
      const id = this.equipo();
      if (id && this.store.carga() === 'listo') untracked(() => afterNextRender(() => this.store.equipo(id) && this.abrirEquipo(id), { injector: this.inyector }));
    });
    effect(() => {
      const e = this.escena();
      const t = this.titular();
      untracked(() => {
        if (this.anterior && e && this.anterior.escena.clave !== e.clave && !this.sinDesgarro) {
          this.saliente.set(this.anterior);
          clearTimeout(this.temporizador);
          this.temporizador = setTimeout(() => this.saliente.set(null), 820);
        }
        this.anterior = e ? { escena: e, titular: t } : null;
      });
    });
  }

  // ---------------------------------------------------------------- la cuenta atrás al próximo partido
  protected readonly proximo = computed(() => this.store.proximos(this.liga(), 21)[0] ?? null);
  protected readonly cuentaAtras = computed(() => {
    const p = this.proximo();
    return p ? this.cuenta(p) : null;
  });
  /** Días, horas y minutos que faltan para un partido (se recalcula con el reloj). */
  protected cuenta(p: Partido): { n: number; u: string }[] {
    const ms = Math.max(0, Date.parse(p.inicio) - this.reloj.ahora());
    const d = Math.floor(ms / 86_400_000);
    const h = Math.floor((ms % 86_400_000) / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return [
      { n: d, u: 'días' },
      { n: h, u: 'horas' },
      { n: m, u: 'min' },
    ];
  }

  // ---------------------------------------------------------------- la clasificación en escudos
  protected readonly tabla = computed<FilaClasificacion[]>(() => {
    const c = this.store.clasificaciones()[this.liga()];
    if (!c) return [];
    return c.grupos.length === 1 ? c.grupos[0].filas : c.grupos.flatMap((g) => g.filas).sort((a, b) => a.pos - b.pos);
  });
  /** Los grupos de la tabla (conferencias en la NBA, divisiones en la NFL), cada uno en su orden. */
  protected readonly gruposTabla = computed(() => {
    const c = this.store.clasificaciones()[this.liga()];
    // LoL con los playoffs terminados: manda la posición final (el campeón primero), no la tabla de la fase regular.
    const fin = c?.playoffs?.posiciones;
    if (c && fin?.length) {
      const dentro = new Set(fin.map((f) => f.equipo));
      const resto = c.grupos.flatMap((g) => g.filas).filter((f) => !dentro.has(f.equipo)).sort((a, b) => a.pos - b.pos);
      const filas = [
        ...fin.map((f) => ({ pos: f.pos, equipo: f.equipo })),
        // Los que no entraron en playoffs, detrás, con su puesto de la tabla (empatados si lo estaban).
        ...resto.map((f) => ({ pos: fin.length + 1 + resto.findIndex((x) => x.pos === f.pos), equipo: f.equipo })),
      ];
      return [{ nombre: 'Posición final', filas }];
    }
    return c?.grupos ?? [];
  });

  protected readonly actualizado = computed(() => {
    const en = this.store.actualizadoEn();
    return en ? `Actualizado ${haceCuanto(en, this.reloj.ahora())}` : '';
  });

  // ---------------------------------------------------------------- el panel del equipo
  // ---------------------------------------------------------------- la barra pegada de la liga: solo cuando está fija
  private readonly cabLiga = viewChild<ElementRef<HTMLElement>>('cabLiga');
  /** La fila de ligas pegada arriba se ve solo cuando ya está fija: antes repetiría el selector de la columna. */
  protected readonly pegadaFija = signal(false);
  // Con el scroll y no con IntersectionObserver: un salto (los enlaces del índice) pasa el banner de la liga de debajo a
  // encima de la pantalla sin cruzarla, y el observador no se enteraría. Pasivo y un cálculo por fotograma.
  private readonly vigilaTestigo = effect((onCleanup) => {
    const t = this.cabLiga()?.nativeElement;
    if (!t) return;
    const alto = parseInt(getComputedStyle(t).getPropertyValue('--barra-h')) || 64;
    let pendiente = false;
    const mira = () => {
      pendiente = false;
      this.pegadaFija.set(t.getBoundingClientRect().bottom < alto);
    };
    const alScroll = () => {
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(mira);
      }
    };
    addEventListener('scroll', alScroll, { passive: true });
    mira();
    onCleanup(() => removeEventListener('scroll', alScroll));
  });

  private readonly panel = viewChild<ElementRef<HTMLDialogElement>>('panel');
  protected readonly equipoAbierto = signal<string | null>(null);

  // ---------------------------------------------------------------- el partido a fondo (estadísticas)
  private readonly dlgPartido = viewChild<ElementRef<HTMLDialogElement>>('dlgPartido');
  protected readonly partidoAbierto = signal<Partido | null>(null);
  /** LoL: los equipos de la competición elegida, por su puesto en la clasificación (y si no están, por nombre). */
  protected readonly equiposLiga = computed(() => {
    const l = this.liga();
    const orden = new Map(this.gruposTabla().flatMap((g) => g.filas).map((f, i) => [f.equipo, i]));
    return this.store
      .listaEquipos()
      .filter((e) => e.ligas.includes(l))
      .sort((a, b) => (orden.get(a.id) ?? 99) - (orden.get(b.id) ?? 99) || a.nombre.localeCompare(b.nombre));
  });
  protected hayRumores(e: Equipo): boolean {
    return [...(e.cambios?.llegan ?? []), ...(e.cambios?.seVan ?? [])].some((c) => c.estado === 'rumor');
  }
  // ---------------------------------------------------------------- LoL: equipos y cambios de roster
  protected readonly vistaLol = signal<'equipos' | 'roster'>('equipos');
  protected readonly vistasLol = ['equipos', 'roster'] as const;
  protected readonly irVistaLol = (i: number) => this.vistaLol.set(this.vistasLol[i]);
  /** «Ver todas las plantillas»: cada tarjeta de equipo se despliega con sus jugadores, sin abrir la ficha. */
  protected readonly plantillasAbiertas = signal(false);
  protected readonly rolesLol = ROLES_LOL;
  protected readonly siglasRol: Record<RolLol, string> = { top: 'TOP', jungla: 'JGL', mid: 'MID', adc: 'ADC', support: 'SUP' };
  /**
   * Los cambios de roster, como en Sheep Esports: puesto a puesto, la plantilla de su último torneo a la izquierda y
   * la que viene a la derecha. A la derecha solo va lo que se sabe: los fichajes (oficiales, o rumores con su fuente);
   * si el de la izquierda se va y no llega nadie, una raya; si no hay noticias de ese puesto, vacío.
   */
  protected readonly rosterLiga = computed(() =>
    this.equiposLiga()
      .map((e) => {
        const c = e.cambios ?? { llegan: [], seVan: [] };
        const puestos = (Object.keys(ROLES_LOL) as RolLol[]).map((rol) => {
          const suyos = (e.plantilla ?? []).filter((j) => j.rol === rol);
          // También los que se van sin estar en la última convocatoria (un suplente, uno que ya no jugó).
          const antes = [
            ...suyos.map((j) => ({ nick: j.nick, sale: c.seVan.find((x) => x.nick === j.nick) ?? null })),
            ...c.seVan.filter((x) => x.rol === rol && !suyos.some((j) => j.nick === x.nick)).map((x) => ({ nick: x.nick, sale: x })),
          ];
          const despues = c.llegan.filter((x) => x.rol === rol);
          return { rol, antes, despues, hueco: !despues.length && antes.some((j) => j.sale) };
        });
        const movimientos = c.llegan.length + c.seVan.length;
        return { e, puestos, movimientos, rumores: this.hayRumores(e) };
      })
      .sort((a, b) => Number(b.movimientos > 0) - Number(a.movimientos > 0)),
  );
  protected titularesLol(e: Equipo): { nick: string }[] {
    return (e.plantilla ?? []).filter((j) => !j.suplente);
  }
  /** El panel «Estadísticas» sale de /api/partido, que es de ESPN: jugados o en juego, y nunca en LoL. */
  protected conEstadisticas(p: Partido): boolean {
    return (p.estado === 'final' || p.estado === 'en_juego') && INFO_LIGA[p.liga].deporte !== 'lol';
  }
  protected abrirPartido(p: Partido): void {
    this.partidoAbierto.set(p);
    this.dlgPartido()?.nativeElement.showModal();
  }
  protected cerrarPartido(): void {
    this.dlgPartido()?.nativeElement.close();
  }
  protected clicPartido(e: MouseEvent): void {
    if (e.target === this.dlgPartido()?.nativeElement) this.cerrarPartido();
  }
  /** Desde el panel del partido, al vídeo: se cierra el panel y se abre el reproductor. */
  protected resumenDesdePartido(p: Partido): void {
    this.cerrarPartido();
    this.verResumen(p);
  }

  // ---------------------------------------------------------------- el vídeo resumen
  private readonly reproductor = viewChild<ElementRef<HTMLDialogElement>>('reproductor');
  protected readonly videoAbierto = signal<Partido | null>(null);
  protected verResumen(p: Partido): void {
    this.videoAbierto.set(p);
    this.reproductor()?.nativeElement.showModal();
  }
  protected cerrarResumen(): void {
    this.reproductor()?.nativeElement.close();
  }
  protected clicReproductor(e: MouseEvent): void {
    if (e.target === this.reproductor()?.nativeElement) this.cerrarResumen();
  }
  private readonly sanitizer = inject(DomSanitizer);
  /** El reproductor de YouTube sin cookies (youtube-nocookie), solo con ids que vienen de nuestro sync. */
  protected youtube(id: string): SafeResourceUrl {
    const limpio = id.replace(/[^A-Za-z0-9_-]/g, '');
    return this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${limpio}?autoplay=1&rel=0&playsinline=1`);
  }
  /** Sin vídeo de ESPN: la búsqueda del resumen en YouTube, con los nombres de los equipos. */
  protected buscarResumen(p: Partido): string {
    const q = `${this.nombreEquipo(this.store.equipo(p.local.equipo))} ${this.nombreEquipo(this.store.equipo(p.visitante.equipo))} ${INFO_LIGA[p.liga].deporte === 'futbol' ? 'resumen' : 'highlights'} ${dia(p.inicio)}`;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  }

  // ---------------------------------------------------------------- el cuadro de playoffs
  private readonly cuadro = viewChild<ElementRef<HTMLDialogElement>>('cuadro');
  protected readonly cuadroAbierto = signal(false);
  protected abrirCuadro(): void {
    this.cuadroAbierto.set(true);
    this.cuadro()?.nativeElement.showModal();
  }
  protected cerrarCuadro(): void {
    this.cuadro()?.nativeElement.close();
  }
  protected clicCuadro(e: MouseEvent): void {
    if (e.target === this.cuadro()?.nativeElement) this.cerrarCuadro();
  }

  /** Al cerrar la ficha, fuera el ?equipo= de la dirección (para poder volver a abrir el mismo). */
  protected fichaCerrada(): void {
    this.equipoAbierto.set(null);
    if (this.equipo()) void this.router.navigate([], { queryParams: { equipo: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
  protected readonly pestanaFicha = signal<Pestana>('competiciones');
  protected abrirEquipo(id: string, pestana: Pestana = 'competiciones'): void {
    this.pestanaFicha.set(pestana);
    this.equipoAbierto.set(id);
    this.panel()?.nativeElement.showModal();
  }
  protected cerrarPanel(): void {
    this.panel()?.nativeElement.close();
  }
  /** Un clic en el fondo oscuro (fuera de la hoja) cierra el panel. */
  protected clicPanel(e: MouseEvent): void {
    if (e.target === this.panel()?.nativeElement) this.cerrarPanel();
  }

  // ---------------------------------------------------------------- la liga a fondo (debajo del tablero)
  private readonly fondo = viewChild<ElementRef<HTMLElement>>('fondo');
  protected readonly lados = ['local', 'visitante'] as const;
  protected readonly jornada = computed(() => this.store.ultimos(this.liga()));
  protected readonly vivos = computed(() => this.store.enJuego(this.liga()));
  protected readonly siguientes = computed(() => this.store.proximos(this.liga(), 21));

  /** Todos los partidos de la liga en la ventana del sync, por día (la noche en NBA y NFL). */
  protected readonly porDia = computed(() => {
    const m = new Map<string, Partido[]>();
    for (const p of [...this.store.partidosDe(this.liga())].sort((a, b) => a.inicio.localeCompare(b.inicio))) {
      const k = claveDia(p, this.deporte());
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  });
  protected readonly diasCalendario = computed<DiaConPartidos[]>(() =>
    [...this.porDia()].map(([clave, ps]) => ({ clave, n: ps.length, vivo: ps.some((p) => p.estado === 'en_juego') })),
  );
  protected readonly desplazamiento = computed(() => DESPLAZAMIENTO[this.deporte()]);
  /**
   * El día que se ve primero: el de los partidos en juego; si no hay, el más cercano en el tiempo, el
   * último jugado o el próximo. Se recalcula al cambiar de liga o al llegar los datos; luego manda el usuario.
   */
  protected readonly diaElegido = linkedSignal<string, string | null>({
    source: () => `${this.liga()}|${this.store.carga()}`,
    computation: () => untracked(() => this.diaInicial()),
  });
  private diaInicial(): string | null {
    const dep = this.deporte();
    if (this.vivos().length) return claveDia(this.vivos()[0], dep);
    const ahora = Date.now();
    const ult = this.jornada().reduce<Partido | null>((m, p) => (!m || p.inicio > m.inicio ? p : m), null);
    const sig = this.siguientes()[0] ?? null;
    if (!ult && !sig) return this.diasCalendario().at(-1)?.clave ?? null;
    if (!ult) return claveDia(sig!, dep);
    if (!sig) return claveDia(ult, dep);
    return Date.parse(sig.inicio) - ahora < ahora - Date.parse(ult.inicio) ? claveDia(sig, dep) : claveDia(ult, dep);
  }
  protected readonly partidosDelDia = computed(() => {
    const d = this.diaElegido();
    return (d ? this.porDia().get(d) : null) ?? [];
  });
  // ---------------------------------------------------------------- por jornada (fútbol) o por semana (NFL)
  /** La NBA juega cada noche: no tiene jornadas, solo el calendario. */
  protected readonly conJornadas = computed(() => this.deporte() !== 'nba');
  /** Por día o por jornada (o semana); se recuerda en este navegador. */
  protected readonly modoLista = linkedSignal<string, 'dia' | 'jornada'>({ source: () => this.liga(), computation: () => (leerModo() === 'jornada' ? 'jornada' : 'dia') });
  protected cambiarModo(m: 'dia' | 'jornada'): void {
    this.modoLista.set(m);
    try {
      localStorage.setItem('sh-modo-partidos', m);
    } catch {
      /* sin almacenamiento */
    }
  }
  protected readonly modos = ['dia', 'jornada'] as const;
  protected readonly irModo = (i: number) => this.cambiarModo(this.modos[i]);
  /** Las jornadas (o semanas) de la ventana del sync, de la más antigua a la más nueva. */
  protected readonly bloquesLiga = computed(() => {
    const c = this.clasificacion();
    const equipos = c ? c.grupos.reduce((n, g) => n + g.filas.length, 0) : 0;
    return agrupar(this.store.partidosDe(this.liga()), this.deporte(), Math.floor(equipos / 2));
  });
  /** La jornada del día elegido; al cambiar de día en el calendario, la jornada lo sigue. */
  protected readonly bloqueElegido = linkedSignal<string, string | null>({
    source: () => `${this.liga()}|${this.store.carga()}|${this.diaElegido()}`,
    computation: () =>
      untracked(() => {
        const primero = this.partidosDelDia()[0];
        return this.bloquesLiga().find((b) => b.partidos.some((p) => p.id === primero?.id))?.clave ?? this.bloquesLiga().at(-1)?.clave ?? null;
      }),
  });
  protected readonly bloque = computed(() => this.bloquesLiga().find((b) => b.clave === this.bloqueElegido()) ?? null);
  /** Los partidos de la jornada elegida, por días. */
  protected readonly diasDelBloque = computed(() => {
    const m = new Map<string, Partido[]>();
    for (const p of this.bloque()?.partidos ?? []) {
      const k = claveDia(p, this.deporte());
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m].map(([clave, partidos]) => ({ clave, partidos }));
  });
  /** Jornada (fútbol, por fechas) o semana (NFL) del día elegido, para situarlo. */
  protected readonly contextoDia = computed(() => {
    const ps = this.partidosDelDia();
    if (!ps.length || !this.conJornadas()) return null;
    return this.bloquesLiga().find((b) => b.partidos.some((p) => p.id === ps[0].id))?.titulo ?? null;
  });
  protected readonly tituloDia = (k: string) => tituloDia(k, this.deporte());
  /**
   * Las dos columnas de Partidos, con el calendario en medio: a la izquierda lo que queda por jugar (desde el día o la
   * jornada elegidos hacia delante) y a la derecha lo ya jugado o en juego (desde ahí hacia atrás).
   */
  protected readonly columnas = computed(() => {
    const dep = this.deporte();
    const porJugar = (p: Partido) => p.estado === 'programado' || p.estado === 'aplazado';
    const jugado = (p: Partido) => p.estado === 'en_juego' || p.estado === 'final';
    const porJornada = this.modoLista() === 'jornada' && this.conJornadas();
    const grupos: { clave: string; titulo: string; partidos: Partido[] }[] = porJornada
      ? this.bloquesLiga().map((b) => ({ clave: b.clave, titulo: b.titulo, partidos: b.partidos }))
      : [...this.porDia()].map(([clave, partidos]) => ({ clave, titulo: this.tituloDia(clave), partidos }));
    const elegido = porJornada ? this.bloqueElegido() : this.diaElegido();
    let i = grupos.findIndex((g) => g.clave === elegido);
    if (i < 0) i = grupos.length - 1;
    const busca = (paso: 1 | -1, vale: (p: Partido) => boolean) => {
      for (let k = i; k >= 0 && k < grupos.length; k += paso) if (grupos[k].partidos.some(vale)) return grupos[k];
      return null;
    };
    const columna = (lado: 'proximos' | 'jugados', g: (typeof grupos)[number] | null, vale: (p: Partido) => boolean) => {
      const ps = (g?.partidos ?? []).filter(vale);
      const m = new Map<string, Partido[]>();
      for (const p of ps) m.set(claveDia(p, dep), [...(m.get(claveDia(p, dep)) ?? []), p]);
      const contexto = !g ? null : porJornada ? `${ps.length} ${ps.length === 1 ? 'partido' : 'partidos'}` : this.conJornadas() ? (this.bloquesLiga().find((b) => b.partidos.some((p) => p.id === ps[0]?.id))?.titulo ?? null) : null;
      return { lado, titulo: g?.titulo ?? null, contexto, dias: [...m].map(([clave, partidos]) => ({ clave, partidos })) };
    };
    return [columna('proximos', busca(1, porJugar), porJugar), columna('jugados', busca(-1, jugado), jugado)];
  });
  // ---------------------------------------------------------------- PRUEBA: los laterales del fondo
  /** A la izquierda, las noticias de la liga. */
  protected readonly noticiasLateral = computed(() => this.noticias().slice(0, 6));
  /** Hay algo para el panel de la liga (Fantasy en la NFL, forma o bajas): lateral derecho o franja. */
  protected readonly hayPanel = computed(() => this.deporte() === 'nfl' || !!this.forma() || this.bajasLateral().length > 0);
  /** G/E/P para leer en voz alta: ganado, empatado, perdido (las mismas letras que la ficha). */
  protected letrasForma(r: string[]): string[] {
    return r.map((x) => (x === 'V' ? 'ganado' : x === 'D' ? 'perdido' : 'empatado'));
  }
  /**
   * La semana (NFL) o la jornada (fútbol) en la que estamos, para el banner. En el fútbol, ESPN no numera las
   * jornadas: es la más jugada de la clasificación (o la siguiente si la jornada que viene aún no ha empezado).
   */
  protected readonly jornadaActual = computed<{ titulo: string; estado: string } | null>(() => {
    const dep = this.deporte();
    if (dep !== 'nfl' && dep !== 'futbol') return null;
    const ref = this.vivos()[0] ?? this.siguientes()[0] ?? this.jornada()[0];
    if (!ref) return null;
    const bloque = this.bloquesLiga().find((b) => b.partidos.some((p) => p.id === ref.id));
    const ps = bloque?.partidos ?? [ref];
    const empezada = ps.some((p) => p.estado === 'en_juego' || p.estado === 'final');
    const acabada = ps.every((p) => p.estado === 'final' || p.estado === 'cancelado');
    const estado = acabada ? 'terminada' : ps.some((p) => p.estado === 'en_juego') ? 'en juego' : empezada ? 'en curso' : 'próxima: ' + (bloque?.titulo ?? '').replace(/^(Jornada|Semana \d+)\s*/, '').trim();
    if (dep === 'nfl') return ref.jornada ? { titulo: `Semana ${ref.jornada}`, estado: estado.replace(/:\s*$/, '') } : null;
    const filas = this.clasificacion()?.grupos.flatMap((g) => g.filas) ?? [];
    const pj = Math.max(0, ...filas.map((f) => Number(f.valores['pj']) || 0));
    if (!pj && !empezada) return null;
    const n = empezada ? pj : pj + 1;
    // La Champions solo numera la fase liga (8 jornadas); después, las eliminatorias tienen su propio nombre.
    if (this.liga() === 'champions' && n > 8) return null;
    return { titulo: `Jornada ${n}`, estado: estado.replace(/:\s*$/, '') };
  });
  /** Racha y forma: los últimos 5 resultados de cada equipo; los 3 más en forma y los 3 peores. */
  protected readonly forma = computed(() => {
    const finales = this.store
      .partidosDe(this.liga())
      .filter((p) => p.estado === 'final' && p.local.marcador != null && p.visitante.marcador != null)
      .sort((a, b) => b.inicio.localeCompare(a.inicio));
    const m = new Map<string, ('V' | 'E' | 'D')[]>();
    // Del sync (todo el calendario de cada equipo); si no hay (LoL), de los partidos de la ventana.
    const delSync = this.store.forma()[this.liga()]?.equipos;
    if (delSync) for (const [id, r] of Object.entries(delSync)) m.set(id, [...r].reverse());
    else for (const p of finales) {
      for (const [yo, otro] of [[p.local, p.visitante], [p.visitante, p.local]] as const) {
        const r = m.get(yo.equipo) ?? [];
        if (r.length < 5) r.push(yo.marcador! > otro.marcador! ? 'V' : yo.marcador! < otro.marcador! ? 'D' : 'E');
        m.set(yo.equipo, r);
      }
    }
    const nota = (r: string[]) => r.reduce((n, x) => n + (x === 'V' ? 3 : x === 'E' ? 1 : 0), 0);
    const racha = (r: string[]) => {
      const k = r.findIndex((x) => x !== r[0]);
      return k < 0 ? r.length : k;
    };
    const equipos = [...m]
      .filter(([, r]) => r.length >= 2)
      .map(([equipo, r]) => ({ equipo, r: [...r].reverse(), nota: nota(r), racha: racha(r) * (r[0] === 'V' ? 1 : -1) }))
      .sort((a, b) => b.nota - a.nota || b.racha - a.racha);
    if (equipos.length < 6) return null;
    return { arriba: equipos.slice(0, 3), abajo: equipos.slice(-3) };
  });
  /** Bajas: las de los jugadores conocidos (los líderes de la liga y, en la NFL, los que dan puntos en Fantasy) antes. */
  protected readonly bajasLateral = computed(() => {
    const b = this.store.bajas()[this.liga()]?.bajas ?? [];
    const lideres = new Set((this.lideres()?.categorias ?? []).flatMap((c) => c.jugadores.map((j) => j.nombre)));
    const nfl = this.deporte() === 'nfl';
    const peso = (x: (typeof b)[number]) =>
      (lideres.has(x.nombre) ? 0 : 2) + (!nfl || ['QB', 'RB', 'WR', 'TE'].includes(x.posicion ?? '') ? 0 : 2) + (x.estado === 'Duda leve' || x.estado === 'Día a día' ? 1 : 0);
    return [...b].sort((x, y) => peso(x) - peso(y)).slice(0, 5);
  });
  /** Mini-Fantasy (solo NFL): mi enfrentamiento de Sleeper de la semana, con quién va ganando. */
  protected readonly sleeper = inject(SleeperService);
  protected readonly miniFantasy = computed(() => {
    const f = this.deporte() === 'nfl' ? this.sleeper.enfrentamiento() : null;
    if (!f) return null;
    const a = f.yo.puntos ?? 0;
    const b = f.rival?.puntos ?? 0;
    return { ...f, gana: !f.rival || a === b ? null : a > b ? 'yo' : 'rival' };
  });
  protected irAVivo(): void {
    const v = this.vivos()[0];
    if (v) this.diaElegido.set(claveDia(v, this.deporte()));
  }
  protected readonly clasificacion = computed(() => this.store.clasificaciones()[this.liga()] ?? null);
  protected readonly ranking = computed(() => this.store.ranking(this.deporte(), [this.liga()]));
  protected readonly periodos = ['temporada', 'jornada'] as const;
  protected readonly periodo = signal<'temporada' | 'jornada'>('temporada');
  protected readonly irPeriodo = (i: number) => this.periodo.set(this.periodos[i]);
  protected readonly lideres = computed(() => this.store.lideres()[this.liga()] ?? null);
  protected readonly noticias = computed(() => this.store.noticias()[this.liga()]?.noticias ?? []);
  protected hace(iso: string): string {
    return haceCuanto(iso, this.reloj.ahora());
  }
  /** Cifras en español: 13,9 y 2.838. */
  protected cifra(v: number): string {
    return v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  }

  private suave(): ScrollBehavior {
    return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
  protected bajarALiga(): void {
    this.fondo()?.nativeElement.scrollIntoView({ behavior: this.suave() });
  }
  protected irA(e: Event, id: string): void {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: this.suave() });
  }
  protected pierdeLado(p: Partido, lado: 'local' | 'visitante'): boolean {
    if (p.local.marcador === null || p.visitante.marcador === null) return false;
    return lado === 'local' ? p.local.marcador < p.visitante.marcador : p.visitante.marcador < p.local.marcador;
  }
  protected golesTexto(p: Partido): string {
    return (p.goles ?? []).map((g) => `${g.jugador} ${g.minuto}${g.penalti ? ' (p)' : ''}${g.propia ? ' (pp)' : ''}`).join(', ');
  }
  protected cuando(p: Partido): string {
    if (p.estado === 'en_juego') return p.detalle ?? 'En juego';
    if (p.estado === 'final') return p.detalle && p.detalle !== 'Final' ? `${dia(p.inicio)}, ${p.detalle.replace('Final, ', '')}` : dia(p.inicio);
    if (p.estado === 'programado') return `${dia(p.inicio)}, ${hora(p.inicio)}`;
    return p.detalle ?? dia(p.inicio);
  }

  // ---------------------------------------------------------------- ayudas de plantilla
  protected readonly abs = Math.abs;
  /** Puestos que subió (+) o bajó (−) un equipo con su último partido en esa liga (ver `DatosStore.movimientos`). */
  protected mov(liga: LigaSlug, equipo: string) {
    return this.store.movimientos().get(liga + equipo);
  }
  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected escudo(id: string | null | undefined): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }

  protected detalle(p: Partido): string {
    if (p.estado === 'en_juego') return p.detalle ?? 'En juego';
    if (p.estado === 'programado') return `${dia(p.inicio)}, ${hora(p.inicio)}`;
    const g = (p.goles ?? []).filter((x) => !x.propia).map((x) => x.jugador.split(' ').slice(-1)[0] + ' ' + x.minuto);
    if (g.length) return g.length > 3 ? `${g.slice(0, 3).join(', ')}…` : g.join(', ');
    if (p.estrella) return `${p.estrella.nombre}, ${p.estrella.dato ?? ''}`;
    return dia(p.inicio);
  }
  protected ligaNombre(l: LigaSlug): string {
    return INFO_LIGA[l].nombre;
  }
  protected ligaDeporte(l: LigaSlug): Deporte {
    return INFO_LIGA[l].deporte;
  }
  protected nombreEquipo(e: Equipo | undefined): string {
    return e?.nombre ?? '?';
  }
  /** Flechas para moverse entre pestañas de un mismo grupo (patrón de tabs de WAI-ARIA). */
  protected teclas(e: KeyboardEvent, n: number, actual: number, ir: (i: number) => void): void {
    const j = e.key === 'ArrowRight' ? (actual + 1) % n : e.key === 'ArrowLeft' ? (actual - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    ir(j);
    const lista = e.currentTarget as HTMLElement;
    queueMicrotask(() => lista.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }
  protected readonly irDeporte = (i: number) => this.elegirDeporte(this.deportes[i].id);
  protected readonly irLiga = (i: number) => this.elegirLiga(this.ligasDelDeporte()[i]);
}

/**
 * El zarpazo del sabueso: cuatro garras bajan en diagonal (de arriba a la derecha hacia abajo a la izquierda, con
 * un poco de curva) y parten la escena en cinco tiras de borde rasgado. Cada garra es un tajo: una herida oscura,
 * ancha en el centro y en punta en los extremos, que se abre de arriba abajo en 150 ms; luego cada tira cae hacia
 * su lado, girando, una detrás de otra. El borde rasgado sale de un ruido fijo, para que no cambie de un clic a otro.
 */
function zarpazo() {
  const ARRIBA = [31, 47, 63, 79];
  const INCLINA = 24; // cuánto se desplaza cada garra hacia la izquierda de arriba abajo, en % del ancho
  const CURVA = 3.5; // la panza del zarpazo, en % del ancho
  const PASOS = 28;
  let semilla = 7;
  const ruido = () => ((semilla = (semilla * 9301 + 49297) % 233280) / 233280) * 2 - 1;
  const r = (n: number) => Math.round(n * 10) / 10;
  const centro = (x0: number, t: number) => x0 - INCLINA * t + CURVA * Math.sin(Math.PI * t);
  // Cada corte, de arriba abajo: la línea de la garra con un temblor de ±0,9 % (el papel rasgado).
  const cortes = ARRIBA.map((x0) =>
    Array.from({ length: PASOS + 1 }, (_, k) => {
      const t = k / PASOS;
      return [r(centro(x0, t) + (k === 0 || k === PASOS ? 0 : ruido() * 0.9)), r(t * 100)] as const;
    }),
  );
  const punto = ([x, y]: readonly [number, number]) => `${x}% ${y}%`;
  // Cada tira: el corte de su izquierda de abajo arriba y el de su derecha de arriba abajo (o el borde de la escena).
  const tiras = Array.from({ length: cortes.length + 1 }, (_, i) => {
    const izq = i === 0 ? ['0% 100%', '0% 0%'] : [...cortes[i - 1]].reverse().map(punto);
    const der = i === cortes.length ? ['100% 0%', '100% 100%'] : cortes[i].map(punto);
    const lado = i < 2 ? -1 : i > 2 ? 1 : 0;
    return {
      clip: `polygon(${[...izq, ...der].join(', ')})`,
      // La de en medio cae recta; las de los lados se abren hacia fuera.
      dx: `${lado * (8 + Math.abs(i - 2) * 6)}%`,
      dy: `${18 + (i % 2) * 10}%`,
      giro: `${(i - 2) * 4 + (i % 2 ? 2 : -2)}deg`,
      espera: `${130 + (cortes.length - i) * 28}ms`,
    };
  });
  return { tiras };
}

/** El día de la semana («Mon», «Sun»…) de un instante en una zona horaria. */
function diaSemana(ms: number, zona: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: zona, weekday: 'short' }).format(ms);
}

/**
 * La jornada de fútbol de un partido: los de su liga sin un hueco de más de 2 días entre uno y el siguiente
 * (ESPN no da el número de jornada en fútbol). Sin partido, vacía.
 */
function jornadaFutbol(partidos: Partido[], ref: Partido | undefined): Partido[] {
  if (!ref) return [];
  const orden = [...partidos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const i = orden.indexOf(ref);
  if (i < 0) return [];
  const hueco = (a: Partido, b: Partido) => Date.parse(b.inicio) - Date.parse(a.inicio) > 2 * 86_400_000;
  let a = i;
  let b = i;
  while (a > 0 && !hueco(orden[a - 1], orden[a])) a--;
  while (b < orden.length - 1 && !hueco(orden[b], orden[b + 1])) b++;
  return orden.slice(a, b + 1);
}
