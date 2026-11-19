import { Injectable, computed, inject, signal } from '@angular/core';
import { Reloj } from './formato';
import { DatosStore } from './datos.store';
import { Partido } from './tipos';

const SLEEPER = 'https://api.sleeper.com';

export type Estadisticas = Record<string, number | undefined>;
type PorSemana = Record<string, { stats?: Estadisticas } | null>;

interface JuegoSleeper {
  week: number;
  home: string;
  away: string;
  status: 'pre_game' | 'in_game' | 'complete' | string;
}

/** Cómo va el partido de un jugador esta semana. */
export interface PartidoJugador {
  rival: string;
  enCasa: boolean;
  estado: 'programado' | 'en_juego' | 'final';
  /** «dom 19:00», «9:36, 3.er cuarto», «Final» (del calendario y el directo de ESPN). */
  texto: string;
  /** Qué parte del partido queda por jugar, de 1 (sin empezar) a 0 (terminado). */
  queda: number;
  /** Se juega hoy (o se está jugando). */
  hoy: boolean;
}

/** ESPN y Sleeper usan las mismas abreviaturas salvo Washington. */
const A_ESPN: Record<string, string> = { WAS: 'WSH' };

/** Qué parte de un partido de la NFL queda, por el detalle del directo («9:36, 3.er cuarto», «Descanso»…). */
export function quedaDelPartido(p: Partido | undefined): number {
  if (!p || p.estado === 'programado') return 1;
  if (p.estado === 'final') return 0;
  const d = p.detalle ?? '';
  if (/descanso/i.test(d)) return 0.5;
  const cuarto = Number(d.match(/(\d)\.\S*\s+cuarto/)?.[1] ?? NaN);
  const fin = /^fin del/i.test(d);
  const reloj = d.match(/^(\d{1,2}):(\d{2})/);
  if (!Number.isFinite(cuarto)) return /prórroga|OT/i.test(d) ? 0.02 : 0.5;
  if (fin) return Math.max(0, (4 - cuarto) / 4);
  const restoCuarto = reloj ? (Number(reloj[1]) + Number(reloj[2]) / 60) / 15 : 0.5;
  return Math.max(0, Math.min(1, (4 - cuarto + restoCuarto) / 4));
}

const fFecha = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short' });
/** El día de un partido en Madrid, con la madrugada contada como la noche anterior (el de las 02:20 es del domingo). */
const diaDe = (t: number) => fFecha.format(t - 6 * 3_600_000);

const fDia = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * La semana de la NFL para fantasy: contra quién juega cada equipo (calendario de Sleeper), cómo va su
 * partido (calendario y directo de ESPN que ya tiene la portada) y, por jugador, sus proyecciones y sus
 * estadísticas por semana (API pública de Sleeper, desde el navegador; cada jugador se pide una vez).
 */
@Injectable({ providedIn: 'root' })
export class NflSemanaService {
  private readonly store = inject(DatosStore);
  private readonly calendario = signal<JuegoSleeper[]>([]);
  private calendarioPedido: string | null = null;
  readonly proyecciones = signal<ReadonlyMap<string, PorSemana>>(new Map());
  readonly estadisticas = signal<ReadonlyMap<string, PorSemana>>(new Map());
  private readonly pedidas = new Set<string>();

  /** El calendario de la temporada (una vez por temporada). */
  cargarCalendario(temporada: string): void {
    if (this.calendarioPedido === temporada) return;
    this.calendarioPedido = temporada;
    void fetch(`${SLEEPER}/schedule/nfl/regular/${temporada}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((j: JuegoSleeper[]) => this.calendario.set(Array.isArray(j) ? j : []))
      .catch(() => (this.calendarioPedido = null));
  }

  /** Ya está el calendario: un equipo sin partido esa semana descansa. */
  readonly calendarioListo = computed(() => this.calendario().length > 0);

  /** Contra quién juega un equipo de la NFL esa semana y cómo va el partido. */
  partidoDe(equipo: string | null, semana: number): PartidoJugador | null {
    if (!equipo) return null;
    const j = this.calendario().find((x) => x.week === semana && (x.home === equipo || x.away === equipo));
    if (!j) return null;
    const enCasa = j.home === equipo;
    const rival = enCasa ? j.away : j.home;
    const espn = this.partidoEspn(j.home, j.away, semana);
    const estado: PartidoJugador['estado'] = espn?.estado === 'en_juego' || j.status === 'in_game' ? 'en_juego' : espn?.estado === 'final' || j.status === 'complete' ? 'final' : 'programado';
    const texto = estado === 'final' ? 'Final' : estado === 'en_juego' ? (espn?.detalle ?? 'En juego') : espn ? fDia.format(new Date(espn.inicio)).replace(/\./g, '') : 'Por jugar';
    const queda = estado === 'final' ? 0 : estado === 'programado' ? 1 : quedaDelPartido(espn);
    const hoy = estado === 'en_juego' || (!!espn && diaDe(Date.parse(espn.inicio)) === diaDe(this.reloj.ahora()));
    return { rival, enCasa, estado, texto, queda, hoy };
  }

  /** El partido de ESPN (con hora y directo) de esos dos equipos esa semana. */
  private partidoEspn(home: string, away: string, semana: number): Partido | undefined {
    const ab = (x: string) => A_ESPN[x] ?? x;
    return this.store.partidosDe('nfl').find((p) => {
      if (p.jornada !== semana) return false;
      const l = this.store.equipo(p.local.equipo)?.abrev;
      const v = this.store.equipo(p.visitante.equipo)?.abrev;
      return l === ab(home) && v === ab(away);
    });
  }

  private readonly reloj = inject(Reloj);
  /**
   * ¿Hay algún partido de la NFL que se esté jugando (o que debería, por su hora)? Es una señal: cambia
   * cuando llega el calendario, cuando el directo marca un partido y con el reloj (cada 30 s).
   */
  readonly enJuego = computed(() => {
    const ahora = this.reloj.ahora();
    return this.store.todos().filter((p) => p.liga === 'nfl').some((p) => {
      if (p.estado === 'en_juego') return true;
      const t = Date.parse(p.inicio);
      return p.estado === 'programado' && t <= ahora && ahora - t < 4.5 * 3_600_000;
    });
  });
  hayEnJuego(): boolean {
    return this.enJuego();
  }

  /** Pide (una vez) las proyecciones y estadísticas por semana de estos jugadores. */
  cargarJugadores(ids: string[], temporada: string): void {
    for (const id of ids) {
      if (!id || id === '0' || this.pedidas.has(id)) continue;
      this.pedidas.add(id);
      void this.pideJugador('projections', id, temporada).then((x) => x && this.proyecciones.update((m) => new Map(m).set(id, x)));
      void this.pideJugador('stats', id, temporada).then((x) => x && this.estadisticas.update((m) => new Map(m).set(id, x)));
    }
  }

  /** Vuelve a pedir las estadísticas de estos jugadores (el directo) y devuelve las de la semana. */
  async refrescarEstadisticas(ids: string[], temporada: string, semana: number): Promise<Map<string, Estadisticas>> {
    const out = new Map<string, Estadisticas>();
    await Promise.all(
      ids.map(async (id) => {
        const x = await this.pideJugador('stats', id, temporada);
        if (!x) return;
        this.estadisticas.update((m) => new Map(m).set(id, x));
        out.set(id, x[String(semana)]?.stats ?? {});
      }),
    );
    return out;
  }

  stats(id: string, semana: number): Estadisticas | null {
    return this.estadisticas().get(id)?.[String(semana)]?.stats ?? null;
  }

  /** Los puntos proyectados con la puntuación de la liga (o PPR si no se sabe). */
  proyeccion(id: string, semana: number, puntuacion: Record<string, number> | undefined): number | null {
    const s = this.proyecciones().get(id)?.[String(semana)]?.stats;
    if (!s) return null;
    if (!puntuacion) return s['pts_ppr'] ?? null;
    let total = 0;
    for (const [k, v] of Object.entries(puntuacion)) total += (s[k] ?? 0) * v;
    return Math.round(total * 100) / 100;
  }

  private async pideJugador(tipo: 'projections' | 'stats', id: string, temporada: string): Promise<PorSemana | null> {
    try {
      const r = await fetch(`${SLEEPER}/${tipo}/nfl/player/${encodeURIComponent(id)}?season_type=regular&season=${temporada}&grouping=week`);
      return r.ok ? ((await r.json()) as PorSemana) : null;
    } catch {
      return null;
    }
  }
}

/** Probabilidad de que gane el equipo A: lo que llevan más lo que les queda de proyección, con su incertidumbre. */
export function probabilidadVictoria(a: { actual: number; resto: number; varianza: number }, b: { actual: number; resto: number; varianza: number }): number {
  const diferencia = a.actual + a.resto - (b.actual + b.resto);
  const sd = Math.sqrt(a.varianza + b.varianza);
  if (sd < 0.01) return diferencia > 0 ? 1 : diferencia < 0 ? 0 : 0.5;
  const z = diferencia / sd;
  // Φ(z) con la aproximación de Abramowitz y Stegun
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}
