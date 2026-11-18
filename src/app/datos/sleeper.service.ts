import { Injectable, computed, signal } from '@angular/core';

const API = 'https://api.sleeper.app/v1';
const CLAVE = 'sh-sleeper';

export interface UsuarioSleeper {
  user_id: string;
  username: string;
  display_name: string;
  avatar: string | null;
}
export interface LigaSleeper {
  league_id: string;
  name: string;
  avatar: string | null;
  total_rosters: number;
  status: string;
  season: string;
}
export interface RosterSleeper {
  roster_id: number;
  owner_id: string | null;
  players: string[] | null;
  starters: string[] | null;
  reserve: string[] | null;
  settings: { wins?: number; losses?: number; ties?: number; fpts?: number; fpts_decimal?: number };
}
export interface MiembroSleeper {
  user_id: string;
  display_name: string;
  avatar: string | null;
  metadata?: { team_name?: string };
}
export interface MatchupSleeper {
  roster_id: number;
  matchup_id: number | null;
  points: number;
  starters: string[];
  starters_points: number[];
  players_points: Record<string, number>;
}
export interface EstadoNfl {
  season: string;
  display_week: number;
  week: number;
  season_type: string;
}

/** Un equipo de fantasy con todo lo que hace falta para pintarlo. */
export interface EquipoFantasy {
  rosterId: number;
  nombre: string;
  dueno: string;
  avatar: string | null;
  balance: string;
  puntos: number | null;
  titulares: { id: string; puntos: number | null }[];
  banquillo: string[];
}

async function pide<T>(ruta: string): Promise<T> {
  const r = await fetch(`${API}${ruta}`, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`Sleeper ${r.status}`);
  return (await r.json()) as T;
}

/**
 * Sleeper, desde el navegador: su API es pública, de solo lectura y sin login. El nombre de usuario se
 * guarda en localStorage; nada pasa por Vercel. Se pide al entrar en Fantasy y al cambiar de liga.
 */
@Injectable({ providedIn: 'root' })
export class SleeperService {
  readonly usuario = signal<UsuarioSleeper | null>(null);
  readonly estado = signal<'nada' | 'cargando' | 'listo' | 'error'>('nada');
  readonly error = signal<string | null>(null);
  readonly nfl = signal<EstadoNfl | null>(null);
  readonly ligas = signal<LigaSleeper[]>([]);
  readonly ligaId = signal<string | null>(null);
  readonly cargandoLiga = signal(false);
  private readonly rosters = signal<RosterSleeper[]>([]);
  private readonly miembros = signal<MiembroSleeper[]>([]);
  private readonly matchups = signal<MatchupSleeper[]>([]);

  readonly liga = computed(() => this.ligas().find((l) => l.league_id === this.ligaId()) ?? null);

  /** Mi equipo y el rival de la semana, ya con nombres de dueño y puntos. */
  readonly enfrentamiento = computed(() => {
    const u = this.usuario();
    const mio = this.rosters().find((r) => r.owner_id === u?.user_id);
    if (!mio) return null;
    const mm = this.matchups().find((m) => m.roster_id === mio.roster_id);
    const rival = mm?.matchup_id != null ? this.matchups().find((m) => m.matchup_id === mm.matchup_id && m.roster_id !== mio.roster_id) : undefined;
    const rRival = rival ? this.rosters().find((r) => r.roster_id === rival.roster_id) : undefined;
    return { yo: this.equipo(mio, mm), rival: rRival ? this.equipo(rRival, rival) : null };
  });

  /** La clasificación de la liga: victorias y puntos a favor. */
  readonly tabla = computed(() =>
    this.rosters()
      .map((r) => this.equipo(r, undefined))
      .map((e, i) => ({ ...e, fpts: this.puntosTemporada(this.rosters()[i]) }))
      .sort((a, b) => Number(b.balance.split('-')[0]) - Number(a.balance.split('-')[0]) || b.fpts - a.fpts),
  );

  constructor() {
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE);
    } catch {
      /* sin almacenamiento */
    }
    if (guardado) void this.conectar(guardado);
  }

  async conectar(nombre: string): Promise<void> {
    const limpio = nombre.trim();
    if (!limpio) return;
    this.estado.set('cargando');
    this.error.set(null);
    try {
      const [u, nfl] = await Promise.all([pide<UsuarioSleeper | null>(`/user/${encodeURIComponent(limpio)}`), pide<EstadoNfl>('/state/nfl')]);
      if (!u?.user_id) {
        this.estado.set('error');
        this.error.set(`No hay ningún usuario de Sleeper que se llame «${limpio}».`);
        return;
      }
      this.usuario.set(u);
      this.nfl.set(nfl);
      try {
        localStorage.setItem(CLAVE, u.username ?? limpio);
      } catch {
        /* sin almacenamiento */
      }
      const ligas = await pide<LigaSleeper[]>(`/user/${u.user_id}/leagues/nfl/${nfl.season}`);
      this.ligas.set(ligas ?? []);
      this.estado.set('listo');
      if (ligas?.length) await this.elegirLiga(ligas[0].league_id);
    } catch {
      this.estado.set('error');
      this.error.set('No se ha podido hablar con Sleeper. Prueba otra vez en un rato.');
    }
  }

  desconectar(): void {
    this.usuario.set(null);
    this.ligas.set([]);
    this.ligaId.set(null);
    this.rosters.set([]);
    this.miembros.set([]);
    this.matchups.set([]);
    this.estado.set('nada');
    try {
      localStorage.removeItem(CLAVE);
    } catch {
      /* sin almacenamiento */
    }
  }

  async elegirLiga(id: string): Promise<void> {
    this.ligaId.set(id);
    this.cargandoLiga.set(true);
    const semana = this.nfl()?.display_week ?? this.nfl()?.week ?? 1;
    try {
      const [rosters, miembros, matchups] = await Promise.all([
        pide<RosterSleeper[]>(`/league/${id}/rosters`),
        pide<MiembroSleeper[]>(`/league/${id}/users`),
        pide<MatchupSleeper[]>(`/league/${id}/matchups/${semana}`).catch(() => []),
      ]);
      if (this.ligaId() !== id) return;
      this.rosters.set(rosters ?? []);
      this.miembros.set(miembros ?? []);
      this.matchups.set(matchups ?? []);
    } catch {
      this.error.set('No se ha podido cargar esta liga.');
    } finally {
      this.cargandoLiga.set(false);
    }
  }

  private equipo(r: RosterSleeper, m: MatchupSleeper | undefined): EquipoFantasy {
    const dueno = this.miembros().find((x) => x.user_id === r.owner_id);
    const s = r.settings ?? {};
    const titulares = (m?.starters ?? r.starters ?? []).filter((id) => id && id !== '0');
    const pts = m?.starters_points ?? [];
    const todos = m?.starters ?? r.starters ?? [];
    return {
      rosterId: r.roster_id,
      nombre: dueno?.metadata?.team_name || dueno?.display_name || `Equipo ${r.roster_id}`,
      dueno: dueno?.display_name ?? '',
      avatar: dueno?.avatar ?? null,
      balance: `${s.wins ?? 0}-${s.losses ?? 0}${s.ties ? `-${s.ties}` : ''}`,
      puntos: m ? m.points : null,
      titulares: titulares.map((id) => ({ id, puntos: m ? (pts[todos.indexOf(id)] ?? m.players_points?.[id] ?? 0) : null })),
      banquillo: (r.players ?? []).filter((id) => !(r.starters ?? []).includes(id) && !(r.reserve ?? []).includes(id)),
    };
  }

  private puntosTemporada(r: RosterSleeper): number {
    return (r.settings?.fpts ?? 0) + (r.settings?.fpts_decimal ?? 0) / 100;
  }
}

/** La miniatura de un avatar de Sleeper. */
export const avatarSleeper = (a: string | null | undefined): string | null => (a ? `https://sleepercdn.com/avatars/thumbs/${a}` : null);
