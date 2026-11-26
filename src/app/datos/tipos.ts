// Forma de public/data y de /api/directo. No la cambies sin actualizar docs/data-contract.md.

export const LIGAS = ['laliga', 'premier', 'championship', 'champions', 'nba', 'nfl', 'lolint', 'lcs', 'lec', 'lck', 'lpl'] as const;
export type LigaSlug = (typeof LIGAS)[number];
export type Deporte = 'futbol' | 'nba' | 'nfl' | 'lol';
export type EstadoPartido = 'programado' | 'en_juego' | 'final' | 'aplazado' | 'cancelado';

export interface Gol {
  minuto: string;
  segundos: number;
  jugador: string;
  equipo: string | null;
  propia: boolean;
  penalti: boolean;
}

export type TipoDestacado = 'puntos' | 'asistencias' | 'rebotes' | 'pase' | 'carrera' | 'recepcion' | 'sacks' | 'intercepciones';

export interface Estrella {
  nombre: string;
  foto: string | null;
  dato: string | null;
  valor: number;
  equipo: string | null;
}

export interface Lado {
  equipo: string;
  marcador: number | null;
}

export interface Partido {
  id: string;
  liga: LigaSlug;
  inicio: string;
  estado: EstadoPartido;
  detalle: string | null;
  local: Lado;
  visitante: Lado;
  jornada: number | null;
  sede: string | null;
  goles?: Gol[];
  estrella?: Estrella | null;
  /** NBA y NFL: el jugador que se salió (para el titular); null si nadie pasó de los límites (api/_lib/partido.mjs). */
  destacado?: (Estrella & { tipo: TipoDestacado }) | null;
  importancia?: { puntos: number; motivos: string[] };
  /** El vídeo resumen de ESPN de un partido terminado; null si ESPN no tiene (scripts/sync/videos.mjs). */
  video?: VideoResumen | null;
}

export interface VideoResumen {
  titulo: string;
  /** El .mp4 de ESPN; null si el vídeo es de YouTube (NFL). */
  mp4: string | null;
  /** Id de YouTube (NFL, Premier, Championship, Champions). */
  youtube?: string;
  /** Si el canal deja verlo dentro de la página (EFL y clubes sí; NFL y DAZN no: se abren en YouTube). */
  incrustable?: boolean;
  /** De qué canal es el vídeo (Mundo NFL, DAZN Fútbol, EFL, el club…). */
  fuente?: string;
  poster: string | null;
  web: string | null;
  duracion: number | null;
}

export interface Equipo {
  id: string;
  deporte: Deporte;
  nombre: string;
  corto: string;
  abrev: string;
  escudo: string | null;
  color: string | null;
  color2: string | null;
  ligas: LigaSlug[];
  /** Solo LoL: la convocatoria de su último torneo (Leaguepedia), un jugador por puesto. */
  plantilla?: JugadorLol[];
  /** Solo LoL: el torneo del que sale esa plantilla («Mundial 2026 · Main Event»). */
  plantillaDe?: string | null;
  /** Solo LoL: la temporada que viene, antes de empezar: fichajes y salidas oficiales y rumores abiertos. */
  cambios?: { llegan: CambioLol[]; seVan: CambioLol[] };
}

export type RolLol = 'top' | 'jungla' | 'mid' | 'adc' | 'support';
export interface JugadorLol {
  nick: string;
  nombre: string | null;
  pais: string | null;
  rol: RolLol;
  suplente: boolean;
}
/** Un fichaje o una salida: oficial (Leaguepedia) o rumor (recogido por Leaguepedia, con su fuente). */
export interface CambioLol {
  nick: string;
  rol: RolLol;
  estado: 'oficial' | 'rumor';
  /** De dónde viene (si llega) o adónde va (si se va), si se sabe. */
  otro: string | null;
  fuente: string | null;
  fecha: string;
}
export const ROLES_LOL: Record<RolLol, string> = { top: 'Top', jungla: 'Jungla', mid: 'Mid', adc: 'ADC', support: 'Support' };

export interface Columna {
  clave: string;
  etiqueta: string;
  titulo: string;
}

export interface FilaClasificacion {
  pos: number;
  equipo: string;
  valores: Record<string, string | number>;
  zona: '' | 'top' | 'mid' | 'conf' | 'rel';
  /** El puesto que tenía antes de su último partido y ese partido (scripts/sync/movimientos.mjs). */
  mov?: { antes: number; partido: string };
}

export interface Clasificacion {
  liga: LigaSlug;
  temporada: string | null;
  actualizadoEn: string;
  columnas: Columna[];
  grupos: { nombre: string; filas: FilaClasificacion[] }[];
  leyenda: { zona: string; etiqueta: string }[];
  /** Solo LoL: «suizo» (Mundial: fase suiza y cuadro) o «liga» (temporada regular y playoffs). */
  formato?: 'suizo' | 'liga' | null;
  /** Solo LoL: el nombre de la tabla («Fase suiza», «Temporada regular»). */
  fase?: string;
  /** Solo LoL (Mundial): la fase suiza ronda a ronda, con las series agrupadas por el balance con el que llegan. */
  suizo?: { nombre: string; grupos: { balance: string; series: SerieLol[] }[] }[] | null;
  /** Solo LoL: el cuadro de playoffs; con la final jugada, el campeón y las posiciones finales. */
  playoffs?: PlayoffsLol | null;
}

/** Una serie de LoL en un cuadro: a y b con las partidas que ganan; ganador null si no se ha jugado. */
export interface SerieLol {
  inicio: string | null;
  bo: number | null;
  a: { equipo: string; marcador: number | null };
  b: { equipo: string; marcador: number | null };
  ganador: 'a' | 'b' | null;
}
export interface PlayoffsLol {
  nombre: string;
  campeon: string | null;
  rondas: { nombre: string; cuadro: 'superior' | 'inferior' | 'final'; series: SerieLol[] }[];
  posiciones: { pos: number; equipo: string; etiqueta: string }[] | null;
}

export interface Calendario {
  liga: LigaSlug;
  actualizadoEn: string;
  desde: string;
  hasta: string;
  partidos: Partido[];
}

export interface Lider {
  nombre: string;
  equipo: string | null;
  foto: string | null;
  valor: number;
  partidos: number | null;
}

export interface Lideres {
  liga: LigaSlug;
  actualizadoEn: string;
  categorias: { clave: string; titulo: string; unidad: string; jugadores: Lider[] }[];
}

export interface Noticia {
  titulo: string;
  entradilla: string;
  enlace: string;
  fuente: 'ESPN' | 'AS';
  fecha: string;
}

/** public/data/ligas/<nba|nfl>/bajas.json: bajas y lesionados de ESPN (scripts/sync/bajas.mjs), las últimas primero. */
export interface Baja {
  nombre: string;
  foto: string | null;
  posicion: string | null;
  equipo: string | null;
  estado: 'Baja' | 'Lesionado' | 'Duda' | 'Duda leve' | 'Día a día' | 'Sancionado';
  lesion: string | null;
  vuelta: string | null;
  fecha: string | null;
}

/** public/data/ligas/<liga>/forma.json: los últimos 5 resultados de liga de cada equipo, del más antiguo al último. */
export interface Forma {
  liga: LigaSlug;
  actualizadoEn: string;
  equipos: Record<string, ('V' | 'E' | 'D')[]>;
}

export interface Bajas {
  liga: LigaSlug;
  actualizadoEn: string;
  bajas: Baja[];
}

export interface Noticias {
  liga: LigaSlug;
  actualizadoEn: string;
  noticias: Noticia[];
}

/** public/data/equipos/<deporte>-<id>.json: la ficha de un equipo (scripts/sync/fichas.mjs). */
export interface JugadorPlantilla {
  id: string;
  nombre: string;
  dorsal: string | null;
  posicion: string | null;
  grupo: string;
  edad: number | null;
  foto: string | null;
}

export interface LiderEquipo {
  nombre: string;
  foto: string | null;
  valor: number;
  partidos: number | null;
  extra: string | null;
}

export interface PartidoCopa {
  fecha: string;
  ronda: string | null;
  rival: string;
  rivalEscudo: string | null;
  enCasa: boolean;
  terminado: boolean;
  marcador: [number | null, number | null] | null;
  penaltis: true | 'gana' | 'pierde' | null;
}

export interface FichaEquipo {
  id: string;
  actualizadoEn: string;
  temporada: string | null;
  entrenador: string | null;
  resumen: { unidad: string; aFavor: number | null; enContra: number | null; partidos: number | null } | null;
  lideres: { clave: string; titulo: string; unidad: string; jugadores: LiderEquipo[] }[];
  copas: { competicion: string; estado: 'sin_debutar' | 'sigue' | 'eliminado' | 'campeon'; partidos: PartidoCopa[] }[];
  /** Todos sus partidos de liga de la temporada, jugados y por jugar (scripts/sync/fichas.mjs). */
  partidos?: Partido[];
  plantilla: JugadorPlantilla[];
}

export interface EstadoDatos {
  generadoEn: string;
  fuente: string;
  ligas: Partial<Record<LigaSlug, { ok: boolean; actualizadoEn: string | null; partidos?: number; error?: string }>>;
}

export interface RespuestaDirecto {
  actualizadoEn: string;
  ligas: Partial<Record<LigaSlug, Partido[] | null>>;
}

/** Datos fijos de cada competición para la interfaz. */
export const INFO_LIGA: Record<LigaSlug, { nombre: string; corto: string; deporte: Deporte; logo: string }> = {
  laliga: { nombre: 'LaLiga', corto: 'LaLiga', deporte: 'futbol', logo: 'img/ligas/laliga.png' },
  premier: { nombre: 'Premier League', corto: 'Premier', deporte: 'futbol', logo: 'img/ligas/premier.png' },
  championship: { nombre: 'Championship', corto: 'Championship', deporte: 'futbol', logo: 'img/ligas/championship.png' },
  champions: { nombre: 'Champions League', corto: 'Champions', deporte: 'futbol', logo: 'img/ligas/champions.png' },
  nba: { nombre: 'NBA', corto: 'NBA', deporte: 'nba', logo: 'img/ligas/nba.png' },
  nfl: { nombre: 'NFL', corto: 'NFL', deporte: 'nfl', logo: 'img/ligas/nfl.png' },
  // LoL Esports (Leaguepedia, scripts/sync/lol.mjs): el Mundial y el MSI juntos, y las cuatro grandes ligas.
  lolint: { nombre: 'Mundial y MSI', corto: 'Internacional', deporte: 'lol', logo: 'img/lol/internacional.svg' },
  lcs: { nombre: 'LCS', corto: 'LCS', deporte: 'lol', logo: 'img/ligas/lcs.png' },
  lec: { nombre: 'LEC', corto: 'LEC', deporte: 'lol', logo: 'img/ligas/lec.png' },
  // LCK y LPL: sus logos de Leaguepedia, enlazados (Commons no los tiene).
  lck: { nombre: 'LCK', corto: 'LCK', deporte: 'lol', logo: 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/f/f8/LCK_2021_logo.png/revision/latest/scale-to-width-down/600?cb=20210310135638' },
  lpl: { nombre: 'LPL', corto: 'LPL', deporte: 'lol', logo: 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/3/34/LPLOL_2025_logo.png/revision/latest/scale-to-width-down/600?cb=20250414123138' },
};

export const DEPORTES: Record<Deporte, { nombre: string; ligas: LigaSlug[]; unidad: string; metrica: string }> = {
  futbol: { nombre: 'Fútbol', ligas: ['laliga', 'premier', 'championship', 'champions'], unidad: 'goles', metrica: 'Goles' },
  nba: { nombre: 'NBA', ligas: ['nba'], unidad: 'puntos', metrica: 'Puntos' },
  nfl: { nombre: 'NFL', ligas: ['nfl'], unidad: 'yardas', metrica: 'Yardas de pase' },
  lol: { nombre: 'LoL', ligas: ['lolint', 'lcs', 'lec', 'lck', 'lpl'], unidad: 'partidas', metrica: 'Partidas' },
};

/** GET /api/partido: el detalle de un partido (api/_lib/detalle.mjs). */
export interface EventoPartido {
  minuto: string | null;
  tipo: 'gol' | 'gol_propia' | 'penalti' | 'penalti_fallado' | 'amarilla' | 'roja' | 'cambio' | 'var' | 'descanso' | 'td' | 'fg' | 'safety' | 'dos' | 'otro';
  etiqueta: string;
  equipo: string | null;
  jugador: string | null;
  /** En un gol, quien asiste; en un cambio, quien sale. */
  otro: string | null;
  /** NFL: la jugada tal como la cuenta ESPN (en inglés). */
  texto?: string | null;
  marcador: string | null;
}
export interface GrupoJugadores {
  titulo: string;
  columnas: { clave: string; etiqueta: string; titulo: string }[];
  filas: { nombre: string; dorsal: string | null; posicion: string | null; titular: boolean; entra: boolean; sale: boolean; foto: string | null; valores: Record<string, string | number | null> }[];
}
export interface DetallePartido {
  id: string;
  liga: LigaSlug;
  deporte: Deporte;
  estado: EstadoPartido;
  detalle: string | null;
  actualizadoEn: string;
  local: { equipo: string; marcador: number | null; parciales: (number | null)[] };
  visitante: { equipo: string; marcador: number | null; parciales: (number | null)[] };
  asistencia: number | null;
  arbitro: string | null;
  eventos: EventoPartido[];
  equipo: { clave: string; etiqueta: string; local: string | null; visitante: string | null }[];
  jugadores: { local: GrupoJugadores[]; visitante: GrupoJugadores[]; formacion: { local: string | null; visitante: string | null } };
}

/** Los campeones de la última temporada terminada, con su corona (a mano: cambiar al acabar cada temporada).
 *  Solo si el campeón sigue en la liga: el Coventry ganó la Championship 2025-26 pero ya juega en la Premier. */
export const CAMPEONES: Partial<Record<LigaSlug, { equipo: string; titulo: string }>> = {
  laliga: { equipo: 'futbol:83', titulo: 'Campeón de LaLiga 2025-26' },
  premier: { equipo: 'futbol:359', titulo: 'Campeón de la Premier League 2025-26' },
  champions: { equipo: 'futbol:160', titulo: 'Campeón de la Champions League 2025-26' },
  nba: { equipo: 'nba:18', titulo: 'Campeón de la NBA 2025-26' },
  nfl: { equipo: 'nfl:26', titulo: 'Campeón de la Super Bowl LX' },
  lolint: { equipo: 'lol:bilibili-gaming', titulo: 'Campeón del Mundial 2026' },
  lck: { equipo: 'lol:gen-g', titulo: 'Campeón de la LCK 2026' },
  lpl: { equipo: 'lol:anyone-s-legend', titulo: 'Campeón de la LPL 2026' },
  lec: { equipo: 'lol:g2-esports', titulo: 'Campeón de la LEC 2026' },
  lcs: { equipo: 'lol:team-liquid', titulo: 'Campeón de la LCS 2026' },
};

/** Los títulos del equipo (en esa liga o en todas); vacío si no es campeón de nada. */
export function campeonDe(equipo: string, liga?: LigaSlug): string[] {
  return (Object.entries(CAMPEONES) as [LigaSlug, { equipo: string; titulo: string }][])
    .filter(([l, c]) => c.equipo === equipo && (!liga || l === liga))
    .map(([, c]) => c.titulo);
}
