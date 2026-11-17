// Fechas y horas siempre en hora de Madrid; los datos vienen en UTC.
import { Injectable, signal } from '@angular/core';

const fDia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', day: 'numeric', month: 'short' });
const fHora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });

export const dia = (iso: string): string => fDia.format(new Date(iso)).replace(/\./g, '');
export const hora = (iso: string): string => fHora.format(new Date(iso));

export function haceCuanto(iso: string, ahora: number): string {
  const min = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60_000));
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}

/** Un reloj que avanza cada 30 s, para que «hace X» se recalcule solo. */
@Injectable({ providedIn: 'root' })
export class Reloj {
  readonly ahora = signal(Date.now());
  constructor() {
    setInterval(() => this.ahora.set(Date.now()), 30_000);
  }
}
