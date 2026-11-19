import type { Partido } from './tipos';
import type { Seleccion } from './apuestas';

/**
 * Lee el texto de una captura de «Mis apuestas» (Winamax, bet365… sacado con OCR en el navegador) y adivina la
 * apuesta: qué partidos nuestros salen (los dos equipos cerca), el mercado y la elección de cada uno, la cuota y el
 * importe. Es una propuesta: el usuario la revisa antes de guardarla.
 */
export interface Lectura {
  selecciones: Seleccion[];
  importe: number | null;
  cuota: number | null;
}

/** Texto sin tildes ni mayúsculas, con espacios a los lados para buscar palabras enteras. */
export const plano = (t: string) => ` ${t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9+.,-]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
const numero = (s: string) => Number(s.replace(',', '.'));
const contiene = (linea: string, nombres: string[]) => nombres.some((n) => linea.includes(` ${n} `));

export function leerCaptura(texto: string, partidos: Partido[], nombres: (id: string) => string[]): Lectura {
  const lineas = texto.split(/\n+/).map(plano).filter((l) => l.trim());
  // Los partidos que salen: los dos equipos en la misma línea o a dos líneas como mucho.
  const hallados: { p: Partido; i: number; nl: string[]; nv: string[] }[] = [];
  for (const p of partidos) {
    const nl = nombres(p.local.equipo);
    const nv = nombres(p.visitante.equipo);
    for (let i = 0; i < lineas.length; i++) {
      if (!contiene(lineas[i], nl)) continue;
      const cerca = lineas.slice(Math.max(0, i - 2), i + 3);
      if (cerca.some((l) => contiene(l, nv))) {
        hallados.push({ p, i, nl, nv });
        break;
      }
    }
  }
  hallados.sort((a, b) => a.i - b.i);

  const selecciones = hallados.map(({ p, i, nl, nv }, k) => {
    // Su zona: desde dos líneas antes hasta el siguiente partido (ahí va el mercado y la elección).
    const zona = lineas.slice(Math.max(0, i - 2), hallados[k + 1]?.i ?? i + 7);
    const z = zona.join(' ');
    const base = { partido: p.id, liga: p.liga, local: p.local.equipo, visitante: p.visitante.equipo, inicio: p.inicio };
    const total = z.match(/ (mas|over|menos|under) (?:de )?(\d+[.,]5) /);
    if (total) return { ...base, mercado: 'total', eleccion: /mas|over/.test(total[1]) ? 'mas' : 'menos', linea: numero(total[2]) } as Seleccion;
    if (/ambos (equipos )?marcan|btts/.test(z)) return { ...base, mercado: 'ambos', eleccion: /marcan:? no |btts:? no /.test(z) ? 'no' : 'si', linea: null } as Seleccion;
    const doble = z.match(/ (1x|x2|12) /);
    if (/doble oportunidad/.test(z) || doble) return { ...base, mercado: 'doble', eleccion: (doble?.[1] ?? '1x').toUpperCase(), linea: null } as Seleccion;
    // El equipo elegido: el que sale solo en una línea (la de la elección), sin el otro.
    const solo = (propios: string[], otros: string[]) => zona.find((l) => contiene(l, propios) && !contiene(l, otros));
    const lineaL = solo(nl, nv);
    const lineaV = solo(nv, nl);
    const handicap = (lineaL ?? lineaV ?? z).match(/ ([+-]\d+(?:[.,]\d)?) /);
    if (/handicap/.test(z) && handicap) return { ...base, mercado: 'handicap', eleccion: lineaL ? 'local' : 'visitante', linea: numero(handicap[1]) } as Seleccion;
    if (/ empate /.test(z) && !lineaL && !lineaV) return { ...base, mercado: 'ganador', eleccion: 'empate', linea: null } as Seleccion;
    return { ...base, mercado: 'ganador', eleccion: lineaV && !lineaL ? 'visitante' : 'local', linea: null } as Seleccion;
  });

  const todo = lineas.join(' ');
  const cuota = todo.match(/cuota(?: total)?:? (\d+[.,]\d+) /);
  const importe = todo.match(/(?:importe|apuesta|apostado|stake)(?: total)?:? (\d+(?:[.,]\d{1,2})?) ?(?:€|eur)?/);
  return { selecciones, cuota: cuota ? numero(cuota[1]) : null, importe: importe ? numero(importe[1]) : null };
}
