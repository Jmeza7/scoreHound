// Normalización de un evento de ESPN al formato «Partido» de scoreHound.
// La usan el sync diario (scripts/sync) y la función del directo (api/directo.mjs),
// para que los dos hablen exactamente el mismo idioma. Ver docs/data-contract.md.
// Los archivos de api/ que empiezan por _ no se publican como funciones.

/** Id de equipo neutro respecto a la fuente: "futbol:83", "nba:2", "nfl:33". */
export const idEquipo = (deporte, espnId) => `${deporte}:${espnId}`;

const ORDINAL = { '1st': '1.er', '2nd': '2.º', '3rd': '3.er', '4th': '4.º' };

function periodo(p, deporte) {
  if (/OT/i.test(p)) return 'prórroga';
  const n = ORDINAL[p];
  if (!n) return p;
  return deporte === 'nba' || deporte === 'nfl' ? `${n} cuarto` : `${n} tiempo`;
}

/** Texto corto del estado en español: «67'», «Descanso», «9:36, 1.er cuarto», «Final, prórroga». */
export function detalle(tipo, deporte, estado) {
  const t = String(tipo?.shortDetail ?? tipo?.detail ?? '').trim();
  if (estado === 'aplazado') return 'Aplazado';
  if (estado === 'cancelado') return 'Cancelado';
  if (estado === 'programado') return null;
  if (estado === 'final') {
    if (/pen/i.test(t)) return 'Final, penaltis';
    if (/OT|AET|ET/i.test(t)) return 'Final, prórroga';
    return 'Final';
  }
  if (/^(HT|Halftime)$/i.test(t)) return 'Descanso';
  if (deporte === 'futbol') return t.replace(/\s+/g, ' ');
  const fin = t.match(/^End of (?:the )?(\w+)/i);
  if (fin) return `Fin del ${periodo(fin[1], deporte)}`;
  const m = t.match(/^([\d:.]+)\s*-\s*(\w+)/);
  if (m) return `${m[1]}, ${periodo(m[2], deporte)}`;
  return t || null;
}

export function estadoDesdeEspn(tipo) {
  const nombre = String(tipo?.name ?? '');
  if (nombre === 'STATUS_POSTPONED') return 'aplazado';
  if (/CANCEL|ABANDON|FORFEIT/.test(nombre)) return 'cancelado';
  if (tipo?.state === 'in') return 'en_juego';
  if (tipo?.state === 'post') return 'final';
  return 'programado';
}

/** Evento de ESPN -> Partido. Devuelve null si el evento no trae los dos equipos. */
export function partidoDesdeEspn(ev, liga, deporte) {
  const comp = ev?.competitions?.[0];
  const local = comp?.competitors?.find((c) => c.homeAway === 'home');
  const visitante = comp?.competitors?.find((c) => c.homeAway === 'away');
  if (!local?.team?.id || !visitante?.team?.id) return null;
  // ESPN usa ids negativos para equipos «por decidir» (eliminatorias sin rival): no hay nada que mostrar.
  if (Number(local.team.id) < 0 || Number(visitante.team.id) < 0) return null;

  const tipo = ev.status?.type ?? comp?.status?.type;
  const estado = estadoDesdeEspn(tipo);
  const conMarcador = estado === 'en_juego' || estado === 'final';
  const marcador = (c) => (conMarcador && c.score !== undefined && c.score !== '' ? Number(c.score) : null);

  return {
    id: `${deporte}:${ev.id}`,
    liga,
    inicio: ev.date,
    estado,
    detalle: detalle(tipo, deporte, estado),
    local: { equipo: idEquipo(deporte, local.team.id), marcador: marcador(local) },
    visitante: { equipo: idEquipo(deporte, visitante.team.id), marcador: marcador(visitante) },
    jornada: ev.week?.number ?? null,
    sede: comp?.venue?.fullName ?? null,
  };
}
