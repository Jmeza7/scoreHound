import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { Deporte } from './tipos';

const CLAVE = 'sh-sonido';
const VOL_MUSICA = 0.32;
const FUNDIDO = 0.8;
/** Lo que suena al hacer clic: elegir un partido, un equipo o una pestaña. */
const CON_SONIDO = '[role="tab"], .partido, .escudo, .tabla__eq, .tarjeta__nombre, .capa__accion, .fondo__indice a, [data-sonido]';

/** public/sonidos.json, que escribe scripts/sonidos.mjs con lo que haya en soundtrack/ y soundeffects/. */
export interface Manifiesto {
  musica: Partial<Record<Deporte, string[]>>;
  efectos: Partial<Record<Deporte, { llegada: string[]; clic: string[] }>>;
  creditos: string[];
}

interface Pista {
  src: AudioBufferSourceNode;
  gain: GainNode;
  deporte: Deporte;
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
  readonly manifiesto = signal<Manifiesto | null>(null);
  private ctx: AudioContext | null = null;
  private salida: GainNode | null = null;
  private actual: Deporte | null = null;
  private pista: Pista | null = null;
  private voz: AudioBufferSourceNode | null = null;
  private ocupadoHasta = 0;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();

  constructor() {
    const desbloquear = () => {
      this.contexto();
      this.doc.removeEventListener('pointerdown', desbloquear, true);
      this.doc.removeEventListener('keydown', desbloquear, true);
      if (this.actual) void this.musica(this.actual);
    };
    this.doc.addEventListener('pointerdown', desbloquear, true);
    this.doc.addEventListener('keydown', desbloquear, true);
    this.doc.addEventListener('visibilitychange', () => this.aplicarEstado());
    // Un clic dentro de un deporte suena a ese deporte, pero solo en lo que elige algo: un partido, un
    // equipo, una pestaña. Cerrar, volver o abrir un menú no suena. Para sumar un control: data-sonido.
    this.doc.addEventListener('click', (e) => {
      const d = this.doc.documentElement.dataset['deporte'] as Deporte | undefined;
      const el = (e.target as Element | null)?.closest(CON_SONIDO);
      if (!d || !el || el.closest('[data-sin-sonido]')) return;
      if (el.getAttribute('aria-selected') === 'true' || (el.matches('.partido') && el.getAttribute('aria-pressed') === 'true')) return; // ya estaba elegido
      void this.efecto(d, 'clic');
    });
    fetch('sonidos.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((m: Manifiesto | null) => {
        this.manifiesto.set(m);
        if (this.actual) void this.musica(this.actual);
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
      if (this.actual) void this.musica(this.actual);
    }
  }

  /** El deporte que se está viendo: cambia la música y deja listos sus efectos. */
  enDeporte(d: Deporte): void {
    if (d === this.actual) return;
    this.actual = d;
    void this.musica(d);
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

  /** El desgarro del escenario: papel que se rasga, un ruido a tirones. */
  desgarro(): void {
    const a = this.listo();
    if (!a) return;
    const { ctx, t } = a;
    const ruido = this.ruido(ctx, 0.4);
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.Q.value = 0.7;
    filtro.frequency.setValueAtTime(2400, t);
    filtro.frequency.exponentialRampToValueAtTime(1200, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // Tirones irregulares: la fibra cede a trozos.
    let x = t;
    for (const [dt, v] of [[0.02, 0.1], [0.05, 0.03], [0.04, 0.16], [0.03, 0.05], [0.06, 0.2], [0.05, 0.08], [0.07, 0.14], [0.08, 0.0001]] as const) {
      x += dt;
      g.gain.exponentialRampToValueAtTime(v, x);
    }
    ruido.connect(filtro).connect(g).connect(this.salida!);
    ruido.start(t);
    ruido.stop(t + 0.42);
  }

  /** Un touchdown (o una jugada grande) de uno de mis jugadores de fantasy: un arpegio que sube. */
  touchdown(): void {
    const a = this.listo();
    if (!a) return;
    [523, 659, 784, 1047].forEach((f, i) => this.nota(a.ctx, a.t + i * 0.09, f, i === 3 ? 0.35 : 0.14, 0.15));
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
    g.gain.value = 0.9;
    src.connect(g).connect(this.salida!);
    src.start(a.t);
    this.voz = src;
    this.ocupadoHasta = performance.now() + buf.duration * 1000;
    return true;
  }

  /** La música del deporte, en bucle, con un fundido cruzado al cambiar de deporte. */
  private async musica(d: Deporte): Promise<void> {
    const lista = this.manifiesto()?.musica[d] ?? [];
    if (!this.ctx || !this.activo() || this.pista?.deporte === d) return;
    this.pararMusica();
    if (!lista.length) return;
    const buf = await this.buffer(lista[Math.floor(Math.random() * lista.length)]);
    if (!buf || !this.ctx || this.actual !== d || this.pista) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = lista.length === 1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(VOL_MUSICA, t + FUNDIDO);
    src.connect(gain).connect(this.salida!);
    src.start(t);
    // Con varias pistas, al acabar una entra otra.
    src.onended = () => {
      if (this.pista?.src === src) {
        this.pista = null;
        void this.musica(d);
      }
    };
    this.pista = { src, gain, deporte: d };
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
    this.salida.gain.value = 0.8;
    this.salida.connect(this.ctx.destination);
  }
}

function leer(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== 'no';
  } catch {
    return true;
  }
}
