import { DOCUMENT, DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { NflSemanaService, Estadisticas } from './nfl-semana.service';
import { SleeperService } from './sleeper.service';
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
}

/** Una jugada de uno de mis jugadores, sacada de lo que cambian sus estadísticas entre dos consultas. */
export interface Jugada {
  clave: string;
  hora: number;
  jugador: string;
  nombre: string;
  posicion: string;
  texto: string;
  puntos: number | null;
  /** Touchdowns, intercepciones, balones perdidos: aviso más llamativo. */
  grande: boolean;
  /** Algo malo para mi equipo (intercepción lanzada, balón perdido). */
  mala: boolean;
}

const n = (v: number | undefined) => v ?? 0;
const plural = (k: number, uno: string, varios: string) => (k === 1 ? uno : `${k} ${varios}`);

/** Lo que ha hecho un jugador entre dos fotos de sus estadísticas, en español. */
function describe(antes: Estadisticas, ahora: Estadisticas): { textos: string[]; grande: boolean; mala: boolean } {
  const d = (k: string) => n(ahora[k]) - n(antes[k]);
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
  return { textos, grande, mala };
}

/**
 * El directo de fantasy, en todas las páginas: mientras haya partidos de la NFL en juego y la pestaña esté
 * visible, cada 30 s vuelve a pedir a Sleeper los puntos de la semana; si uno de mis titulares suma (o resta),
 * mira qué ha cambiado en sus estadísticas, lo apunta en el historial y avisa. Sin partidos en juego no pide
 * nada; con la pestaña oculta, se para (como el directo de la portada).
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
  private puntosAntes = new Map<string, number>();
  private statsAntes = new Map<string, Estadisticas>();
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  /** Mis titulares de la semana actual (ids). */
  // Solo cambia si cambian los titulares (no con cada actualización de puntos): si no, cada vuelta del
  // directo reiniciaría el temporizador y pediría otra vez al momento, en bucle.
  private readonly misIds = computed(() => this.sleeper.misTitularesActuales().map((t) => t.id).filter((id) => id && id !== '0'), {
    equal: (a, b) => a.length === b.length && a.every((x, i) => x === b[i]),
  });
  /** Una vuelta en curso: no se lanza otra encima. */
  private enCurso = false;

  constructor() {
    const alCambiar = () => (this.doc.visibilityState === 'visible' ? this.programa(0) : this.parar());
    this.doc.addEventListener('visibilitychange', alCambiar);
    inject(DestroyRef).onDestroy(() => {
      this.parar();
      this.doc.removeEventListener('visibilitychange', alCambiar);
    });
    // Arranca (o se recoloca) cuando hay liga y titulares.
    effect(() => {
      const ids = this.misIds();
      const temporada = this.sleeper.nfl()?.season;
      // También cuando empieza o acaba algún partido (llega el calendario, el directo lo marca…).
      this.nfl.enJuego();
      if (!ids.length || !temporada) return;
      untracked(() => {
        this.nfl.cargarCalendario(temporada);
        this.nfl.cargarJugadores(ids, temporada);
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

  /** Una vuelta del directo: puntos nuevos y, de quien cambie, qué ha hecho. */
  private async vuelta(): Promise<void> {
    const temporada = this.sleeper.nfl()?.season;
    const semana = this.sleeper.semanaActual();
    if (!temporada || !semana) return;
    const puntos = await this.sleeper.refrescarActual();
    if (!puntos) return;
    const ids = this.misIds();
    const primera = this.puntosAntes.size === 0;
    const cambian = ids.filter((id) => (puntos[id] ?? 0) !== (this.puntosAntes.get(id) ?? 0));
    // La primera vez solo se toma la foto (sin avisos); luego, solo se piden las estadísticas de quien cambió.
    const pedir = primera ? ids : cambian;
    const stats = pedir.length ? await this.nfl.refrescarEstadisticas(pedir, temporada, semana) : new Map<string, Estadisticas>();
    const nuevas: Jugada[] = [];
    for (const id of pedir) {
      const ahora = stats.get(id);
      const antes = this.statsAntes.get(id);
      const delta = Math.round(((puntos[id] ?? 0) - (this.puntosAntes.get(id) ?? 0)) * 100) / 100;
      if (!primera) {
        const { textos, grande, mala } = antes && ahora ? describe(antes, ahora) : { textos: [], grande: false, mala: false };
        if (textos.length || delta !== 0) {
          const j = this.jugadores[id];
          nuevas.push({
            clave: `${id}-${Date.now()}`,
            hora: Date.now(),
            jugador: id,
            nombre: j?.n ?? id,
            posicion: j?.p ?? '',
            texto: textos.length ? textos.join(' · ') : delta > 0 ? 'Suma puntos' : 'Le restan puntos',
            puntos: delta || null,
            grande,
            mala: mala || delta < 0,
          });
        }
      }
      if (ahora) this.statsAntes.set(id, ahora);
    }
    for (const id of ids) this.puntosAntes.set(id, puntos[id] ?? 0);
    if (!nuevas.length) return;
    this.jugadas.update((j) => [...nuevas, ...j].slice(0, 50));
    this.avisos.update((a) => [...nuevas, ...a].slice(0, 4));
    if (nuevas.some((x) => x.grande && !x.mala)) this.sonido.touchdown();
    else this.sonido.tanto();
    for (const x of nuevas) setTimeout(() => this.quitarAviso(x.clave), x.grande ? 9000 : 6000);
  }
}
