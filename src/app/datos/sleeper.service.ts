import { Injectable, computed, signal } from '@angular/core';
import { demoActiva } from '../demo/demo-fantasy';

const API = 'https://api.sleeper.app/v1';
const ALMACEN = 'sh-sleeper';
const PRINCIPAL = 'sh-sleeper-principal';

function leer(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null; // sin almacenamiento
  }
}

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
  /** Lo que vale cada estadística en esta liga (pass_yd: 0.04, rec: 1…). */
  scoring_settings?: Record<string, number>;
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
  /** Puntos de cada jugador esa semana (titulares y banquillo), según Sleeper; null sin matchup. */
  puntosDe: Record<string, number> | null;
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
  /** La liga que se abre al entrar, si tienes varias (se guarda en este navegador). */
  readonly principal = signal<string | null>(leer(PRINCIPAL));
  readonly cargandoLiga = signal(false);
  private readonly rosters = signal<RosterSleeper[]>([]);
  private readonly miembros = signal<MiembroSleeper[]>([]);
  /** Los matchups de cada semana que ya se han pedido (la liga elegida). */
  private readonly porSemana = signal<ReadonlyMap<number, MatchupSleeper[]>>(new Map());
  /** La semana que se está viendo: por defecto, la actual. */
  readonly semana = signal<number | null>(null);
  readonly cargandoSemana = signal(false);
  private readonly matchups = computed(() => this.porSemana().get(this.semana() ?? -1) ?? []);
  /** Las semanas que se pueden mirar: de la 1 a la actual. */
  readonly semanas = computed(() => Array.from({ length: Math.max(1, this.nfl()?.display_week ?? this.nfl()?.week ?? 1) }, (_, i) => i + 1));

  readonly liga = computed(() => this.ligas().find((l) => l.league_id === this.ligaId()) ?? null);

  /** La semana que se está jugando (la de Sleeper). */
  readonly semanaActual = computed(() => this.nfl()?.display_week ?? this.nfl()?.week ?? null);
  /** Mis titulares de la semana actual, con sus puntos (para el directo y los avisos). */
  readonly misTitularesActuales = computed(() => {
    const yo = this.rosters().find((r) => r.owner_id === this.usuario()?.user_id);
    const m = this.porSemana().get(this.semanaActual() ?? -1)?.find((x) => x.roster_id === yo?.roster_id);
    if (!yo) return [];
    return this.equipo(yo, m).titulares;
  });
  /** Cuándo se pidieron por última vez los puntos de la semana actual. */
  readonly refrescadoEn = signal<number | null>(null);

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

  /** La clasificación de la liga: victorias y puntos a favor; cada equipo, con su alineación de la semana vista. */
  readonly tabla = computed(() =>
    this.rosters()
      .map((r) => ({ ...this.equipo(r, this.matchups().find((m) => m.roster_id === r.roster_id)), fpts: this.puntosTemporada(r) }))
      .sort((a, b) => Number(b.balance.split('-')[0]) - Number(a.balance.split('-')[0]) || b.fpts - a.fpts),
  );

  /** Todos los enfrentamientos de la semana vista, por parejas (el mío, primero). */
  readonly resultados = computed(() => {
    const mio = this.rosters().find((r) => r.owner_id === this.usuario()?.user_id)?.roster_id;
    const pares = new Map<number, MatchupSleeper[]>();
    for (const m of this.matchups()) if (m.matchup_id != null) pares.set(m.matchup_id, [...(pares.get(m.matchup_id) ?? []), m]);
    const equipo = (m: MatchupSleeper | undefined) => {
      const r = m ? this.rosters().find((x) => x.roster_id === m.roster_id) : undefined;
      return r ? this.equipo(r, m) : null;
    };
    return [...pares.values()]
      // En el mío, mi equipo siempre a la izquierda.
      .map(([a, b]) => (b?.roster_id === mio ? [b, a] : [a, b]))
      .map(([a, b]) => ({ a: equipo(a), b: equipo(b), mio: a?.roster_id === mio || b?.roster_id === mio }))
      .filter((x) => x.a)
      .sort((x, y) => Number(y.mio) - Number(x.mio));
  });

  constructor() {
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(ALMACEN);
    } catch {
      /* sin almacenamiento */
    }
    // En la demostración se entra con su usuario inventado, sin tocar el guardado.
    if (demoActiva()) void this.conectar('demo', false);
    else if (guardado) void this.conectar(guardado);
  }

  async conectar(nombre: string, guardar = true): Promise<void> {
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
        if (guardar) localStorage.setItem(ALMACEN, u.username ?? limpio);
      } catch {
        /* sin almacenamiento */
      }
      const ligas = await pide<LigaSleeper[]>(`/user/${u.user_id}/leagues/nfl/${nfl.season}`);
      this.ligas.set(ligas ?? []);
      this.estado.set('listo');
      const abre = ligas?.find((l) => l.league_id === this.principal()) ?? ligas?.[0];
      if (abre) await this.elegirLiga(abre.league_id);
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
    this.porSemana.set(new Map());
    this.semana.set(null);
    this.estado.set('nada');
    try {
      localStorage.removeItem(ALMACEN);
    } catch {
      /* sin almacenamiento */
    }
  }

  /** Marca (o desmarca) una liga como la principal. */
  hacerPrincipal(id: string): void {
    const nueva = this.principal() === id ? null : id;
    this.principal.set(nueva);
    try {
      if (nueva) localStorage.setItem(PRINCIPAL, nueva);
      else localStorage.removeItem(PRINCIPAL);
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
      this.porSemana.set(new Map([[semana, matchups ?? []]]));
      this.semana.set(semana);
    } catch {
      this.error.set('No se ha podido cargar esta liga.');
    } finally {
      this.cargandoLiga.set(false);
    }
  }

  /** Una petición cualquiera a la API de Sleeper (para el directo de todas las ligas). */
  pedir<T>(ruta: string): Promise<T> {
    return pide<T>(ruta);
  }
  /** El directo de todas las ligas ya ha pedido los matchups de esta: se aprovechan para la vista. */
  ponerMatchupsActuales(ligaId: string, m: MatchupSleeper[]): void {
    const semana = this.semanaActual();
    if (ligaId !== this.ligaId() || !semana) return;
    this.porSemana.update((mapa) => new Map(mapa).set(semana, m));
    this.refrescadoEn.set(Date.now());
  }

  /** Ver otra semana: sus matchups se piden una vez y se guardan. */
  async elegirSemana(n: number): Promise<void> {
    const id = this.ligaId();
    if (!id) return;
    if (this.porSemana().has(n)) {
      this.semana.set(n);
      return;
    }
    this.cargandoSemana.set(true);
    try {
      const m = await pide<MatchupSleeper[]>(`/league/${id}/matchups/${n}`);
      if (this.ligaId() !== id) return;
      this.porSemana.update((mapa) => new Map(mapa).set(n, m ?? []));
      this.semana.set(n);
    } catch {
      this.error.set(`No se ha podido cargar la semana ${n}.`);
    } finally {
      this.cargandoSemana.set(false);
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
      nombre: this.nombreEquipo(r),
      dueno: dueno?.display_name ?? '',
      avatar: dueno?.avatar ?? null,
      balance: `${s.wins ?? 0}-${s.losses ?? 0}${s.ties ? `-${s.ties}` : ''}`,
      puntos: m ? m.points : null,
      titulares: titulares.map((id) => ({ id, puntos: m ? (pts[todos.indexOf(id)] ?? m.players_points?.[id] ?? 0) : null })),
      banquillo: (r.players ?? []).filter((id) => !(r.starters ?? []).includes(id) && !(r.reserve ?? []).includes(id)),
      puntosDe: m?.players_points ?? null,
    };
  }

  private nombreEquipo(r: RosterSleeper): string {
    const dueno = this.miembros().find((x) => x.user_id === r.owner_id);
    return dueno?.metadata?.team_name || dueno?.display_name || `Equipo ${r.roster_id}`;
  }

  /** De qué equipo de tu liga es cada jugador (vacío sin liga). */
  readonly equipoDe = computed(() => {
    const m = new Map<string, string>();
    for (const r of this.rosters()) for (const id of r.players ?? []) m.set(id, this.nombreEquipo(r));
    return m;
  });

  private puntosTemporada(r: RosterSleeper): number {
    return (r.settings?.fpts ?? 0) + (r.settings?.fpts_decimal ?? 0) / 100;
  }
}

/** La miniatura de un avatar de Sleeper. */
export const avatarSleeper = (a: string | null | undefined): string | null => (a ? `https://sleepercdn.com/avatars/thumbs/${a}` : null);
