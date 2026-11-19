import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { DatosStore } from './datos.store';
import { DirectoService, Tanto, gritoDe } from './directo.service';
import { PartidoDetalleService } from './partido-detalle.service';
import { DEPORTES, Deporte, INFO_LIGA, LigaSlug, Partido } from './tipos';

/**
 * ?demo=directo (o ?demo=tanto), en cualquier página: repite «en directo» el último partido jugado de una liga con
 * sus datos reales (los goles con autor y minuto, las jugadas de anotación de la NFL o los cuartos de la NBA), un
 * paso cada 6 s. La liga sale de ?d= (la primera de ese deporte) o es LaLiga. No toca ningún dato guardado.
 */
@Injectable({ providedIn: 'root' })
export class DemoDirectoService {
  private readonly store = inject(DatosStore);
  private readonly directo = inject(DirectoService);
  private readonly detalles = inject(PartidoDetalleService);
  readonly activa = typeof location !== 'undefined' && ['directo', 'tanto'].includes(new URLSearchParams(location.search).get('demo') ?? '');
  /** El partido que se está repitiendo (la portada lo pone en el escenario). */
  readonly partido = signal<Partido | null>(null);
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private liga: LigaSlug | null = null;

  constructor() {
    if (!this.activa) return;
    const d = new URLSearchParams(location.search).get('d') as Deporte | null;
    const liga = d && DEPORTES[d] ? DEPORTES[d].ligas[0] : 'laliga';
    effect(() => {
      if (this.store.carga() === 'listo') untracked(() => void this.empezar(liga));
    });
  }

  /** La portada la reorienta a la liga que se está viendo. */
  cambiarLiga(l: LigaSlug): void {
    if (this.activa && l !== this.liga) void this.empezar(l);
  }

  private async empezar(liga: LigaSlug): Promise<void> {
    this.liga = liga;
    clearTimeout(this.temporizador);
    this.directo.finSimulacion();
    const p = this.store.ultimos(liga)[0];
    if (!p) return this.partido.set(null);
    const d = await this.detalles.cargar(p);
    if (this.liga !== liga) return;
    const dep = INFO_LIGA[p.liga].deporte;
    type Paso = { l: number; v: number; detalle: string; tanto: Tanto | null };
    const pasos: Paso[] = [{ l: 0, v: 0, detalle: dep === 'futbol' ? "1'" : '1.er cuarto', tanto: null }];
    if (d && (dep === 'futbol' || dep === 'nfl')) {
      let [pl, pv] = [0, 0];
      for (const e of d.eventos) {
        const m = e.marcador?.match(/^(\d+)-(\d+)$/);
        if (!m || !['gol', 'gol_propia', 'penalti', 'td', 'fg', 'safety', 'dos'].includes(e.tipo)) continue;
        const [l, v] = [Number(m[1]), Number(m[2])];
        pasos.push({ l, v, detalle: e.minuto ?? '', tanto: { lado: l - pl >= v - pv ? 'local' : 'visitante', ...gritoDe(e) } });
        [pl, pv] = [l, v];
      }
    } else if (d && dep === 'nba') {
      let [l, v] = [0, 0];
      d.local.parciales.forEach((x, i) => {
        const [dl, dv] = [x ?? 0, d.visitante.parciales[i] ?? 0];
        l += dl;
        v += dv;
        const det = i === 1 ? 'Descanso' : i < 4 ? `Fin del ${i + 1}.${i === 0 || i === 2 ? 'er' : 'º'} cuarto` : 'Fin de la prórroga';
        pasos.push({ l, v, detalle: det, tanto: { lado: dl >= dv ? 'local' : 'visitante', grito: null, quien: null } });
      });
    }
    // Lo del final (importancia, estrella, goles, vídeo) no vale mientras «se juega».
    const { importancia: _i, estrella: _e, goles: _g, video: _v, ...base } = p;
    this.partido.set(p);
    let i = 0;
    const paso = () => {
      if (this.liga !== liga) return;
      const x = pasos[i];
      this.directo.simular({ ...base, estado: 'en_juego', detalle: x.detalle, local: { ...p.local, marcador: x.l }, visitante: { ...p.visitante, marcador: x.v } }, x.tanto);
      i = (i + 1) % pasos.length;
      this.temporizador = setTimeout(paso, i === 0 ? 9000 : 6000);
    };
    paso();
  }
}
