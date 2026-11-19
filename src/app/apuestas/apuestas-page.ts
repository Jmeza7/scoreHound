import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { ApuestasService } from '../datos/apuestas.service';
import { Estado, MERCADOS, Mercado, NOMBRE_MERCADO, Seleccion } from '../datos/apuestas';
import { leerCaptura } from '../datos/captura';
import { INFO_LIGA, Partido } from '../datos/tipos';
import { dia, hora } from '../datos/formato';
import { Barra } from '../piezas/barra';
import { Pie } from '../piezas/pie';

const DIA = 86_400_000;
const ETIQUETA: Record<Estado, string> = {
  gana: 'Ganada', pierde: 'Perdida', nula: 'Nula', 'va-gana': 'Va ganando', 'va-pierde': 'Va perdiendo', 'va-nula': 'Va nula', pendiente: 'Por jugar',
};

/**
 * Apuestas: no se apuesta desde aquí. Cada uno sube la captura de «Mis apuestas» de su casa (Winamax, bet365…),
 * scoreHound la lee en el propio navegador (OCR con tesseract.js: la imagen no sale del dispositivo), propone la
 * apuesta para revisarla y luego la sigue con los marcadores. Se guarda solo en este navegador.
 */
@Component({
  selector: 'main[sh-apuestas]',
  host: { id: 'top', class: 'app fantasy', '(window:paste)': 'pegar($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Barra, Pie, RouterLink],
  templateUrl: './apuestas-page.html',
})
export class ApuestasPage {
  protected readonly store = inject(DatosStore);
  protected readonly ap = inject(ApuestasService);
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly etiqueta = ETIQUETA;
  protected readonly nombreMercado = NOMBRE_MERCADO;

  // ---------------------------------------------------------------- leer la captura
  protected readonly lectura = signal<'nada' | 'leyendo' | 'revisar' | 'error'>('nada');
  protected readonly progreso = signal(0);
  /** Los partidos que puede tener una apuesta: de hace 3 días a dentro de 7. */
  protected readonly candidatos = computed(() => {
    const ahora = Date.now();
    return this.store.todos().filter((p) => Math.abs(Date.parse(p.inicio) - ahora) <= (Date.parse(p.inicio) > ahora ? 7 : 3) * DIA)
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  });

  protected elegirArchivo(ev: Event): void {
    const f = (ev.target as HTMLInputElement).files?.[0];
    (ev.target as HTMLInputElement).value = '';
    if (f) void this.leer(f);
  }
  /** En el ordenador: pegar una captura (Ctrl+V) en la página. */
  protected pegar(ev: ClipboardEvent): void {
    const f = [...(ev.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
    if (f) void this.leer(f);
  }
  private async leer(imagen: Blob): Promise<void> {
    this.lectura.set('leyendo');
    this.progreso.set(0);
    try {
      const { createWorker } = await import('tesseract.js');
      const w = await createWorker(['spa', 'eng'], 1, { logger: (m) => m.status === 'recognizing text' && this.progreso.set(m.progress) });
      const { data } = await w.recognize(imagen);
      await w.terminate();
      const l = leerCaptura(data.text, this.candidatos(), (id) => this.ap.nombres(id));
      this.boleto.set(l.selecciones);
      this.importe.set(l.importe);
      this.cuota.set(l.cuota);
      this.lectura.set('revisar');
    } catch {
      this.lectura.set('error');
    }
  }

  // ---------------------------------------------------------------- revisar lo leído
  protected readonly boleto = signal<Seleccion[]>([]);
  protected readonly importe = signal<number | null>(null);
  protected readonly cuota = signal<number | null>(null);
  protected readonly posible = computed(() => (this.importe() && this.cuota() ? Math.round(this.importe()! * this.cuota()! * 100) / 100 : null));

  protected partidoDe(s: Seleccion): Partido | undefined {
    return this.candidatos().find((p) => p.id === s.partido);
  }
  protected mercadosDe(s: Seleccion): Mercado[] {
    return MERCADOS[INFO_LIGA[s.liga].deporte];
  }
  /** Las elecciones posibles de su mercado, con el nombre de los equipos. */
  protected opcionesDe(s: Seleccion): [string, string][] {
    const [l, v] = [this.ap.corto(s.local), this.ap.corto(s.visitante)];
    switch (s.mercado) {
      case 'ganador':
        return INFO_LIGA[s.liga].deporte === 'futbol' ? [['local', l], ['empate', 'Empate'], ['visitante', v]] : [['local', l], ['visitante', v]];
      case 'doble':
        return [['1X', `${l} o empate`], ['X2', `Empate o ${v}`], ['12', `${l} o ${v}`]];
      case 'total':
        return [['mas', 'Más de'], ['menos', 'Menos de']];
      case 'ambos':
        return [['si', 'Sí'], ['no', 'No']];
      case 'handicap':
        return [['local', l], ['visitante', v]];
    }
  }
  /** Cambiar un campo de una selección; al cambiar el partido o el mercado, la elección vuelve a la primera. */
  protected cambiar(i: number, campo: 'partido' | 'mercado' | 'eleccion' | 'linea', valor: string): void {
    this.boleto.update((b) =>
      b.map((s, k) => {
        if (k !== i) return s;
        if (campo === 'partido') {
          const p = this.candidatos().find((x) => x.id === valor)!;
          const n = { ...s, partido: p.id, liga: p.liga, local: p.local.equipo, visitante: p.visitante.equipo, inicio: p.inicio };
          return { ...n, mercado: 'ganador', eleccion: 'local', linea: null };
        }
        if (campo === 'mercado') {
          const n = { ...s, mercado: valor as Mercado };
          return { ...n, eleccion: this.opcionesDe(n)[0][0], linea: valor === 'total' ? 2.5 : valor === 'handicap' ? -1.5 : null };
        }
        if (campo === 'linea') return { ...s, linea: this.numero(valor) ?? 0 };
        return { ...s, eleccion: valor };
      }),
    );
  }
  /** Si la captura no ha dejado leer un partido, se añade a mano (el primero que viene). */
  protected anadir(): void {
    const p = this.candidatos().find((x) => x.estado !== 'final') ?? this.candidatos()[0];
    if (p) this.boleto.update((b) => [...b, { partido: p.id, liga: p.liga, local: p.local.equipo, visitante: p.visitante.equipo, inicio: p.inicio, mercado: 'ganador', eleccion: 'local', linea: null }]);
  }
  protected quitar(i: number): void {
    this.boleto.update((b) => b.filter((_, k) => k !== i));
  }
  protected guardar(): void {
    if (!this.boleto().length) return;
    this.ap.guardar(this.boleto(), this.importe(), this.cuota());
    this.descartar();
  }
  protected descartar(): void {
    this.boleto.set([]);
    this.importe.set(null);
    this.cuota.set(null);
    this.lectura.set('nada');
  }
  protected numero(v: string): number | null {
    const n = Number(v.replace(',', '.'));
    return v.trim() && Number.isFinite(n) ? n : null;
  }

  // ---------------------------------------------------------------- tus apuestas
  protected readonly abiertas = computed(() => this.ap.vivas().filter((v) => !['gana', 'pierde', 'nula'].includes(v.estado)));
  protected readonly cerradas = computed(() => this.ap.vivas().filter((v) => ['gana', 'pierde', 'nula'].includes(v.estado)));
  /** Lo ganado menos lo apostado en las cerradas con importe y cuota. */
  protected readonly balance = computed(() => {
    const con = this.cerradas().filter((v) => v.a.importe && v.a.cuota);
    if (!con.length) return null;
    return Math.round(con.reduce((t, v) => t + (v.estado === 'gana' ? v.a.importe! * v.a.cuota! - v.a.importe! : v.estado === 'pierde' ? -v.a.importe! : 0), 0) * 100) / 100;
  });

  protected etiquetaPartido(p: Partido): string {
    return `${this.ap.corto(p.local.equipo)} – ${this.ap.corto(p.visitante.equipo)} · ${INFO_LIGA[p.liga].corto} · ${p.estado === 'en_juego' ? 'en juego' : `${dia(p.inicio)}, ${hora(p.inicio)}`}`;
  }
  protected euros(n: number): string {
    return n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
  }
  protected deporteDe(liga: string): string {
    return INFO_LIGA[liga as keyof typeof INFO_LIGA].deporte;
  }
}
