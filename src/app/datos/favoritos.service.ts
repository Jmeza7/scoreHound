import { Injectable, signal } from '@angular/core';

const ALMACEN = 'sh-favoritos';

/** Equipos favoritos, solo en este navegador (localStorage, sin cuentas). */
@Injectable({ providedIn: 'root' })
export class FavoritosService {
  readonly ids = signal<ReadonlySet<string>>(this.leer());

  es(id: string): boolean {
    return this.ids().has(id);
  }

  alternar(id: string): void {
    const s = new Set(this.ids());
    if (s.has(id)) s.delete(id);
    else s.add(id);
    this.ids.set(s);
    try {
      localStorage.setItem(ALMACEN, JSON.stringify([...s]));
    } catch {
      /* sin almacenamiento: los favoritos duran lo que la visita */
    }
  }

  private leer(): ReadonlySet<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(ALMACEN) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  }
}
