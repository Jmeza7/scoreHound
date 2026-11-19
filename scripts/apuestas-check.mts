// Comprobación de cómo se resuelven las apuestas: node scripts/apuestas-check.mts
import assert from 'node:assert/strict';
import { estadoApuesta, evaluar, type Seleccion } from '../src/app/datos/apuestas.ts';

const p = (l: number, v: number, estado = 'final') => ({ estado, local: { marcador: l }, visitante: { marcador: v } }) as never;
const s = (mercado: Seleccion['mercado'], eleccion: string, linea: number | null = null): Seleccion => ({ partido: 'x', liga: 'laliga', local: 'a', visitante: 'b', inicio: '', mercado, eleccion, linea });

assert.equal(evaluar(s('ganador', 'local'), p(2, 1)), 'gana');
assert.equal(evaluar(s('ganador', 'empate'), p(1, 1)), 'gana');
assert.equal(evaluar(s('ganador', 'visitante'), p(1, 0, 'en_juego')), 'va-pierde');
assert.equal(evaluar(s('doble', '1X'), p(0, 0)), 'gana');
assert.equal(evaluar(s('doble', '12'), p(0, 0)), 'pierde');
assert.equal(evaluar(s('total', 'mas', 2.5), p(2, 1, 'en_juego')), 'gana'); // pasada la línea, ya no se pierde
assert.equal(evaluar(s('total', 'menos', 2.5), p(1, 0, 'en_juego')), 'va-gana');
assert.equal(evaluar(s('total', 'mas', 3), p(2, 1)), 'nula');
assert.equal(evaluar(s('ambos', 'si'), p(1, 1, 'en_juego')), 'gana');
assert.equal(evaluar(s('handicap', 'local', -1.5), p(2, 1)), 'pierde');
assert.equal(evaluar(s('handicap', 'visitante', 5.5), p(110, 105)), 'gana');
assert.equal(evaluar(s('handicap', 'local', -1), p(2, 1)), 'nula');
assert.equal(evaluar(s('ganador', 'local'), p(0, 0, 'programado')), 'pendiente');
assert.equal(evaluar(s('ganador', 'local'), p(0, 0, 'aplazado')), 'nula');

assert.equal(estadoApuesta(['gana', 'pierde', 'va-gana']), 'pierde');
assert.equal(estadoApuesta(['gana', 'nula']), 'gana');
assert.equal(estadoApuesta(['nula', 'nula']), 'nula');
assert.equal(estadoApuesta(['gana', 'pendiente']), 'pendiente');
assert.equal(estadoApuesta(['va-gana', 'pendiente']), 'va-gana');
assert.equal(estadoApuesta(['va-gana', 'va-pierde']), 'va-pierde');
console.log('apuestas: ok');

// ---- leer una captura (texto como el que da el OCR)
import { leerCaptura, plano } from '../src/app/datos/captura.ts';
const eq: Record<string, string[]> = { atm: ['atletico de madrid', 'atletico'], bar: ['fc barcelona', 'barcelona', 'barca'], rma: ['real madrid'], val: ['valencia'] };
const par = (id: string, l: string, v: string) => ({ id, liga: 'laliga', inicio: '2026-11-22T20:00:00Z', estado: 'programado', local: { equipo: l, marcador: null }, visitante: { equipo: v, marcador: null } }) as never;
const partidos = [par('p1', 'atm', 'bar'), par('p2', 'rma', 'val')];
const nombres = (id: string) => eq[id].map((n) => plano(n).trim());

const winamax = `Mis apuestas\nCombinada (2)\nAtlético de Madrid - FC Barcelona\nResultado del partido\nFC Barcelona  2,10\nReal Madrid - Valencia\nTotal de goles\nMás de 2,5  1,65\nCuota total 3,46\nApuesta 10,00 €\nGanancias potenciales 34,60 €`;
const w = leerCaptura(winamax, partidos, nombres);
assert.equal(w.selecciones.length, 2);
assert.deepEqual([w.selecciones[0].partido, w.selecciones[0].mercado, w.selecciones[0].eleccion], ['p1', 'ganador', 'visitante']);
assert.deepEqual([w.selecciones[1].mercado, w.selecciones[1].eleccion, w.selecciones[1].linea], ['total', 'mas', 2.5]);
assert.equal(w.cuota, 3.46);
assert.equal(w.importe, 10);

const bet365 = `Sencilla\nAmbos equipos marcan\nSí @ 1.80\nAtlético v Barcelona\nImporte 5.00 €`;
const b = leerCaptura(bet365, partidos, nombres);
assert.deepEqual([b.selecciones[0].mercado, b.selecciones[0].eleccion], ['ambos', 'si']);
assert.equal(b.importe, 5);

const empate = `Atlético de Madrid vs Barcelona\n1X2\nEmpate 3.40`;
assert.equal(leerCaptura(empate, partidos, nombres).selecciones[0].eleccion, 'empate');
assert.equal(leerCaptura('Mis apuestas\nNada que ver aquí', partidos, nombres).selecciones.length, 0);
console.log('capturas: ok');
