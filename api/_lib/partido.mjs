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
  if (estado === 'aplazado') return /SUSPEND/.test(String(tipo?.name ?? '')) ? 'Suspendido' : 'Aplazado';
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
  if (nombre === 'STATUS_POSTPONED' || /SUSPEND/.test(nombre)) return 'aplazado';
  if (/CANCEL|ABANDON|FORFEIT/.test(nombre)) return 'cancelado';
  if (tipo?.state === 'in') return 'en_juego';
  // «post» sin completar es un partido que no terminó (suspendido, interrumpido): no es un resultado.
  if (tipo?.state === 'post') return tipo?.completed === false ? 'aplazado' : 'final';
  return 'programado';
}

/** Goles de un partido de fútbol, en orden: minuto, jugador, equipo, en propia y de penalti. */
function golesDesdeEspn(comp) {
  return (comp?.details ?? [])
    .filter((d) => d.scoringPlay)
    .map((d) => ({
      minuto: d.clock?.displayValue ?? '',
      segundos: d.clock?.value ?? 0,
      jugador: d.athletesInvolved?.[0]?.displayName ?? '',
      equipo: d.team?.id ? idEquipo('futbol', d.team.id) : null,
      propia: !!d.ownGoal,
      penalti: !!d.penaltyKick,
    }))
    .sort((a, b) => a.segundos - b.segundos);
}

/**
 * El jugador del partido en NBA (más puntos) o NFL (más yardas de pase). ESPN da los líderes del
 * partido (NFL) o de cada equipo (NBA): se miran los dos y gana el mayor.
 */
function estrellaDesdeEspn(comp, deporte) {
  const stat = deporte === 'nba' ? 'points' : 'passingYards';
  const grupos = [
    ...(comp?.leaders ?? []),
    ...(comp?.competitors ?? []).flatMap((x) => (x.leaders ?? []).map((l) => ({ ...l, equipo: x.team?.id }))),
  ];
  const lider = grupos
    .filter((l) => l.name === stat)
    .flatMap((l) => (l.leaders ?? []).map((x) => ({ ...x, equipo: l.equipo ?? x.team?.id })))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0];
  if (!lider?.athlete) return null;
  return {
    nombre: lider.athlete.displayName,
    foto: lider.athlete.headshot?.href ?? lider.athlete.headshot ?? null,
    dato: lider.displayValue ?? null,
    valor: lider.value ?? 0,
    equipo: lider.equipo ? idEquipo(deporte, lider.equipo) : null,
  };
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

  const p = {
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
  // Lo que pasó en el partido: solo cuando ya se juega o ha terminado.
  if (conMarcador) {
    if (deporte === 'futbol') p.goles = golesDesdeEspn(comp);
    else p.estrella = estrellaDesdeEspn(comp, deporte);
  }
  return p;
}
