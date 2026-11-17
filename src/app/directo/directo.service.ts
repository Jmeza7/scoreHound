import { DOCUMENT, DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { LigaSlug } from '../data/models';

export interface PartidoDirecto {
  id: string;
  local: string;
  visitante: string;
  gl: number;
  gv: number;
  estado: 'en_juego' | 'final' | 'programado';
  reloj: string;
  inicio: string | null;
}

interface RespuestaDirecto {
  actualizado: string;
  ligas: Partial<Record<LigaSlug, PartidoDirecto[] | null>>;
}

/** Formato v2 de /api/directo (mismo «Partido» que public/data; ver docs/data-contract.md). */
interface PartidoV2 {
  id: string;
  estado: 'programado' | 'en_juego' | 'final' | 'aplazado' | 'cancelado';
  detalle: string | null;
  inicio: string;
  local: { equipo: string; marcador: number | null };
  visitante: { equipo: string; marcador: number | null };
}
interface RespuestaV2 {
  actualizadoEn: string;
  ligas: Partial<Record<LigaSlug, PartidoV2[] | null>>;
  equipos: Record<string, { corto: string }>;
}

/** Puente hasta el rediseño: la interfaz v1 sigue leyendo su formato antiguo. */
function aV1(r: RespuestaV2): RespuestaDirecto {
  const nombre = (id: string) => r.equipos[id]?.corto ?? '';
  const ligas: RespuestaDirecto['ligas'] = {};
  for (const [slug, partidos] of Object.entries(r.ligas) as [LigaSlug, PartidoV2[] | null][]) {
    ligas[slug] =
      partidos?.map((p) => ({
        id: p.id,
        local: nombre(p.local.equipo),
        visitante: nombre(p.visitante.equipo),
        gl: p.local.marcador ?? 0,
        gv: p.visitante.marcador ?? 0,
        estado: p.estado === 'en_juego' || p.estado === 'final' ? p.estado : 'programado',
        reloj: p.detalle ?? '',
        inicio: p.inicio,
      })) ?? null;
  }
  return { actualizado: r.actualizadoEn, ligas };
}

const CADA_MS = 30_000;
const DESTELLO_MS = 4_000;

/**
 * Marcadores en directo desde /api/directo (función de Vercel). Consulta cada 30 s
 * solo mientras la pestaña está visible; si falla, se queda con lo último que tenía.
 */
@Injectable({ providedIn: 'root' })
export class DirectoService {
  private readonly doc = inject(DOCUMENT);
  private readonly datos = signal<RespuestaDirecto | null>(null);
  /** Ids de partidos cuyo marcador acaba de cambiar (para el destello del LED). */
  readonly cambiados = signal<ReadonlySet<string>>(new Set());

  /** Partidos en juego por competición. */
  readonly enJuego = computed(() => {
    const ligas = this.datos()?.ligas ?? {};
    const out: Partial<Record<LigaSlug, PartidoDirecto[]>> = {};
    for (const [slug, partidos] of Object.entries(ligas) as [LigaSlug, PartidoDirecto[] | null][]) {
      const vivos = (partidos ?? []).filter((p) => p.estado === 'en_juego');
      if (vivos.length) out[slug] = vivos;
    }
    return out;
  });

  readonly hayDirecto = computed(() => Object.keys(this.enJuego()).length > 0);

  private temporizador: ReturnType<typeof setInterval> | null = null;
  private previos = new Map<string, string>();

  constructor() {
    const vista = () => this.doc.visibilityState === 'visible';
    const arrancar = () => {
      if (this.temporizador || !vista()) return;
      void this.cargar();
      this.temporizador = setInterval(() => void this.cargar(), CADA_MS);
    };
    const parar = () => {
      if (this.temporizador) clearInterval(this.temporizador);
      this.temporizador = null;
    };
    const alCambiar = () => (vista() ? arrancar() : parar());
    this.doc.addEventListener('visibilitychange', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      parar();
      this.doc.removeEventListener('visibilitychange', alCambiar);
    });
    arrancar();
  }

  private async cargar(): Promise<void> {
    try {
      const r = await fetch('/api/directo', { headers: { accept: 'application/json' } });
      if (!r.ok) return;
      const nuevo = aV1((await r.json()) as RespuestaV2);
      this.marcarCambios(nuevo);
      this.datos.set(nuevo);
    } catch {
      /* sin conexión o sin función: el bloque simplemente no aparece */
    }
  }

  private marcarCambios(nuevo: RespuestaDirecto): void {
    const cambiados = new Set<string>();
    for (const partidos of Object.values(nuevo.ligas)) {
      for (const p of partidos ?? []) {
        const marcador = `${p.gl}-${p.gv}`;
        const antes = this.previos.get(p.id);
        if (antes !== undefined && antes !== marcador) cambiados.add(p.id);
        this.previos.set(p.id, marcador);
      }
    }
    if (!cambiados.size) return;
    this.cambiados.set(cambiados);
    setTimeout(() => this.cambiados.set(new Set()), DESTELLO_MS);
  }
}
