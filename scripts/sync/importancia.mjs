// Importancia de un partido terminado: una puntuación y los motivos, en español, para que la
// interfaz pueda decir por qué un partido sale el primero. Ver docs/data-contract.md.
//
// Lo que pesa, de más a menos: lo que había en juego por la clasificación, la competición,
// la sorpresa, la igualdad y el final, y las actuaciones individuales. Los favoritos de cada
// usuario no entran aquí: el cliente los pone siempre delante.

const PESO_COMPETICION = { champions: 3, laliga: 2, premier: 1.5, championship: 0, nba: 0, nfl: 0 };
const ARRIBA = 4; // «de arriba»: entre los 4 primeros de su tabla (NFL: de su conferencia)
const ordinal = (n) => `${n}.º`;

/**
 * @param p        partido terminado (con goles o estrella)
 * @param deporte  'futbol' | 'nba' | 'nfl'
 * @param rango    puesto de cada equipo: { 'futbol:83': 1, ... }
 */
export function importancia(p, deporte, rango) {
  const a = p.local.marcador, b = p.visitante.marcador, dif = Math.abs(a - b);
  const motivos = [];
  let s = PESO_COMPETICION[p.liga] ?? 0;
  if (p.liga === 'champions') motivos.push('Champions League');

  // 1. Lo que había en juego
  const rl = rango[p.local.equipo], rv = rango[p.visitante.equipo];
  const arriba = (r) => r && r <= ARRIBA;
  if (arriba(rl) && arriba(rv)) {
    s += 5;
    motivos.push(`duelo de arriba (${ordinal(Math.min(rl, rv))} contra ${ordinal(Math.max(rl, rv))})`);
  } else if (arriba(rl) || arriba(rv)) {
    s += 2;
    motivos.push(`juega el ${ordinal(arriba(rl) ? rl : rv)}`);
  }
  if ((rl === 1 || rv === 1) && !(arriba(rl) && arriba(rv))) s += 1;

  // 2. La sorpresa: gana el de abajo a uno de arriba
  if (a !== b && rl && rv) {
    const [rg, rp] = a > b ? [rl, rv] : [rv, rl];
    if (arriba(rp) && rg - rp >= 8) {
      s += 3;
      motivos.push(`campanada: el ${ordinal(rg)} gana al ${ordinal(rp)}`);
    }
  }

  // 3. Igualdad y final
  const igualado = deporte === 'futbol' ? dif <= 1 : deporte === 'nba' ? dif <= 5 : dif <= 3;
  if (igualado) {
    s += 2;
    if (deporte !== 'futbol') motivos.push(`decidido por ${dif}`);
  }
  if (/prórroga/.test(p.detalle ?? '')) {
    s += 2;
    motivos.push('prórroga');
  }
  if (deporte === 'futbol' && p.goles?.length) {
    // Los goles en orden: remontadas y goles decisivos al final.
    let gl = 0, gv = 0, ultimoCambio = null;
    const ibaPerdiendo = { local: false, visitante: false };
    for (const g of p.goles) {
      const antes = Math.sign(gl - gv);
      if (g.equipo === p.local.equipo) gl++;
      else gv++;
      if (gl < gv) ibaPerdiendo.local = true;
      if (gv < gl) ibaPerdiendo.visitante = true;
      if (Math.sign(gl - gv) !== antes) ultimoCambio = g;
    }
    const ganador = a > b ? 'local' : a < b ? 'visitante' : null;
    if (ganador && ibaPerdiendo[ganador]) {
      s += 2;
      motivos.push('remontada');
    }
    if (ultimoCambio && ultimoCambio.segundos >= 85 * 60) {
      s += 2;
      motivos.push(a === b ? `empate en el ${ultimoCambio.minuto}` : `gol decisivo en el ${ultimoCambio.minuto}`);
    }
    if (a + b >= 5) {
      s += 1;
      motivos.push(`${a + b} goles`);
    }
    const porJugador = {};
    for (const g of p.goles) if (!g.propia) porJugador[g.jugador] = (porJugador[g.jugador] ?? 0) + 1;
    const [mj, mn] = Object.entries(porJugador).sort((x, y) => y[1] - x[1])[0] ?? [];
    if (mn >= 3) {
      s += 2;
      motivos.push(`hat-trick de ${mj}`);
    } else if (mn === 2) {
      s += 1;
      motivos.push(`doblete de ${mj}`);
    }
  }

  // 4. Actuaciones
  const v = p.estrella?.valor ?? 0;
  if (deporte === 'nba' && v >= 40) {
    s += 2;
    motivos.push(`${v} puntos de ${p.estrella.nombre}`);
  }
  if (deporte === 'nfl' && p.estrella) {
    const td = Number(p.estrella.dato?.match(/(\d+) TD/)?.[1] ?? 0);
    if (v >= 350 || td >= 4) {
      s += 2;
      motivos.push(`${p.estrella.nombre}: ${v} yardas${td ? ` y ${td} TD` : ''}`);
    }
  }
  // NFL: 3 TD o más de un corredor o un receptor (a un QB se le piden 4, arriba).
  if (deporte === 'nfl') {
    const tds = (p.lideres ?? []).filter((l) => l.tipo !== 'pase' && l.td >= 3).sort((a, b) => b.td - a.td)[0];
    if (tds) {
      s += 2;
      motivos.push(`${tds.nombre}: ${tds.td} TD`);
    }
  }
  return { puntos: Math.round(s * 10) / 10, motivos };
}

/** Puesto de cada equipo en su clasificación. En la NFL, el de su conferencia (las tablas son divisiones). */
export function rangos(clasificacion, deporte) {
  const r = {};
  for (const g of clasificacion.grupos) for (const f of g.filas) r[f.equipo] = deporte === 'nfl' ? Number(f.valores?.conf) || null : f.pos;
  return r;
}
