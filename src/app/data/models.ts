// Forma de data/*.json. No la cambies sin actualizar docs/data-contract.md.

export type Zona = '' | 'top' | 'mid' | 'conf' | 'rel';

export interface Partido {
  home: string;
  away: string;
  hs: number;
  as: number;
  tag?: string;
}

export interface Destacado extends Partido {
  note?: string;
  video: string;
  videoKind: 'oficial' | 'busqueda';
  label: string;
}

export interface Fila {
  pos: number;
  team: string;
  cells: (string | number)[];
  zone: Zona;
}

export interface Liga {
  slug: LigaSlug;
  order: number;
  name: string;
  kicker: string;
  updated: string;
  period: string;
  featured: Destacado[];
  resultsNote: string;
  results: { day: string; games: Partido[] }[];
  standingsNote: string;
  standings: {
    columns: string[];
    groups: { name: string; rows: Fila[] }[];
    legend: { zone: Zona; label: string }[];
  };
}

export interface Meta {
  updated: string;
  updatedLabel: string;
  dateLabel: string;
  headline: string;
}

export const SLUGS = ['laliga', 'premier', 'championship', 'champions', 'nfl', 'nba'] as const;
export type LigaSlug = (typeof SLUGS)[number];
