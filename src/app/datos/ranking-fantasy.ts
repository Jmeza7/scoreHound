import { Injectable, signal } from '@angular/core';

export type PosicionFantasy = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DEF';
export type Formato = 'ppr' | 'half_ppr' | 'std';

export interface FilaRanking {
  id: string;
  nombre: string;
  equipo: string | null;
  rival: string | null;
  puntos: number;
  linea: string;
}

interface StatSleeper {
  player_id: string;
  team: string | null;
  opponent: string | null;
  player?: { first_name?: string; last_name?: string; position?: string };
  stats: Record<string, number | undefined>;
}

const n = (v: number | undefined) => Math.round(v ?? 0);

/** La línea de cada posición: lo que explica sus puntos. */
export function lineaDe(pos: PosicionFantasy, s: Record<string, number | undefined>): string {
  switch (pos) {
    case 'QB':
      return `${n(s['pass_yd'])} yd de pase, ${n(s['pass_td'])} TD${s['pass_int'] ? `, ${n(s['pass_int'])} INT` : ''}${s['rush_yd'] ? ` · ${n(s['rush_yd'])} yd de carrera` : ''}`;
    case 'RB':
      return `${n(s['rush_yd'])} yd de carrera, ${n(s['rush_td'])} TD${s['rec'] ? ` · ${n(s['rec'])} rec, ${n(s['rec_yd'])} yd` : ''}`;
    case 'WR':
    case 'TE':
      return `${n(s['rec'])} rec, ${n(s['rec_yd'])} yd, ${n(s['rec_td'])} TD`;
    case 'K':
      return `${n(s['fgm'])}/${n(s['fga'])} FG, ${n(s['xpm'])} XP`;
    case 'DEF':
      return `${n(s['sack'])} sacks, ${n(s['int'])} INT, ${n(s['pts_allow'])} pts encajados`;
  }
}

/**
 * Los mejores de cada semana por posición, de la API pública de estadísticas de Sleeper (desde el navegador,
 * sin pasar por Vercel). Cada combinación se pide una vez y se guarda.
 */
@Injectable({ providedIn: 'root' })
export class RankingFantasyService {
  private readonly cache = new Map<string, Promise<FilaRanking[] | null>>();
  readonly cargando = signal(false);

  async top(temporada: string, semana: number, pos: PosicionFantasy, formato: Formato): Promise<FilaRanking[] | null> {
    const clave = `${temporada}|${semana}|${pos}|${formato}`;
    let p = this.cache.get(clave);
    if (!p) {
      p = this.pide(temporada, semana, pos, formato);
      this.cache.set(clave, p);
      p.then((r) => r === null && this.cache.delete(clave));
    }
    this.cargando.set(true);
    try {
      return await p;
    } finally {
      this.cargando.set(false);
    }
  }

  private async pide(temporada: string, semana: number, pos: PosicionFantasy, formato: Formato): Promise<FilaRanking[] | null> {
    try {
      const r = await fetch(`https://api.sleeper.com/stats/nfl/${temporada}/${semana}?season_type=regular&position[]=${pos}&order_by=pts_${formato}`);
      if (!r.ok) return null;
      const datos = (await r.json()) as StatSleeper[] | Record<string, StatSleeper>;
      const lista = Array.isArray(datos) ? datos : Object.values(datos);
      return lista
        .filter((x) => typeof x.stats?.[`pts_${formato}`] === 'number')
        .sort((a, b) => (b.stats[`pts_${formato}`] ?? 0) - (a.stats[`pts_${formato}`] ?? 0))
        .slice(0, 10)
        .map((x) => ({
          id: x.player_id,
          nombre: pos === 'DEF' ? `${x.player?.first_name ?? ''} ${x.player?.last_name ?? ''}`.trim() || x.player_id : `${x.player?.first_name ?? ''} ${x.player?.last_name ?? ''}`.trim(),
          equipo: x.team,
          rival: x.opponent,
          puntos: Math.round((x.stats[`pts_${formato}`] ?? 0) * 100) / 100,
          linea: lineaDe(pos, x.stats),
        }));
    } catch {
      return null;
    }
  }
}
