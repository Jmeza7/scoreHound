// Racha y forma: los últimos 5 resultados de liga de cada equipo, del calendario de cada equipo en ESPN
// (teams/<id>/schedule), porque la ventana del sync (14 días) no llega a 5 partidos en el fútbol.
// Ver docs/data-contract.md, «forma.json». Un extra: si falla, se queda el archivo anterior.

const ULTIMOS = 5;

function resultados(j, espnId) {
  return (j?.events ?? [])
    .filter((e) => e.competitions?.[0]?.status?.type?.completed)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, ULTIMOS)
    .map((e) => {
      const cs = e.competitions[0].competitors ?? [];
      const yo = cs.find((c) => String(c.id) === String(espnId));
      const el = cs.find((c) => c !== yo);
      const a = Number(yo?.score?.value ?? yo?.score);
      const b = Number(el?.score?.value ?? el?.score);
      if (yo?.winner) return 'V';
      if (el?.winner) return 'D';
      return Number.isFinite(a) && Number.isFinite(b) ? (a > b ? 'V' : a < b ? 'D' : 'E') : null;
    })
    .filter(Boolean)
    .reverse();
}

/** { liga, actualizadoEn, equipos: { 'futbol:83': ['V','V','E','V','D'] } }, del más antiguo al último. */
export async function formaDeLiga(liga, equipos, json, enParalelo, espnSite, ahora) {
  const out = {};
  await enParalelo(
    equipos.map((e) => async () => {
      const espnId = e.id.split(':')[1];
      try {
        const r = resultados(await json(`${espnSite}/${liga.espn}/teams/${espnId}/schedule`), espnId);
        if (r.length) out[e.id] = r;
      } catch {
        /* sin calendario: el equipo se queda sin forma */
      }
    }),
    6,
  );
  return { liga: liga.slug, actualizadoEn: ahora, equipos: out };
}
