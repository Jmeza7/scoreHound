// La edición del día: los JSON que escribe la tarea de las 7:42 se empaquetan en el build,
// así que la app no hace peticiones y Vercel publica una edición nueva con cada commit.
import meta from '../../../data/meta.json';
import laliga from '../../../data/laliga.json';
import premier from '../../../data/premier.json';
import championship from '../../../data/championship.json';
import champions from '../../../data/champions.json';
import nfl from '../../../data/nfl.json';
import nba from '../../../data/nba.json';
import { Liga, LigaSlug, Meta, Partido } from './models';

type SinSlug = Omit<Liga, 'slug'>;
const crudo: Record<LigaSlug, SinSlug> = {
  laliga: laliga as unknown as SinSlug,
  premier: premier as unknown as SinSlug,
  championship: championship as unknown as SinSlug,
  champions: champions as unknown as SinSlug,
  nfl: nfl as unknown as SinSlug,
  nba: nba as unknown as SinSlug,
};

export const META: Meta = meta;

/** Competiciones en su orden fijo (el de las pestañas). */
export const LIGAS: readonly Liga[] = (Object.keys(crudo) as LigaSlug[])
  .map((slug) => ({ slug, ...crudo[slug] }))
  .sort((a, b) => a.order - b.order);

/** Para la portada: lo actualizado más recientemente primero; a igual fecha, el orden de las pestañas. */
export const LIGAS_RECIENTES: readonly Liga[] = [...LIGAS].sort(
  (a, b) => b.updated.localeCompare(a.updated) || a.order - b.order,
);

export function ligaPorSlug(slug: string): Liga | undefined {
  return LIGAS.find((l) => l.slug === slug);
}

export type Resultado = 'local' | 'visitante' | 'empate';
export function resultado(p: Partido): Resultado {
  return p.hs > p.as ? 'local' : p.hs < p.as ? 'visitante' : 'empate';
}

/** Nombre de la pestaña, y su versión corta para que las siete quepan en un móvil. */
export const NOMBRE_PESTANA: Record<LigaSlug, { largo: string; corto: string }> = {
  laliga: { largo: 'LaLiga', corto: 'LaLiga' },
  premier: { largo: 'Premier', corto: 'Premier' },
  championship: { largo: 'Championship', corto: 'EFL' },
  champions: { largo: 'Champions', corto: 'Champions' },
  nfl: { largo: 'NFL', corto: 'NFL' },
  nba: { largo: 'NBA', corto: 'NBA' },
};
