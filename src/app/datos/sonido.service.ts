import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { Deporte } from './tipos';

const CLAVE = 'sh-sonido';

/**
 * Los sonidos de scoreHound. Se sintetizan en el navegador con Web Audio: no hay grabaciones de terceros
 * que acreditar ni archivos que descargar. Activado por defecto (CLAUDE.md); la preferencia vive en
 * localStorage. Respeta la política de autoplay: el AudioContext nace con la primera interacción,
 * así que nada suena hasta que el usuario toca algo.
 */
@Injectable({ providedIn: 'root' })
export class SonidoService {
  private readonly doc = inject(DOCUMENT);
  readonly activo = signal(leer());
  private ctx: AudioContext | null = null;
  private salida: GainNode | null = null;

  constructor() {
    const desbloquear = () => {
      this.contexto();
      this.doc.removeEventListener('pointerdown', desbloquear, true);
      this.doc.removeEventListener('keydown', desbloquear, true);
    };
    this.doc.addEventListener('pointerdown', desbloquear, true);
    this.doc.addEventListener('keydown', desbloquear, true);
  }

  alternar(): void {
    const v = !this.activo();
    this.activo.set(v);
    try {
      localStorage.setItem(CLAVE, v ? 'si' : 'no');
    } catch {
      /* sin almacenamiento: la preferencia dura lo que dure la pestaña */
    }
    if (v) this.toque();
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

  /** La firma de cada deporte al entrar en su sección o elegirlo en la portada. */
  deporte(d: Deporte): void {
    const a = this.listo();
    if (!a) return;
    if (d === 'futbol') this.silbato(a.ctx, a.t);
    else if (d === 'nba') this.bote(a.ctx, a.t);
    else this.bocina(a.ctx, a.t);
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
