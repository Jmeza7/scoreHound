import type { Deporte, LigaSlug, Partido } from './tipos';

/**
 * Apuestas apuntadas a mano (Winamax no tiene API y no se piden contraseñas): cada selección es un mercado de un
 * partido que scoreHound resuelve con los marcadores que ya tiene. Sin cuotas de ninguna casa ni enlaces.
 */
export type Mercado = 'ganador' | 'doble' | 'total' | 'ambos' | 'handicap';
export interface Seleccion {
  partido: string;
  /** Liga, equipos y hora del partido al apuntarla, por si luego sale de la ventana de datos. */
  liga: LigaSlug;
  local: string;
  visitante: string;
  inicio: string;
  mercado: Mercado;
  /** ganador: local|empate|visitante · doble: 1X|X2|12 · total: mas|menos · ambos: si|no · handicap: local|visitante */
  eleccion: string;
  /** total: la línea (2,5 goles); handicap: lo que se suma al equipo elegido (−1,5). */
  linea: number | null;
}
export interface Apuesta {
  id: string;
  creada: string;
  importe: number | null;
  cuota: number | null;
  selecciones: Seleccion[];
  /** Lo que ya se decidió, por si el partido sale de la ventana de datos (14 días atrás). */
  resueltas?: Record<number, Estado>;
}

/** gana/pierde/nula: decidido · va-*: en juego, cómo iría si acabara ahora · pendiente: sin empezar. */
export type Estado = 'gana' | 'pierde' | 'nula' | 'va-gana' | 'va-pierde' | 'va-nula' | 'pendiente';

export const MERCADOS: Record<Deporte, Mercado[]> = {
  futbol: ['ganador', 'doble', 'total', 'ambos', 'handicap'],
  nba: ['ganador', 'total', 'handicap'],
  nfl: ['ganador', 'total', 'handicap'],
  lol: ['ganador', 'handicap'],
};
export const NOMBRE_MERCADO: Record<Mercado, string> = {
  ganador: 'Ganador',
  doble: 'Doble oportunidad',
  total: 'Más/menos',
  ambos: 'Ambos marcan',
  handicap: 'Hándicap',
};

const signo = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);

/** Cómo va una selección con el marcador de su partido. */
export function evaluar(s: Seleccion, p: Partido | undefined): Estado {
  if (!p || p.estado === 'programado') return 'pendiente';
  if (p.estado === 'aplazado' || p.estado === 'cancelado') return 'nula';
  const l = p.local.marcador ?? 0;
  const v = p.visitante.marcador ?? 0;
  const fin = p.estado === 'final';
  // r: 1 gana, 0 nula, -1 pierde, con el marcador de ahora.
  let r: number;
  switch (s.mercado) {
    case 'ganador':
      r = (s.eleccion === 'local' ? l > v : s.eleccion === 'visitante' ? v > l : l === v) ? 1 : -1;
      break;
    case 'doble':
      r = (s.eleccion === '1X' ? l >= v : s.eleccion === 'X2' ? v >= l : l !== v) ? 1 : -1;
      break;
    case 'total': {
      const d = signo(l + v - (s.linea ?? 0));
      r = s.eleccion === 'mas' ? d : -d;
      // El total solo sube: pasada la línea, «más» ya está ganada y «menos», perdida.
      if (!fin && d > 0) return s.eleccion === 'mas' ? 'gana' : 'pierde';
      break;
    }
    case 'ambos':
      r = (l > 0 && v > 0) === (s.eleccion === 'si') ? 1 : -1;
      // Con los dos marcando ya no hay vuelta atrás.
      if (!fin && l > 0 && v > 0) return s.eleccion === 'si' ? 'gana' : 'pierde';
      break;
    case 'handicap': {
      const [suyo, otro] = s.eleccion === 'local' ? [l, v] : [v, l];
      r = signo(suyo + (s.linea ?? 0) - otro);
      break;
    }
  }
  const e = r > 0 ? 'gana' : r < 0 ? 'pierde' : 'nula';
  return fin ? e : (`va-${e}` as Estado);
}

/** Cómo va la apuesta entera (una combinada pierde con una sola selección perdida). */
export function estadoApuesta(estados: Estado[]): Estado {
  if (estados.includes('pierde')) return 'pierde';
  if (estados.every((e) => e === 'gana' || e === 'nula')) return estados.every((e) => e === 'nula') ? 'nula' : 'gana';
  if (estados.includes('pendiente') && !estados.some((e) => e.startsWith('va-'))) return 'pendiente';
  if (estados.includes('va-pierde')) return 'va-pierde';
  return estados.every((e) => e === 'gana' || e === 'nula' || e === 'va-nula') ? 'va-nula' : 'va-gana';
}

/** «Más de 2,5», «Atlético −1,5», «1X»… */
export function textoSeleccion(s: Seleccion, local: string, visitante: string): string {
  const linea = (n: number | null) => (n === null ? '' : `${n > 0 && s.mercado === 'handicap' ? '+' : ''}${String(n).replace('.', ',')}`);
  switch (s.mercado) {
    case 'ganador':
      return s.eleccion === 'empate' ? 'Empate' : `Gana ${s.eleccion === 'local' ? local : visitante}`;
    case 'doble':
      return s.eleccion === '1X' ? `${local} o empate` : s.eleccion === 'X2' ? `Empate o ${visitante}` : `${local} o ${visitante}`;
    case 'total':
      return `${s.eleccion === 'mas' ? 'Más' : 'Menos'} de ${linea(s.linea)}`;
    case 'ambos':
      return s.eleccion === 'si' ? 'Ambos marcan: sí' : 'Ambos marcan: no';
    case 'handicap':
      return `${s.eleccion === 'local' ? local : visitante} ${linea(s.linea)}`;
  }
}
