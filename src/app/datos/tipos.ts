// Forma de public/data y de /api/directo. No la cambies sin actualizar docs/data-contract.md.

export const LIGAS = ['laliga', 'premier', 'championship', 'champions', 'nba', 'nfl'] as const;
export type LigaSlug = (typeof LIGAS)[number];
export type Deporte = 'futbol' | 'nba' | 'nfl';
export type EstadoPartido = 'programado' | 'en_juego' | 'final' | 'aplazado' | 'cancelado';

export interface Gol {
  minuto: string;
  segundos: number;
  jugador: string;
  equipo: string | null;
  propia: boolean;
  penalti: boolean;
}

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
  importancia?: { puntos: number; motivos: string[] };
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
}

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
}

export interface Clasificacion {
  liga: LigaSlug;
  temporada: string | null;
  actualizadoEn: string;
  columnas: Columna[];
  grupos: { nombre: string; filas: FilaClasificacion[] }[];
  leyenda: { zona: string; etiqueta: string }[];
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

export interface Noticias {
  liga: LigaSlug;
  actualizadoEn: string;
  noticias: Noticia[];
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
};

export const DEPORTES: Record<Deporte, { nombre: string; ligas: LigaSlug[]; unidad: string; metrica: string }> = {
  futbol: { nombre: 'Fútbol', ligas: ['laliga', 'premier', 'championship', 'champions'], unidad: 'goles', metrica: 'Goles' },
  nba: { nombre: 'NBA', ligas: ['nba'], unidad: 'puntos', metrica: 'Puntos' },
  nfl: { nombre: 'NFL', ligas: ['nfl'], unidad: 'yardas', metrica: 'Yardas de pase' },
};
