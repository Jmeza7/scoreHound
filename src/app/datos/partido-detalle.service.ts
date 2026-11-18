import { Injectable, signal } from '@angular/core';
import { DetallePartido, Partido } from './tipos';

/**
 * El detalle de un partido, de /api/partido (que guarda la respuesta en el CDN de Vercel). Los terminados se
 * piden una vez por sesión; uno en juego se vuelve a pedir mientras su panel esté abierto (lo decide el panel).
 */
@Injectable({ providedIn: 'root' })
export class PartidoDetalleService {
  private readonly cache = new Map<string, DetallePartido>();
  readonly cargando = signal(false);

  async cargar(p: Partido, forzar = false): Promise<DetallePartido | null> {
    const guardado = this.cache.get(p.id);
    if (guardado && !forzar && guardado.estado === 'final') return guardado;
    this.cargando.set(true);
    try {
      const r = await fetch(`/api/partido?liga=${p.liga}&id=${encodeURIComponent(p.id.split(':')[1])}`, { headers: { accept: 'application/json' } });
      if (!r.ok) return guardado ?? null;
      const d = (await r.json()) as DetallePartido;
      this.cache.set(p.id, d);
      return d;
    } catch {
      return guardado ?? null;
    } finally {
      this.cargando.set(false);
    }
  }
}
