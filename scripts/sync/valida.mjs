// Validación mínima de los JSON antes de escribirlos. Si algo no cuadra, el sync falla
// y no se publica nada roto. Ver docs/data-contract.md.

const ESTADOS = new Set(['programado', 'en_juego', 'final', 'aplazado', 'cancelado']);
const ZONAS = new Set(['', 'top', 'mid', 'conf', 'rel']);
const ISO = /^\d{4}-\d{2}-\d{2}T/;

function falla(msg) {
  throw new Error(`Validación: ${msg}`);
}

export function validaCalendario(c) {
  if (!c?.liga || !ISO.test(c.actualizadoEn) || !Array.isArray(c.partidos)) falla(`calendario ${c?.liga}`);
  for (const p of c.partidos) {
    if (!p.id || !ISO.test(p.inicio) || !ESTADOS.has(p.estado)) falla(`partido ${p.id} en ${c.liga}`);
    for (const lado of [p.local, p.visitante]) {
      if (!lado?.equipo) falla(`equipo vacío en ${p.id}`);
      const debeTener = p.estado === 'final' || p.estado === 'en_juego';
      if (debeTener && !Number.isFinite(lado.marcador)) falla(`marcador ausente en ${p.id}`);
      if (!debeTener && lado.marcador !== null) falla(`marcador inesperado en ${p.id}`);
    }
  }
}

export function validaClasificacion(c) {
  if (!c?.liga || !Array.isArray(c.columnas) || !c.columnas.length) falla(`columnas ${c?.liga}`);
  if (!Array.isArray(c.grupos) || !c.grupos.length) falla(`grupos ${c.liga}`);
  for (const g of c.grupos) {
    if (!g.filas?.length) falla(`grupo vacío en ${c.liga}`);
    for (const f of g.filas) {
      if (!Number.isInteger(f.pos) || !f.equipo || !ZONAS.has(f.zona)) falla(`fila ${f.equipo} en ${c.liga}`);
    }
  }
}

export function validaEquipos(l) {
  if (!Array.isArray(l?.equipos) || l.equipos.length < 100) falla(`equipos: ${l?.equipos?.length ?? 0}`);
  for (const e of l.equipos) if (!e.id || !e.nombre || !e.ligas?.length) falla(`equipo ${e.id}`);
}

export function validaEstado(e) {
  if (!ISO.test(e?.generadoEn) || !e.ligas) falla('estado');
}
