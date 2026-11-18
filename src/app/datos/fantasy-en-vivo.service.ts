import { DOCUMENT, DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { NflSemanaService, Estadisticas } from './nfl-semana.service';
import { MatchupSleeper, RosterSleeper, SleeperService } from './sleeper.service';
import { SonidoService } from './sonido.service';
import { PASO_MS, demoActiva } from '../demo/demo-fantasy';

/** Cada cuánto se piden los puntos con partidos en juego (en la demostración, a su ritmo). */
const CADA_MS = demoActiva() ? PASO_MS : 30_000;
const REVISA_MS = 60_000;

interface Jugador {
  n: string;
  p: string;
  e: string | null;
  l: string | null;
  x?: string | null;
}

/** De qué va una jugada, para su icono: lo más importante que ha pasado. */
export type TipoJugada = 'td' | 'int' | 'fumble' | 'defensa' | 'fg' | 'recepcion' | 'carrera' | 'pase' | 'otro';

/** Una jugada de uno de mis jugadores, sacada de lo que cambian sus estadísticas entre dos consultas. */
export interface Jugada {
  clave: string;
  hora: number;
  jugador: string;
  nombre: string;
  posicion: string;
  texto: string;
  /** Lo que ha sumado; null si está en varias ligas y en cada una suma distinto (se ve en `ligas`). */
  puntos: number | null;
  /** En qué ligas lo tengo de titular, con lo que ha sumado en cada una (cada liga puntúa a su manera). */
  ligas: { nombre: string; puntos: number | null }[];
  /** Touchdowns, intercepciones, balones perdidos: aviso más llamativo. */
  grande: boolean;
  /** Algo malo para mi equipo (intercepción lanzada, balón perdido). */
  mala: boolean;
  tipo: TipoJugada;
  /** Su id de ESPN, para el retrato (null en las defensas y si ESPN no lo tiene). */
  espn: string | null;
  /** Su equipo de la NFL (KC, BUF…), para el escudo. */
  equipo: string | null;
}

const n = (v: number | undefined) => v ?? 0;
const plural = (k: number, uno: string, varios: string) => (k === 1 ? uno : `${k} ${varios}`);

/** Lo que ha hecho un jugador entre dos fotos de sus estadísticas, en español. */
function describe(antes: Estadisticas, ahora: Estadisticas): { textos: string[]; grande: boolean; mala: boolean; tipo: TipoJugada } {
  const d = (k: string) => n(ahora[k]) - n(antes[k]);
  // El tipo: lo más gordo que ha pasado manda (un TD por encima de las yardas que lo acompañan).
  const tipo: TipoJugada =
    d('pass_td') + d('rush_td') + d('rec_td') + d('def_td') + d('st_td') > 0 ? 'td'
    : d('pass_int') > 0 ? 'int'
    : d('fum_lost') > 0 ? 'fumble'
    : d('int') + d('sack') + d('fum_rec') + d('safe') > 0 ? 'defensa'
    : d('fgm') + d('fgmiss') + d('xpm') > 0 ? 'fg'
    : d('rec') > 0 || d('rec_yd') >= 5 ? 'recepcion'
    : d('rush_yd') !== 0 || d('rush_att') > 0 ? 'carrera'
    : d('pass_yd') > 0 ? 'pase'
    : 'otro';
  const textos: string[] = [];
  let grande = false;
  let mala = false;
  const td = (k: string, texto: string) => {
    const x = d(k);
    if (x > 0) {
      textos.push(x === 1 ? texto : `${x} × ${texto.toLowerCase()}`);
      grande = true;
    }
  };
  td('pass_td', 'Pase de touchdown');
  td('rush_td', 'Touchdown de carrera');
  td('rec_td', 'Touchdown de recepción');
  td('def_td', 'Touchdown de la defensa');
  td('st_td', 'Touchdown en equipos especiales');
  if (d('pass_int') > 0) {
    textos.push(plural(d('pass_int'), 'Intercepción lanzada', 'intercepciones lanzadas'));
    grande = mala = true;
  }
  if (d('fum_lost') > 0) {
    textos.push(plural(d('fum_lost'), 'Balón perdido', 'balones perdidos'));
    grande = mala = true;
  }
  if (d('int') > 0) {
    textos.push(plural(d('int'), 'Intercepción de la defensa', 'intercepciones de la defensa'));
    grande = true;
  }
  if (d('sack') > 0) textos.push(plural(d('sack'), 'Sack', 'sacks'));
  if (d('fum_rec') > 0) textos.push(plural(d('fum_rec'), 'Balón recuperado', 'balones recuperados'));
  if (d('safe') > 0) textos.push('Safety');
  if (d('fgm') > 0) textos.push(plural(d('fgm'), 'Field goal anotado', 'field goals anotados'));
  if (d('fgmiss') > 0) textos.push('Field goal fallado');
  if (d('xpm') > 0) textos.push(plural(d('xpm'), 'Punto extra', 'puntos extra'));
  if (d('rec') > 0) textos.push(`${plural(d('rec'), 'Recepción', 'recepciones')} de ${d('rec_yd')} yardas`);
  else if (d('rec_yd') >= 5) textos.push(`+${d('rec_yd')} yardas de recepción`);
  if (d('rush_yd') >= 5 || (d('rush_att') > 0 && !d('rush_td'))) textos.push(`${d('rush_yd') >= 0 ? '+' : ''}${d('rush_yd')} yardas de carrera`);
  if (d('pass_yd') >= 10 && !d('pass_td')) textos.push(`+${d('pass_yd')} yardas de pase`);
  return { textos, grande, mala, tipo };
}

/**
 * El directo de fantasy, en todas las páginas y para todas mis ligas: mientras haya partidos de la NFL en juego
 * y la pestaña esté visible, cada 30 s pide a Sleeper los matchups de la semana de cada liga; si uno de mis
 * titulares suma (o resta) en alguna, mira qué ha cambiado en sus estadísticas, lo apunta en el historial y
 * avisa diciendo en qué liga (o ligas, si lo tengo en varias). Sin partidos en juego no pide nada; con la
 * pestaña oculta, se para (como el directo de la portada).
 */
@Injectable({ providedIn: 'root' })
export class FantasyEnVivoService {
  private readonly doc = inject(DOCUMENT);
  private readonly sleeper = inject(SleeperService);
  private readonly nfl = inject(NflSemanaService);
  private readonly sonido = inject(SonidoService);

  /** Las jugadas de mis jugadores, la última primero (como mucho 50). */
  readonly jugadas = signal<Jugada[]>([]);
  /** Los avisos en pantalla. */
  readonly avisos = signal<Jugada[]>([]);
  readonly activo = signal(false);
  private jugadores: Record<string, Jugador> = {};
  /** Puntos de cada jugador en cada liga en la vuelta anterior (clave «liga|jugador»). */
  private puntosAntes = new Map<string, number>();
  private statsAntes = new Map<string, Estadisticas>();
  /** Mi roster en cada liga (se pide una vez). */
  private miRoster = new Map<string, number | null>();
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  /** Una vuelta en curso: no se lanza otra encima. */
  private enCurso = false;

  // Solo cambia si cambian las ligas (no con cada actualización): si no, cada vuelta reiniciaría el temporizador.
  private readonly ligas = computed(() => this.sleeper.ligas().map((l) => ({ id: l.league_id, nombre: l.name })), {
    equal: (a, b) => a.length === b.length && a.every((x, i) => x.id === b[i].id),
  });

  constructor() {
    const alCambiar = () => (this.doc.visibilityState === 'visible' ? this.programa(0) : this.parar());
    this.doc.addEventListener('visibilitychange', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      this.parar();
      this.doc.removeEventListener('visibilitychange', alCambiar);
    });
    // Arranca (o se recoloca) cuando hay ligas, y cuando empieza o acaba algún partido.
    effect(() => {
      const ligas = this.ligas();
      const temporada = this.sleeper.nfl()?.season;
      this.nfl.enJuego();
      if (!ligas.length || !temporada) return;
      untracked(() => {
        this.nfl.cargarCalendario(temporada);
        this.programa(0);
      });
    });
    void fetch('data/fantasy/jugadores.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (this.jugadores = j?.jugadores ?? {}))
      .catch(() => undefined);
  }

  quitarAviso(clave: string): void {
    this.avisos.update((a) => a.filter((x) => x.clave !== clave));
  }

  private parar(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
  }

  private programa(ms: number): void {
    this.parar();
    if (this.doc.visibilityState !== 'visible' || !this.sleeper.usuario()) return;
    this.temporizador = setTimeout(async () => {
      if (this.enCurso) return;
      const enJuego = this.nfl.hayEnJuego();
      this.activo.set(enJuego);
      this.enCurso = true;
      try {
        if (enJuego) await this.vuelta();
      } finally {
        this.enCurso = false;
      }
      this.programa(enJuego ? CADA_MS : REVISA_MS);
    }, ms);
  }

  /** Mis titulares de esta semana en una liga, con sus puntos (null si Sleeper no responde). */
  private async misTitulares(ligaId: string, semana: number): Promise<Map<string, number> | null> {
    if (!this.miRoster.has(ligaId)) {
      const rosters = await this.sleeper.pedir<RosterSleeper[]>(`/league/${ligaId}/rosters`).catch(() => null);
      if (!rosters) return null;
      this.miRoster.set(ligaId, rosters.find((r) => r.owner_id === this.sleeper.usuario()?.user_id)?.roster_id ?? null);
    }
    const mio = this.miRoster.get(ligaId);
    if (mio == null) return new Map();
    const m = await this.sleeper.pedir<MatchupSleeper[]>(`/league/${ligaId}/matchups/${semana}`).catch(() => null);
    if (!m) return null;
    // La liga que se está viendo en Fantasy aprovecha estos mismos puntos (sin pedirlos dos veces).
    this.sleeper.ponerMatchupsActuales(ligaId, m);
    const yo = m.find((x) => x.roster_id === mio);
    const out = new Map<string, number>();
    (yo?.starters ?? []).forEach((id, i) => {
      if (id && id !== '0') out.set(id, yo?.starters_points?.[i] ?? yo?.players_points?.[id] ?? 0);
    });
    return out;
  }

  /** Una vuelta del directo: puntos nuevos en cada liga y, de quien cambie, qué ha hecho. */
  private async vuelta(): Promise<void> {
    const temporada = this.sleeper.nfl()?.season;
    const semana = this.sleeper.semanaActual();
    if (!temporada || !semana) return;
    const porLiga = await Promise.all(this.ligas().map(async (l) => ({ ...l, puntos: await this.misTitulares(l.id, semana) })));
    const primera = this.puntosAntes.size === 0;
    // Para cada jugador mío: en qué ligas ha cambiado y cuánto.
    const cambios = new Map<string, { nombre: string; puntos: number | null }[]>();
    const todos = new Set<string>();
    for (const l of porLiga) {
      for (const [id, pts] of l.puntos ?? []) {
        todos.add(id);
        const clave = `${l.id}|${id}`;
        const antes = this.puntosAntes.get(clave);
        if (!primera && antes !== undefined && antes !== pts) {
          cambios.set(id, [...(cambios.get(id) ?? []), { nombre: l.nombre, puntos: Math.round((pts - antes) * 100) / 100 }]);
        }
        this.puntosAntes.set(clave, pts);
      }
    }
    this.nfl.cargarJugadores([...todos], temporada);
    // La primera vez solo se toma la foto de las estadísticas; luego, solo de quien cambió.
    const pedir = primera ? [...todos] : [...cambios.keys()];
    const stats = pedir.length ? await this.nfl.refrescarEstadisticas(pedir, temporada, semana) : new Map<string, Estadisticas>();
    const nuevas: Jugada[] = [];
    for (const id of pedir) {
      const ahora = stats.get(id);
      const antes = this.statsAntes.get(id);
      const enLigas = cambios.get(id);
      if (!primera && enLigas) {
        const { textos, grande, mala, tipo } = antes && ahora ? describe(antes, ahora) : { textos: [], grande: false, mala: false, tipo: 'otro' as const };
        // Si suma lo mismo en todas sus ligas, un número; si no, cada liga con el suyo.
        const iguales = enLigas.every((x) => x.puntos === enLigas[0].puntos);
        const delta = iguales ? enLigas[0].puntos : null;
        const j = this.jugadores[id];
        nuevas.push({
          clave: `${id}-${Date.now()}`,
          hora: Date.now(),
          jugador: id,
          nombre: j?.n ?? id,
          posicion: j?.p ?? '',
          texto: textos.length ? textos.join(' · ') : (delta ?? 0) >= 0 ? 'Suma puntos' : 'Le restan puntos',
          puntos: delta,
          ligas: enLigas,
          grande,
          mala: mala || enLigas.every((x) => (x.puntos ?? 0) < 0),
          tipo,
          espn: j?.x ?? null,
          equipo: j?.e ?? null,
        });
      }
      if (ahora) this.statsAntes.set(id, ahora);
    }
    if (!nuevas.length) return;
    this.jugadas.update((j) => [...nuevas, ...j].slice(0, 50));
    this.avisos.update((a) => [...nuevas, ...a].slice(0, 4));
    if (nuevas.some((x) => x.grande && !x.mala)) this.sonido.touchdown();
    else this.sonido.tanto();
    for (const x of nuevas) setTimeout(() => this.quitarAviso(x.clave), x.grande ? 9000 : 6000);
  }
}
