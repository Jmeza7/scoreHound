import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatosStore } from './datos.store';
import { DirectoService } from './directo.service';
import { Apuesta, Estado, Seleccion, estadoApuesta, evaluar, textoSeleccion } from './apuestas';
import { Partido } from './tipos';
import { plano } from './captura';

const CLAVE = 'sh-apuestas';

/** Lo que se dice al cambiar el estado de una apuesta (solo los cambios que importan). */
const AVISO: Partial<Record<Estado, { titulo: string; tono: 'gana' | 'pierde' | 'neutro' }>> = {
  gana: { titulo: '¡Apuesta ganada!', tono: 'gana' },
  pierde: { titulo: 'Apuesta perdida', tono: 'pierde' },
  nula: { titulo: 'Apuesta nula: te devuelven lo apostado', tono: 'neutro' },
  'va-gana': { titulo: 'Tu apuesta va ganando', tono: 'gana' },
  'va-pierde': { titulo: 'Tu apuesta se tuerce', tono: 'pierde' },
};

/**
 * Tus apuestas, solo en este navegador (localStorage, como los favoritos y Sleeper): sin cuentas ni servidor.
 * Se resuelven con los marcadores del calendario y del directo, y cuando una cambia de rumbo o se decide, sale un
 * aviso con los del directo, en cualquier página.
 */
@Injectable({ providedIn: 'root' })
export class ApuestasService {
  private readonly store = inject(DatosStore);
  private readonly directo = inject(DirectoService);
  readonly lista = signal<Apuesta[]>(this.leer());

  /** Cada apuesta con el partido y el estado de cada selección, y el de la apuesta entera. */
  readonly vivas = computed(() => {
    const porId = new Map(this.store.todos().map((p) => [p.id, p]));
    return this.lista().map((a) => {
      const sels = a.selecciones.map((s, i) => {
        const p = porId.get(s.partido);
        return { s, p, estado: p ? evaluar(s, p) : (a.resueltas?.[i] ?? 'pendiente') };
      });
      return { a, sels, estado: estadoApuesta(sels.map((x) => x.estado)) };
    });
  });

  constructor() {
    // Lo decidido se guarda, por si el partido sale de los 14 días de datos.
    effect(() => {
      for (const v of this.vivas()) {
        const nuevas = v.sels.map((x, i) => [i, x.estado] as const).filter(([i, e]) => (e === 'gana' || e === 'pierde' || e === 'nula') && v.a.resueltas?.[i] !== e);
        if (nuevas.length) untracked(() => this.cambiar(v.a.id, (a) => ({ ...a, resueltas: { ...a.resueltas, ...Object.fromEntries(nuevas) } })));
      }
    });
    // Los avisos: solo cambios vistos en esta visita (al entrar no se avisa de lo que ya estaba así).
    const antes = new Map<string, Estado>();
    effect(() => {
      // Hasta que llegan los datos, todo parece «por jugar»: no se cuenta como cambio.
      if (this.store.carga() !== 'listo') return;
      for (const v of this.vivas()) {
        const previo = antes.get(v.a.id);
        antes.set(v.a.id, v.estado);
        const aviso = AVISO[v.estado];
        if (previo === undefined || previo === v.estado || !aviso || previo === 'gana' || previo === 'pierde' || previo === 'nula') continue;
        // El partido que la ha movido: el primero en juego, o el último de la apuesta.
        const x = v.sels.find((y) => y.p?.estado === 'en_juego') ?? v.sels.at(-1);
        if (!x?.p) continue;
        untracked(() => this.directo.avisarApuesta(x.p!, aviso.titulo, this.texto(x.s, x.p!), aviso.tono));
      }
    });
  }

  guardar(selecciones: Seleccion[], importe: number | null, cuota: number | null): void {
    const a: Apuesta = { id: crypto.randomUUID(), creada: new Date().toISOString(), importe, cuota, selecciones };
    this.escribir([a, ...this.lista()]);
  }
  borrar(id: string): void {
    this.escribir(this.lista().filter((a) => a.id !== id));
  }

  /** «Atlético −1,5», con los nombres cortos de los equipos. */
  texto(s: Seleccion, p: Partido | undefined): string {
    return textoSeleccion(s, this.corto(p?.local.equipo ?? s.local), this.corto(p?.visitante.equipo ?? s.visitante));
  }

  /** Los nombres con los que puede salir un equipo en una captura («atletico de madrid», «atletico», «t1»…). */
  nombres(id: string): string[] {
    const e = this.store.equipo(id);
    if (!e) return [];
    const quita = (t: string) => t.replace(/^(fc|cf|cd|ud|sd|rcd|rc|ca|club|afc)\s+/i, '').replace(/\s+(fc|cf|afc)$/i, '');
    // Las siglas solo en LoL (T1, G2, BLG): en el resto se confunden con cualquier palabra.
    const lista = [e.nombre, e.corto, quita(e.nombre), ...(e.deporte === 'lol' ? [e.abrev] : [])];
    return [...new Set(lista.map((n) => plano(n).trim()).filter((n) => n.length >= (e.deporte === 'lol' ? 2 : 4)))];
  }
  corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }

  private cambiar(id: string, f: (a: Apuesta) => Apuesta): void {
    this.escribir(this.lista().map((a) => (a.id === id ? f(a) : a)));
  }
  private escribir(lista: Apuesta[]): void {
    this.lista.set(lista);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(lista));
    } catch {
      /* sin almacenamiento: las apuestas duran lo que la visita */
    }
  }
  private leer(): Apuesta[] {
    try {
      return JSON.parse(localStorage.getItem(CLAVE) ?? '[]') as Apuesta[];
    } catch {
      return [];
    }
  }
}
