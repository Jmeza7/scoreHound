// Qué se sincroniza de cada competición y cómo se pinta su clasificación.
// Las zonas siguen las reglas de cada competición (ver docs/data-contract.md).

export const LIGAS = [
  {
    slug: 'laliga', nombre: 'LaLiga', deporte: 'futbol', espn: 'soccer/esp.1',
    zonas: [[1, 4, 'top'], [5, 6, 'mid'], [7, 7, 'conf'], [18, 20, 'rel']],
    leyenda: { top: 'Champions League', mid: 'Europa League', conf: 'Conference League', rel: 'Descenso' },
  },
  {
    slug: 'premier', nombre: 'Premier League', deporte: 'futbol', espn: 'soccer/eng.1',
    zonas: [[1, 4, 'top'], [5, 5, 'mid'], [18, 20, 'rel']],
    leyenda: { top: 'Champions League', mid: 'Europa League', rel: 'Descenso' },
  },
  {
    slug: 'championship', nombre: 'Championship', deporte: 'futbol', espn: 'soccer/eng.2',
    zonas: [[1, 2, 'top'], [3, 6, 'mid'], [22, 24, 'rel']],
    leyenda: { top: 'Ascenso directo', mid: 'Playoff de ascenso', rel: 'Descenso' },
  },
  {
    slug: 'champions', nombre: 'Champions League', deporte: 'futbol', espn: 'soccer/uefa.champions',
    zonas: [[1, 8, 'top'], [9, 24, 'mid'], [25, 36, 'rel']],
    leyenda: { top: 'Octavos directos', mid: 'Playoff', rel: 'Eliminados' },
  },
  {
    slug: 'nfl', nombre: 'NFL', deporte: 'nfl', espn: 'football/nfl', standingsQuery: 'level=3',
    leyenda: { top: 'Líder de división', mid: 'Wild card (top 7 de conferencia)' },
  },
  {
    slug: 'nba', nombre: 'NBA', deporte: 'nba', espn: 'basketball/nba',
    zonas: [[1, 6, 'top'], [7, 10, 'mid']],
    leyenda: { top: 'Playoffs', mid: 'Play-in' },
  },
];

/** Columnas de la clasificación por deporte: clave estable, etiqueta corta, título y estadística de ESPN. */
export const COLUMNAS = {
  futbol: [
    { clave: 'pj', etiqueta: 'PJ', titulo: 'Partidos jugados', espn: 'gamesPlayed' },
    { clave: 'v', etiqueta: 'V', titulo: 'Victorias', espn: 'wins' },
    { clave: 'e', etiqueta: 'E', titulo: 'Empates', espn: 'ties' },
    { clave: 'd', etiqueta: 'D', titulo: 'Derrotas', espn: 'losses' },
    { clave: 'dg', etiqueta: 'DG', titulo: 'Diferencia de goles', espn: 'pointDifferential' },
    { clave: 'pts', etiqueta: 'Pts', titulo: 'Puntos', espn: 'points' },
  ],
  nfl: [
    { clave: 'v', etiqueta: 'V', titulo: 'Victorias', espn: 'wins' },
    { clave: 'd', etiqueta: 'D', titulo: 'Derrotas', espn: 'losses' },
    { clave: 'e', etiqueta: 'E', titulo: 'Empates', espn: 'ties' },
    { clave: 'pct', etiqueta: '%', titulo: 'Porcentaje de victorias', espn: 'winPercent' },
    { clave: 'conf', etiqueta: 'Conf', titulo: 'Puesto en su conferencia', espn: 'playoffSeed' },
  ],
  nba: [
    { clave: 'v', etiqueta: 'V', titulo: 'Victorias', espn: 'wins' },
    { clave: 'd', etiqueta: 'D', titulo: 'Derrotas', espn: 'losses' },
    { clave: 'pct', etiqueta: '%', titulo: 'Porcentaje de victorias', espn: 'winPercent' },
    { clave: 'dif', etiqueta: 'Dif', titulo: 'Partidos por detrás del primero', espn: 'gamesBehind' },
  ],
};

export const NOMBRE_GRUPO = {
  'Eastern Conference': 'Conferencia Este',
  'Western Conference': 'Conferencia Oeste',
  'League Phase': 'Fase liga',
};

/** Ventana del calendario: días hacia atrás y hacia delante desde hoy (UTC). */
export const VENTANA = { atras: 14, adelante: 21 };

export const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports';
export const ESPN_STANDINGS = 'https://site.api.espn.com/apis/v2/sports';
