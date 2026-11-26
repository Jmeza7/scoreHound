// Cuántos puestos movió a cada equipo su último partido (lo pidió Juan, 24 nov 2026): se compara la tabla nueva con la
// del sync anterior. Si un equipo ha jugado desde entonces (le cambian los partidos jugados), su `mov` es el puesto que
// tenía y el partido que lo movió; si no ha jugado, conserva el `mov` que ya tenía. Sin tabla anterior, sin `mov`.
// Antes se recalculaba en la web restando el último resultado, y fallaba cuando la tabla ya contaba un partido reciente.

const jugados = (f) => {
  const n = (k) => Number(f.valores?.[k]) || 0;
  return f.valores?.pj !== undefined ? n('pj') : n('v') + n('d') + n('e');
};

/** Añade `mov: { antes, partido }` a las filas de `nueva` comparando con `previa` (y con los partidos del calendario). */
export function conMovimientos(nueva, previa, partidos) {
  const antes = new Map((previa?.grupos ?? []).flatMap((g) => g.filas.map((f) => [f.equipo, f])));
  for (const g of nueva.grupos) {
    for (const f of g.filas) {
      const a = antes.get(f.equipo);
      if (!a) continue;
      if (jugados(f) === jugados(a)) {
        if (a.mov) f.mov = a.mov;
        continue;
      }
      const ultimo = partidos
        .filter((p) => p.estado === 'final' && (p.local.equipo === f.equipo || p.visitante.equipo === f.equipo))
        .sort((x, y) => y.inicio.localeCompare(x.inicio))[0];
      if (ultimo) f.mov = { antes: a.pos, partido: ultimo.id };
    }
  }
  return nueva;
}
