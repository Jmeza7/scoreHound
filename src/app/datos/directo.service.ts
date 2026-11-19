import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { SonidoService } from './sonido.service';
import { EventoPartido, INFO_LIGA, Partido, RespuestaDirecto } from './tipos';
import { PartidoDetalleService } from './partido-detalle.service';

/** Un aviso del directo para cuando no se está en la portada: un gol, un TD o el final de un cuarto. */
export interface AvisoDirecto {
  clave: string;
  partido: Partido;
  /** «¡Gol!», «¡Touchdown!», «Fin del 2.º cuarto»… */
  titulo: string;
  /** El autor y el minuto, si se saben. */
  quien: string | null;
  lado: 'local' | 'visitante' | null;
  /** Un aviso de tus apuestas (sale en todas las páginas, también en la portada). */
  apuesta?: 'gana' | 'pierde' | 'neutro';
}

/** Un tanto en directo: quién marca (el lado, para su color) y, si se sabe, el grito y el autor («Simeone · 10'»). */
export interface Tanto {
  lado: 'local' | 'visitante';
  grito: string | null;
  quien: string | null;
}

const ANOTA_FUTBOL = new Set(['gol', 'gol_propia', 'penalti']);
const ANOTA_NFL = new Set(['td', 'fg', 'safety', 'dos']);

/** El grito y el autor de una jugada de anotación (de /api/partido). */
export function gritoDe(e: EventoPartido): { grito: string; quien: string | null } {
  const grito = { gol: '¡Gol!', penalti: '¡Gol de penalti!', gol_propia: '¡Gol en propia!', td: '¡Touchdown!', fg: '¡Field goal!', safety: '¡Safety!', dos: '¡Conversión de dos!' }[e.tipo as string] ?? '¡Anotan!';
  // En la NFL ESPN no da el jugador suelto: va al principio de la jugada («Cam Skattebo 1 Yd Rush…»).
  const jugador = e.jugador ?? e.texto?.match(/^([A-Z][\w.'-]+(?: [A-Z][\w.'-]+)+?) \d/)?.[1] ?? null;
  const quien = [jugador, e.minuto].filter(Boolean).join(' · ');
  return { grito, quien: quien || null };
}

/** La última jugada de anotación de un partido, si su deporte las tiene (fútbol y NFL). */
export function ultimaAnotacion(eventos: EventoPartido[], deporte: string): EventoPartido | null {
  const vale = deporte === 'futbol' ? ANOTA_FUTBOL : deporte === 'nfl' ? ANOTA_NFL : null;
  return vale ? [...eventos].reverse().find((e) => vale.has(e.tipo)) ?? null : null;
}

const CADA_MS = 30_000;
const REVISA_MS = 60_000;
const HORA = 3_600_000;

/**
 * Marcadores en directo desde /api/directo (función de Vercel con caché de 30 s en el CDN).
 * Reglas de coste (CLAUDE.md): solo consulta mientras hay partidos en juego (o que deberían
 * estarlo según el calendario) y nunca con la pestaña oculta. Si falla, se queda con lo último.
 */
@Injectable({ providedIn: 'root' })
export class DirectoService {
  private readonly doc = inject(DOCUMENT);
  private readonly sonido = inject(SonidoService);
  private readonly detalles = inject(PartidoDetalleService);
  private readonly ultima = signal<RespuestaDirecto | null>(null);
  /** ?demo=directo: un partido ya jugado repetido como si fuera en directo (encima de lo real). */
  private readonly simulados = signal<ReadonlyMap<string, Partido>>(new Map());

  /** Partidos de hoy tal como llegan del directo, por id (y los de la demostración, si la hay). */
  readonly porId = computed(() => {
    const m = new Map<string, Partido>();
    for (const lista of Object.values(this.ultima()?.ligas ?? {})) for (const p of lista ?? []) m.set(p.id, p);
    for (const [id, p] of this.simulados()) m.set(id, p);
    return m;
  });
  readonly actualizadoEn = computed(() => this.ultima()?.actualizadoEn ?? null);
  /** Ids de partidos cuyo marcador acaba de cambiar (para destacarlos un momento). */
  readonly cambiados = signal<ReadonlySet<string>>(new Set());
  /** Quién acaba de marcar en cada partido que ha cambiado (4 s): el destello con su color, el grito y el autor. */
  readonly tantos = signal<ReadonlyMap<string, Tanto>>(new Map());
  /** Avisos del directo (los pinta piezas/avisos-directo.ts fuera de la portada); se van solos a los 7 s. */
  readonly avisos = signal<AvisoDirecto[]>([]);
  private detallesPrevios = new Map<string, string | null>();

  private partidos: () => Partido[] = () => [];
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private previos = new Map<string, string>();

  constructor() {
    const alCambiar = () => (this.visible() ? this.programa(0) : this.parar());
    this.doc.addEventListener('visibilitychange', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      this.parar();
      this.doc.removeEventListener('visibilitychange', alCambiar);
    });
  }

  /** El store le pasa cómo leer el calendario; desde ahí decide si hace falta consultar. */
  vigilar(partidos: () => Partido[]): void {
    this.partidos = partidos;
    this.programa(0);
  }

  /** ¿Hay algo que pueda estar en juego ahora? En juego según el directo, o empezado hace menos de 4 h sin terminar. */
  private hayQueMirar(): boolean {
    const ahora = Date.now();
    return this.partidos().some((p) => {
      if (p.estado === 'en_juego') return true;
      const t = Date.parse(p.inicio);
      return p.estado === 'programado' && t <= ahora && ahora - t < 4 * HORA;
    });
  }

  private visible(): boolean {
    return this.doc.visibilityState === 'visible';
  }

  private parar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
  }

  private programa(ms: number): void {
    this.parar();
    if (!this.visible()) return;
    this.temporizador = setTimeout(async () => {
      // Sin partidos en juego no se llama a la función: se vuelve a mirar el calendario en un minuto.
      if (this.hayQueMirar()) await this.cargar();
      this.programa(this.hayQueMirar() ? CADA_MS : REVISA_MS);
    }, ms);
  }

  private async cargar(): Promise<void> {
    try {
      const r = await fetch('/api/directo', { headers: { accept: 'application/json' } });
      if (!r.ok) return;
      const nuevo = (await r.json()) as RespuestaDirecto;
      this.marcarCambios(nuevo);
      this.ultima.set(nuevo);
    } catch {
      /* sin conexión o sin función: se queda lo último que había */
    }
  }

  private marcarCambios(nuevo: RespuestaDirecto): void {
    const cambiados = new Set<string>();
    const lados = new Map<string, 'local' | 'visitante'>();
    const porId = new Map<string, Partido>();
    for (const lista of Object.values(nuevo.ligas)) {
      for (const p of lista ?? []) {
        const m = `${p.local.marcador}-${p.visitante.marcador}`;
        const antes = this.previos.get(p.id);
        if (antes !== undefined && antes !== m) {
          cambiados.add(p.id);
          porId.set(p.id, p);
          const [l, v] = antes.split('-').map(Number);
          lados.set(p.id, (p.local.marcador ?? 0) - (l || 0) >= (p.visitante.marcador ?? 0) - (v || 0) ? 'local' : 'visitante');
        }
        this.previos.set(p.id, m);
        this.finDeCuarto(p);
      }
    }
    if (!cambiados.size) return;
    const tantos = new Map<string, Tanto>();
    for (const [id, lado] of lados) {
      const dep = INFO_LIGA[porId.get(id)!.liga].deporte;
      tantos.set(id, { lado, grito: dep === 'futbol' ? '¡Gol!' : dep === 'nfl' ? '¡Anotan!' : null, quien: null });
    }
    this.anunciar(cambiados, tantos, [...porId.values()].map((p) => INFO_LIGA[p.liga].deporte));
    for (const p of porId.values()) {
      const t = tantos.get(p.id)!;
      if (t.grito) this.avisar(p, t);
    }
    // Quién ha marcado: la última jugada de anotación del partido (/api/partido, con caché de 30 s en el CDN).
    for (const p of porId.values()) {
      const dep = INFO_LIGA[p.liga].deporte;
      if (dep !== 'futbol' && dep !== 'nfl') continue;
      void this.detalles.cargar(p, true).then((d) => {
        const e = d ? ultimaAnotacion(d.eventos, dep) : null;
        const t = this.tantos().get(p.id);
        if (!e) return;
        const g = gritoDe(e);
        if (t) this.tantos.update((m) => new Map(m).set(p.id, { ...t, ...g }));
        this.avisos.update((a) => a.map((x) => (x.partido.id === p.id && !x.quien ? { ...x, titulo: g.grito, quien: g.quien } : x)));
      });
    }
  }

  /** NBA: al acabar un cuarto (o al descanso), un aviso con el marcador. */
  private finDeCuarto(p: Partido): void {
    if (INFO_LIGA[p.liga].deporte !== 'nba') return;
    const antes = this.detallesPrevios.get(p.id);
    this.detallesPrevios.set(p.id, p.detalle);
    if (antes !== undefined && antes !== p.detalle && /^(Fin del|Descanso)/.test(p.detalle ?? '')) this.avisar(p, null, p.detalle!);
  }

  /** Un aviso nuevo (como mucho 3 a la vista), que se va solo a los 7 s. */
  private avisar(p: Partido, t: Tanto | null, titulo?: string): void {
    const a: AvisoDirecto = { clave: `${p.id}-${Date.now()}`, partido: p, titulo: titulo ?? t?.grito ?? '', quien: t?.quien ?? null, lado: t?.lado ?? null };
    this.avisos.update((x) => [a, ...x].slice(0, 3));
    setTimeout(() => this.quitarAviso(a.clave), 7_000);
  }
  /** Un aviso de tus apuestas: «¡Apuesta ganada!», «Tu apuesta se tuerce»… */
  avisarApuesta(p: Partido, titulo: string, quien: string, tono: 'gana' | 'pierde' | 'neutro'): void {
    const a: AvisoDirecto = { clave: `apuesta-${p.id}-${Date.now()}`, partido: p, titulo, quien, lado: null, apuesta: tono };
    this.avisos.update((x) => [a, ...x].slice(0, 3));
    setTimeout(() => this.quitarAviso(a.clave), 7_000);
  }
  quitarAviso(clave: string): void {
    this.avisos.update((x) => x.filter((a) => a.clave !== clave));
  }

  /** El destello y el sonido de uno o varios tantos (4 s). El gol y el TD suenan con el efecto de su deporte. */
  private anunciar(cambiados: Set<string>, tantos: Map<string, Tanto>, deportes: string[]): void {
    const gol = deportes.find((d) => d === 'futbol' || d === 'nfl');
    if (gol) this.sonido.gol(gol as 'futbol' | 'nfl');
    else this.sonido.tanto();
    this.cambiados.set(cambiados);
    this.tantos.set(tantos);
    clearTimeout(this.apagar);
    this.apagar = setTimeout(() => {
      this.cambiados.set(new Set());
      this.tantos.set(new Map());
    }, 4_000);
  }
  private apagar: ReturnType<typeof setTimeout> | undefined;

  /** ?demo=directo: pone un partido «en directo» (sus datos simulados) y, si trae tanto, lo anuncia. */
  simular(p: Partido, tanto: Tanto | null): void {
    this.simulados.update((m) => new Map(m).set(p.id, p));
    this.finDeCuarto(p);
    if (tanto) {
      this.anunciar(new Set([p.id]), new Map([[p.id, tanto]]), [INFO_LIGA[p.liga].deporte]);
      if (tanto.grito) this.avisar(p, tanto);
    }
  }
  finSimulacion(): void {
    this.simulados.set(new Map());
  }

}
