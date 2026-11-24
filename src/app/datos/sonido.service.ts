import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';
import { InicioJuegoService } from './inicio-juego.service';
import { Deporte } from './tipos';

const CLAVE = 'sh-sonido';
const CLAVE_VOL = 'sh-volumen';
/** La salida general a volumen 100 %. */
const SALIDA = 0.8;
const VOL_MUSICA = 0.16; // de fondo: que el efecto de un gol se oiga por encima
const FUNDIDO = 0.8;
/** La música suena 30 s al llegar a un deporte, sin bucle, y se apaga con un fundido de 2 s. */
const DURA_MUSICA = 30;
/**
 * Volumen de cada sonido del 1 al 10, como lo nota el oído (lo ajusta Juan a oído): 10 = −14 LUFS y cada punto, 3 dB.
 * «menu» es la música del menú de inicio y «fantasy», la misma pista en Fantasy.
 */
const NIVEL = {
  efecto: { futbol: 9.2, nba: 4, nfl: 6, lol: 7 },
  musica: { futbol: 2.6, nba: 3, nfl: 1.3, lol: 5, menu: 6.1, fantasy: 3 },
};
/** Sonoridad medida de cada archivo (LUFS, `ffmpeg -af ebur128`): cada archivo viene a un volumen. Si se cambia uno, se vuelve a medir. */
const LUFS = {
  efecto: { futbol: -15.3, nba: -5.1, nfl: -17.8, lol: -11 },
  musica: { futbol: -19.6, nba: -18.9, nfl: -21.8, lol: -7.3, menu: -8.9, fantasy: -8.9 },
};
const ganancias = (t: 'efecto' | 'musica'): Partial<Record<string, number>> =>
  Object.fromEntries(Object.entries(NIVEL[t]).map(([k, n]) => [k, 10 ** ((-14 - 3 * (10 - n) - (LUFS[t] as Record<string, number>)[k]) / 20)]));
const VOL_EFECTO = ganancias('efecto');
const VOL_MUSICA_DEPORTE = ganancias('musica');
/**
 * Lo que suena al hacer clic: solo los controles marcados con data-sonido, que abren algo grande (las
 * estadísticas o el resumen de un partido, el cuadro de playoffs, el directo). Lo que se hace decenas de
 * veces por visita (pestañas, elegir partido o día, filas, escudos) va en silencio.
 */
const CON_SONIDO = '[data-sonido]';
/** Entre dos efectos de clic, al menos esto: que nunca suene en ráfaga. */
const PAUSA_CLIC = 4000;

/** public/sonidos.json, que escribe scripts/sonidos.mjs con lo que haya en soundtrack/ y soundeffects/. */
export interface Manifiesto {
  /** Por deporte y «menu», la del menú de inicio. */
  musica: Partial<Record<Deporte | 'menu', string[]>>;
  efectos: Partial<Record<Deporte, { llegada: string[]; clic: string[] }>>;
  creditos: string[];
}

interface Pista {
  src: AudioBufferSourceNode;
  gain: GainNode;
  deporte: Deporte | 'menu';
  /** Cuándo empezó (en el reloj del AudioContext), para mantener el fundido final al cambiar de volumen. */
  inicio: number;
}

/**
 * Los sonidos de scoreHound: música de fondo y efectos de cada deporte (archivos de public/soundtrack y
 * public/soundeffects) y, donde no hay archivo, timbres sintetizados con Web Audio.
 * Activado por defecto (CLAUDE.md); la preferencia vive en localStorage. Política de autoplay: el
 * AudioContext nace con la primera interacción, así que nada suena hasta que el usuario toca algo.
 * Silencio y pestaña oculta suspenden el contexto entero: la música se para donde estaba y sigue al volver.
 */
@Injectable({ providedIn: 'root' })
export class SonidoService {
  private readonly doc = inject(DOCUMENT);
  readonly activo = signal(leer());
  /** El volumen general, de 0 a 1 (el control del botón de sonido); se guarda en localStorage. */
  readonly volumen = signal(leerVolumen());
  readonly manifiesto = signal<Manifiesto | null>(null);
  private ctx: AudioContext | null = null;
  private salida: GainNode | null = null;
  private actual: Deporte | null = null;
  /** La música de fondo de la página: la del deporte o, en Fantasy, la del menú. */
  private fondo: Deporte | 'menu' | null = null;
  /** Con el menú de inicio abierto suena su música, no la del deporte de debajo. */
  private menu = false;
  private pista: Pista | null = null;
  private voz: AudioBufferSourceNode | null = null;
  private ocupadoHasta = 0;
  private ultimoClic = -Infinity;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();

  constructor() {
    const juego = inject(InicioJuegoService);
    effect(() => {
      const abierto = juego.modo() !== null;
      if (abierto === this.menu) return;
      this.menu = abierto;
      this.sonarAhora();
    });
    const desbloquear = () => {
      this.contexto();
      this.doc.removeEventListener('pointerdown', desbloquear, true);
      this.doc.removeEventListener('keydown', desbloquear, true);
      this.sonarAhora();
    };
    this.doc.addEventListener('pointerdown', desbloquear, true);
    this.doc.addEventListener('keydown', desbloquear, true);
    this.doc.addEventListener('visibilitychange', () => this.aplicarEstado());
    // Un clic en un control con data-sonido suena al deporte que se está viendo, como mucho uno cada 4 s.
    this.doc.addEventListener('click', (e) => {
      const d = this.doc.documentElement.dataset['deporte'] as Deporte | undefined;
      const el = (e.target as Element | null)?.closest(CON_SONIDO);
      if (!d || !el || el.closest('[data-sin-sonido]')) return;
      if (performance.now() < this.ultimoClic + PAUSA_CLIC) return;
      this.ultimoClic = performance.now();
      void this.efecto(d, 'clic');
    });
    fetch('sonidos.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((m: Manifiesto | null) => {
        this.manifiesto.set(m);
        this.sonarAhora();
      })
      .catch(() => undefined);
  }

  alternar(): void {
    const v = !this.activo();
    this.activo.set(v);
    try {
      localStorage.setItem(CLAVE, v ? 'si' : 'no');
    } catch {
      /* sin almacenamiento: la preferencia dura lo que dure la pestaña */
    }
    this.aplicarEstado();
    if (v) {
      this.toque();
      this.sonarAhora();
    }
  }

  ponerVolumen(v: number): void {
    this.volumen.set(v);
    try {
      localStorage.setItem(CLAVE_VOL, String(v));
    } catch {
      /* sin almacenamiento: dura lo que dure la pestaña */
    }
    if (this.salida && this.ctx) this.salida.gain.setTargetAtTime(SALIDA * v, this.ctx.currentTime, 0.03);
    if (v > 0 && !this.activo()) this.alternar();
  }

  /** El deporte que se está viendo: cambia la música y deja listos sus efectos. */
  enDeporte(d: Deporte, fondo: Deporte | 'menu' = d): void {
    if (d === this.actual && fondo === this.fondo) return;
    this.actual = d;
    this.fondo = fondo;
    if (!this.menu) void this.musica(fondo);
    const e = this.manifiesto()?.efectos[d];
    if (e && this.ctx) for (const u of [...e.llegada, ...e.clic]) void this.buffer(u);
  }

  /** Al llegar a un deporte (su pestaña en la portada o su sección): su efecto o, si no hay, su timbre. */
  llegada(d: Deporte): void {
    void this.efecto(d, 'llegada').then((sonado) => {
      if (!sonado) this.deporte(d);
    });
  }

  /** El paso de página: un roce de papel. */
  pagina(): void {
    const a = this.listo();
    if (!a) return;
    const { ctx, t } = a;
    const ruido = this.ruido(ctx, 0.32);
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.Q.value = 0.9;
    filtro.frequency.setValueAtTime(900, t);
    filtro.frequency.exponentialRampToValueAtTime(4200, t + 0.22);
    const g = this.envolvente(ctx, t, 0.03, 0.28, 0.22);
    ruido.connect(filtro).connect(g).connect(this.salida!);
    ruido.start(t);
    ruido.stop(t + 0.32);
  }

  /** El timbre sintetizado de cada deporte, para cuando no hay archivo. */
  private deporte(d: Deporte): void {
    const a = this.listo();
    if (!a) return;
    if (d === 'futbol') this.silbato(a.ctx, a.t);
    else if (d === 'nba') this.bote(a.ctx, a.t);
    else this.bocina(a.ctx, a.t);
  }

  /** Un touchdown (o una jugada grande) de uno de mis jugadores de fantasy: un arpegio que sube. */
  touchdown(): void {
    const a = this.listo();
    if (!a) return;
    [523, 659, 784, 1047].forEach((f, i) => this.nota(a.ctx, a.t + i * 0.09, f, i === 3 ? 0.35 : 0.14, 0.15));
  }

  /** Un gol o un TD en directo: el efecto de ese deporte (el de sus botones); si no hay archivo, las dos notas. */
  gol(d: Deporte): void {
    this.ultimoClic = performance.now();
    void this.efecto(d, 'clic').then((sonado) => {
      if (!sonado) this.tanto();
    });
  }

  /** Un marcador que cambia en directo: dos notas cortas. */
  tanto(): void {
    const a = this.listo();
    if (!a) return;
    this.nota(a.ctx, a.t, 784, 0.12, 0.16);
    this.nota(a.ctx, a.t + 0.1, 1175, 0.2, 0.16);
  }

  /** Confirmación al reactivar el sonido. */
  private toque(): void {
    const a = this.listo();
    if (a) this.nota(a.ctx, a.t, 988, 0.12, 0.12);
  }

  // ---------------------------------------------------------------- los timbres

  /** Fútbol: el silbato del árbitro, un trino agudo con su soplido. */
  private silbato(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.frequency.value = 2650;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 28;
    const prof = ctx.createGain();
    prof.gain.value = 140;
    lfo.connect(prof).connect(osc.frequency);
    const g = this.envolvente(ctx, t, 0.015, 0.34, 0.07);
    osc.connect(g).connect(this.salida!);
    const aire = this.ruido(ctx, 0.36);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const ga = this.envolvente(ctx, t, 0.015, 0.34, 0.03);
    aire.connect(hp).connect(ga).connect(this.salida!);
    for (const n of [osc, lfo, aire]) {
      n.start(t);
      n.stop(t + 0.38);
    }
  }

  /** NBA: dos botes del balón en el parqué. */
  private bote(ctx: AudioContext, t: number): void {
    for (const [dt, vol] of [[0, 0.5], [0.2, 0.32]] as const) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(150, t + dt);
      osc.frequency.exponentialRampToValueAtTime(55, t + dt + 0.12);
      const g = this.envolvente(ctx, t + dt, 0.004, 0.14, vol);
      osc.connect(g).connect(this.salida!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.16);
    }
  }

  /** NFL: una bocina corta de estadio, grave y con cuerpo. */
  private bocina(ctx: AudioContext, t: number): void {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    const g = this.envolvente(ctx, t, 0.02, 0.42, 0.09);
    lp.connect(g).connect(this.salida!);
    for (const f of [196, 247, 294]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + 0.46);
    }
  }

  private nota(ctx: AudioContext, t: number, f: number, dur: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const g = this.envolvente(ctx, t, 0.005, dur, vol);
    osc.connect(g).connect(this.salida!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  // ---------------------------------------------------------------- fontanería

  /** Un efecto de archivo; los de clic no pisan a otro que aún suena. Devuelve si ha sonado. */
  private async efecto(d: Deporte, momento: 'llegada' | 'clic'): Promise<boolean> {
    const e = this.manifiesto()?.efectos[d];
    const lista = momento === 'llegada' && e?.llegada.length ? e.llegada : (e?.clic ?? []);
    if (!lista.length || !this.listo()) return false;
    if (momento === 'clic' && performance.now() < this.ocupadoHasta) return true;
    this.ocupadoHasta = performance.now() + 400; // reserva mientras se descarga
    const buf = await this.buffer(lista[Math.floor(Math.random() * lista.length)]);
    const a = this.listo();
    if (!buf || !a) return false;
    try {
      this.voz?.stop();
    } catch {
      /* ya había terminado */
    }
    const src = a.ctx.createBufferSource();
    src.buffer = buf;
    const g = a.ctx.createGain();
    g.gain.value = VOL_EFECTO[d] ?? 0.9;
    src.connect(g).connect(this.salida!);
    src.start(a.t);
    this.voz = src;
    this.ocupadoHasta = performance.now() + buf.duration * 1000;
    return true;
  }

  private sonarAhora(): void {
    const k = this.menu ? 'menu' : this.fondo;
    if (k) void this.musica(k);
  }

  /** La música del deporte (o del menú), 30 s y en silencio después, con un fundido cruzado al cambiar. */
  private async musica(d: Deporte | 'menu'): Promise<void> {
    const lista = this.manifiesto()?.musica[d] ?? [];
    if (!this.ctx || !this.activo()) return;
    if (this.pista?.deporte === d) {
      // La misma pista sigue (del menú a Fantasy): solo cambia su volumen, sin cortarla.
      this.ajustarVolumen(this.pista);
      return;
    }
    this.pararMusica();
    if (!lista.length) return;
    const buf = await this.buffer(lista[Math.floor(Math.random() * lista.length)]);
    if (!buf || !this.ctx || (this.menu ? 'menu' : this.fondo) !== d || this.pista) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const vol = this.volMusica(d);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + FUNDIDO);
    gain.gain.setValueAtTime(vol, t + DURA_MUSICA - 2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + DURA_MUSICA);
    src.connect(gain).connect(this.salida!);
    // La del menú arranca 0,4 s dentro: lo pidió Juan (24 nov 2026).
    src.start(t, d === 'menu' ? 0.4 : 0);
    src.stop(t + DURA_MUSICA);
    // Al acabar no entra otra: la página se queda en silencio (la pista sigue apuntada para no repetirla).
    this.pista = { src, gain, deporte: d, inicio: t };
  }

  /** La pista del menú suena más baja en Fantasy que en el propio menú. */
  private volMusica(d: Deporte | 'menu'): number {
    return VOL_MUSICA_DEPORTE[d === 'menu' && !this.menu ? 'fantasy' : d] ?? VOL_MUSICA;
  }

  private ajustarVolumen(p: Pista): void {
    const t = this.ctx!.currentTime;
    const fin = p.inicio + DURA_MUSICA;
    if (t >= fin - 2) return; // ya se está apagando
    const vol = this.volMusica(p.deporte);
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(Math.max(p.gain.gain.value, 0.0001), t);
    p.gain.gain.linearRampToValueAtTime(vol, t + 0.5);
    p.gain.gain.setValueAtTime(vol, fin - 2);
    p.gain.gain.exponentialRampToValueAtTime(0.0001, fin);
  }

  private pararMusica(): void {
    const p = this.pista;
    if (!p || !this.ctx) return;
    this.pista = null;
    const t = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(Math.max(p.gain.gain.value, 0.0001), t);
    p.gain.gain.exponentialRampToValueAtTime(0.0001, t + FUNDIDO);
    p.src.onended = null;
    p.src.stop(t + FUNDIDO + 0.05);
  }

  private buffer(url: string): Promise<AudioBuffer | null> {
    let b = this.buffers.get(url);
    if (!b && this.ctx) {
      const ctx = this.ctx;
      b = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(url))))
        .then((a) => ctx.decodeAudioData(a))
        .catch(() => null);
      this.buffers.set(url, b);
    }
    return b ?? Promise.resolve(null);
  }

  /** Silencio o pestaña oculta: todo en pausa. Si no, todo sigue. */
  private aplicarEstado(): void {
    if (!this.ctx) return;
    if (this.activo() && this.doc.visibilityState === 'visible') void this.ctx.resume();
    else void this.ctx.suspend();
  }

  /** Sube rápido y cae exponencial hasta el silencio. */
  private envolvente(ctx: AudioContext, t: number, ataque: number, dur: number, vol: number): GainNode {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }

  private ruido(ctx: AudioContext, seg: number): AudioBufferSourceNode {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seg), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  /** Solo con el sonido activo, la pestaña visible y un contexto ya desbloqueado por el usuario. */
  private listo(): { ctx: AudioContext; t: number } | null {
    if (!this.activo() || this.doc.visibilityState !== 'visible' || !this.ctx) return null;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return { ctx: this.ctx, t: this.ctx.currentTime + 0.01 };
  }

  private contexto(): void {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.salida = this.ctx.createGain();
    this.salida.gain.value = SALIDA * this.volumen();
    this.salida.connect(this.ctx.destination);
  }
}

function leerVolumen(): number {
  try {
    const v = Number(localStorage.getItem(CLAVE_VOL) ?? 1);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
  } catch {
    return 1;
  }
}

function leer(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== 'no';
  } catch {
    return true;
  }
}
