import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { SonidoService } from './sonido.service';
import { Partido, RespuestaDirecto } from './tipos';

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
  private readonly ultima = signal<RespuestaDirecto | null>(null);

  /** Partidos de hoy tal como llegan del directo, por id. */
  readonly porId = computed(() => {
    const m = new Map<string, Partido>();
    for (const lista of Object.values(this.ultima()?.ligas ?? {})) for (const p of lista ?? []) m.set(p.id, p);
    return m;
  });
  readonly actualizadoEn = computed(() => this.ultima()?.actualizadoEn ?? null);
  /** Ids de partidos cuyo marcador acaba de cambiar (para destacarlos un momento). */
  readonly cambiados = signal<ReadonlySet<string>>(new Set());
  /** Quién acaba de marcar en cada partido que ha cambiado (4 s): para el destello con su color. */
  readonly tantos = signal<ReadonlyMap<string, 'local' | 'visitante'>>(new Map());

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
    for (const lista of Object.values(nuevo.ligas)) {
      for (const p of lista ?? []) {
        const m = `${p.local.marcador}-${p.visitante.marcador}`;
        const antes = this.previos.get(p.id);
        if (antes !== undefined && antes !== m) {
          cambiados.add(p.id);
          const [l, v] = antes.split('-').map(Number);
          lados.set(p.id, (p.local.marcador ?? 0) - (l || 0) >= (p.visitante.marcador ?? 0) - (v || 0) ? 'local' : 'visitante');
        }
        this.previos.set(p.id, m);
      }
    }
    if (!cambiados.size) return;
    this.sonido.tanto();
    this.cambiados.set(cambiados);
    this.tantos.set(lados);
    setTimeout(() => {
      this.cambiados.set(new Set());
      this.tantos.set(new Map());
    }, 4_000);
  }

  /** ?demo=tanto: el destello de un tanto sobre un partido, sin tocar su marcador (solo para verlo). */
  simularTanto(id: string, lado: 'local' | 'visitante'): void {
    this.cambiados.set(new Set([id]));
    this.tantos.set(new Map([[id, lado]]));
    this.sonido.tanto();
    setTimeout(() => {
      this.cambiados.set(new Set());
      this.tantos.set(new Map());
    }, 4_000);
  }
}
