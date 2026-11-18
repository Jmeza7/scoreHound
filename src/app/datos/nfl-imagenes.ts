/**
 * Imágenes de la NFL, todas de ESPN (CLAUDE.md: logos y retratos de ESPN). Se piden ya recortadas con su
 * «combiner» para no bajar 600 px para una cara de 40: el tamaño va a 3× el que se pinta, para pantallas retina.
 */
const COMBINER = 'https://a.espncdn.com/combiner/i?img=';
/** Sleeper y ESPN escriben distinto alguna abreviatura. */
const A_ESPN: Record<string, string> = { WAS: 'WSH' };

/** El retrato de ESPN de un jugador (con su id de ESPN, el `x` de jugadores.json). */
export function fotoJugador(espnId: string | null | undefined): string | null {
  return espnId ? `${COMBINER}/i/headshots/nfl/players/full/${espnId}.png&w=200&h=145` : null;
}

/** El escudo de un equipo de la NFL por su abreviatura de Sleeper (KC, WAS…). */
export function logoNfl(abrev: string | null | undefined, px = 96): string | null {
  if (!abrev) return null;
  const a = (A_ESPN[abrev] ?? abrev).toLowerCase();
  return `${COMBINER}/i/teamlogos/nfl/500/${a}.png&w=${px}&h=${px}`;
}
