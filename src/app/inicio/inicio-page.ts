import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { Reloj, dia, haceCuanto, hora } from '../datos/formato';
import { DEPORTES, Deporte, Equipo, FilaClasificacion, INFO_LIGA, LigaSlug, Noticia, Partido } from '../datos/tipos';
import { BotonSonido } from '../piezas/boton-sonido';
import { Logo } from '../piezas/logo';
import { usarMarcaDeporte } from '../piezas/marca-deporte';
import { SonidoService } from '../datos/sonido.service';
import { titular } from './titular';
import { agrupar } from '../datos/agrupar';

/** Fotos propias: solo cuando encajan con el partido. Si no, el escenario son los dos escudos. */
const FOTO_EQUIPO: Record<string, { src: string; alt: string; pos: string }> = {
  'futbol:83': { src: 'img/fotos/lamine-yamal.jpg', alt: 'Lamine Yamal conduce el balón con la selección española', pos: '50% 26%' },
  'futbol:86': { src: 'img/fotos/bernabeu.jpg', alt: 'El Santiago Bernabéu iluminado de noche', pos: '50% 50%' },
};
const FOTO_DEPORTE: Partial<Record<Deporte, { src: string; alt: string; pos: string }>> = {
  nba: { src: 'img/fotos/nba-raptors-phoenix.jpg', alt: 'Salto inicial de un partido de la NBA en Phoenix', pos: '50% 40%' },
  nfl: { src: 'img/fotos/nfl-princeton-noche.jpg', alt: 'Partido nocturno de fútbol americano', pos: '50% 55%' },
};

/** Una escena del escenario: lo que hay que pintar para un partido. */
interface Escena {
  clave: string;
  partido: Partido;
  foto: { src: string; alt: string; pos: string } | null;
  recorte: string | null;
  /** La noticia de ESPN o AS que habla de este partido o de sus equipos, si la hay. */
  noticia: Noticia | null;
}

/** Texto sin tildes ni mayúsculas, para comparar nombres de equipos con titulares. */
const plano = (t: string) => ` ${t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;

@Component({
  selector: 'main[sh-inicio]',
  host: { id: 'top', class: 'app' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgTemplateOutlet, Logo, BotonSonido],
  templateUrl: './inicio-page.html',
})
export class InicioPage {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  private readonly reloj = inject(Reloj);
  protected readonly info = INFO_LIGA;
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly trozos = ['izq', 'der'] as const;
  protected readonly deportes = (['futbol', 'nba', 'nfl'] as const).map((id) => ({ id, nombre: DEPORTES[id].nombre }));

  // ---------------------------------------------------------------- lo elegido
  protected readonly deporte = signal<Deporte>('futbol');
  private readonly ligaElegida = signal<Partial<Record<Deporte, LigaSlug>>>({});
  protected readonly liga = computed<LigaSlug>(() => this.ligaElegida()[this.deporte()] ?? DEPORTES[this.deporte()].ligas[0]);
  protected readonly ligasDelDeporte = computed(() => DEPORTES[this.deporte()].ligas);
  protected readonly elegido = signal(0);

  private readonly sonido = inject(SonidoService);
  protected readonly nombreDeporte = computed(() => DEPORTES[this.deporte()].nombre);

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

  /** Los partidos de la columna: en juego y la última jornada, o los próximos por orden de fecha. */
  protected readonly destacados = computed(() => {
    const l = this.liga();
    if (this.modo() === 'proximos') return this.store.proximos(l, 21).slice(0, 4);
    const vivos = this.store.enJuego(l);
    return [...vivos, ...this.store.ultimos(l).filter((p) => !vivos.some((v) => v.id === p.id))].slice(0, 4);
  });

  protected readonly escena = computed<Escena | null>(() => {
    const p = this.destacados()[Math.min(this.elegido(), this.destacados().length - 1)];
    if (!p) return null;
    const dep = INFO_LIGA[p.liga].deporte;
    const foto = dep === 'futbol' ? FOTO_EQUIPO[p.local.equipo] ?? FOTO_EQUIPO[p.visitante.equipo] ?? null : FOTO_DEPORTE[dep] ?? null;
    return { clave: p.id, partido: p, foto, recorte: dep === 'futbol' ? null : p.estrella?.foto ?? null, noticia: this.noticiaDe(p) };
  });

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
  /** La escena que se va: se pinta en dos trozos encima de la nueva y se rompe. */
  protected readonly saliente = signal<{ escena: Escena; titular: string } | null>(null);
  private anterior: { escena: Escena; titular: string } | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    usarMarcaDeporte(this.deporte);
    effect(() => {
      const e = this.escena();
      const t = this.titular();
      untracked(() => {
        if (this.anterior && e && this.anterior.escena.clave !== e.clave) {
          this.saliente.set(this.anterior);
          this.sonido.desgarro();
          clearTimeout(this.temporizador);
          this.temporizador = setTimeout(() => this.saliente.set(null), 620);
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
  protected readonly gruposTabla = computed(() => this.store.clasificaciones()[this.liga()]?.grupos ?? []);

  protected readonly actualizado = computed(() => {
    const en = this.store.actualizadoEn();
    return en ? `Actualizado ${haceCuanto(en, this.reloj.ahora())}` : '';
  });

  // ---------------------------------------------------------------- el panel del equipo
  private readonly panel = viewChild<ElementRef<HTMLDialogElement>>('panel');
  protected readonly equipoAbierto = signal<string | null>(null);
  protected readonly ficha = computed(() => {
    const id = this.equipoAbierto();
    const e = this.store.equipo(id);
    if (!id || !e) return null;
    const grupo = this.gruposTabla().find((g) => g.filas.some((f) => f.equipo === id));
    const fila = grupo?.filas.find((f) => f.equipo === id) ?? null;
    const donde = grupo?.nombre || INFO_LIGA[this.liga()].nombre;
    const suyos = this.store.todos().filter((p) => p.local.equipo === id || p.visitante.equipo === id);
    const recientes = suyos.filter((p) => p.estado === 'final').sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 5);
    const siguientes = suyos.filter((p) => p.estado === 'programado').sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 3);
    return { equipo: e, fila, donde, recientes, siguientes };
  });
  protected readonly columnas = computed(() => this.store.clasificaciones()[this.liga()]?.columnas ?? []);

  protected abrirEquipo(id: string): void {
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
  /** En orden de tiempo; «En juego» solo aparece cuando hay algo en juego. */
  protected readonly vistas = computed<('vivo' | 'jornada' | 'proximos')[]>(() => (this.vivos().length ? ['vivo', 'jornada', 'proximos'] : ['jornada', 'proximos']));
  /**
   * Qué partidos se ven primero: los que están en juego; si no hay, lo que esté más cerca en el tiempo,
   * la última jornada o los próximos. Se recalcula al cambiar de liga; dentro de la liga manda el usuario.
   */
  protected readonly vista = linkedSignal<string, 'jornada' | 'vivo' | 'proximos'>({
    // Solo al cambiar de liga o al llegar los datos; el directo (cada 30 s) no le quita la elección al usuario.
    source: () => `${this.liga()}|${this.store.carga()}`,
    computation: () => untracked(() => this.vistaInicial()),
  });
  private vistaInicial(): 'jornada' | 'vivo' | 'proximos' {
    if (this.vivos().length) return 'vivo';
    const ahora = Date.now();
    const ultimo = this.jornada().reduce((m, p) => Math.max(m, Date.parse(p.inicio)), 0);
    const siguiente = this.siguientes()[0] ? Date.parse(this.siguientes()[0].inicio) : Infinity;
    if (!ultimo) return 'proximos';
    return siguiente - ahora < ahora - ultimo ? 'proximos' : 'jornada';
  }
  protected readonly irVista = (i: number) => this.vista.set(this.vistas()[i]);
  protected readonly jornada = computed(() => this.store.ultimos(this.liga()));
  protected readonly vivos = computed(() => this.store.enJuego(this.liga()));
  protected readonly siguientes = computed(() => this.store.proximos(this.liga(), 21));
  protected readonly listaPartidos = computed(() => {
    const v = this.vista() === 'vivo' && !this.vivos().length ? 'jornada' : this.vista();
    return v === 'jornada' ? this.jornada() : v === 'vivo' ? this.vivos() : this.siguientes();
  });
  /** La lista en bloques: jornada (fútbol), semana (NFL) o noche (NBA). Resultados, lo último arriba. */
  protected readonly bloques = computed(() => {
    const c = this.clasificacion();
    const equipos = c ? c.grupos.reduce((n, g) => n + g.filas.length, 0) : 0;
    return agrupar(this.listaPartidos(), this.deporte(), Math.floor(equipos / 2), this.vista() === 'jornada');
  });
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
  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected escudo(id: string | null | undefined): string | null {
    return this.store.equipo(id)?.escudo ?? null;
  }
  protected resultado(p: Partido, id: string): 'v' | 'd' | 'e' {
    const mio = p.local.equipo === id ? p.local.marcador! : p.visitante.marcador!;
    const suyo = p.local.equipo === id ? p.visitante.marcador! : p.local.marcador!;
    return mio > suyo ? 'v' : mio < suyo ? 'd' : 'e';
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
