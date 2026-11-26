import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { DESPLAZAMIENTO, claveDia, tituloDia } from '../datos/agrupar';
import { Calendario, DiaConPartidos } from './calendario';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { dia, hora } from '../datos/formato';
import { FichaEquipo, INFO_LIGA, LigaSlug, Partido, PartidoCopa, ROLES_LOL, RolLol, campeonDe } from '../datos/tipos';
import { Corona } from './corona';

export type Pestana = 'competiciones' | 'jugadores' | 'plantilla' | 'partidos';
const PESTANAS: { id: Pestana; nombre: string }[] = [
  { id: 'competiciones', nombre: 'Competiciones' },
  { id: 'jugadores', nombre: 'Estadísticas' },
  { id: 'plantilla', nombre: 'Plantilla' },
  { id: 'partidos', nombre: 'Partidos' },
];

/**
 * La ficha de un equipo (dentro del <dialog> de la portada): dónde va en cada competición, sus mejores
 * jugadores, la plantilla y sus partidos. La ficha de ESPN se pide al abrirla (public/data/equipos).
 */
@Component({
  selector: 'sh-ficha-equipo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Calendario, Corona],
  templateUrl: './ficha-equipo.html',
})
export class FichaEquipoPieza {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  readonly id = input.required<string>();
  /** La pestaña con la que se abre (la rejilla de equipos de LoL la abre en «Plantilla»). */
  readonly inicial = input<Pestana>('competiciones');
  readonly cerrar = output<void>();

  protected readonly info = INFO_LIGA;
  /** Los títulos de la temporada pasada (la corona de la cabecera). */
  protected readonly titulos = computed(() => { const e = this.equipo(); return e ? campeonDe(e.id) : []; });
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly roles = ROLES_LOL;
  /** En LoL no hay estadísticas de jugadores: esa pestaña no sale. */
  protected readonly pestanas = computed(() => (this.equipo()?.deporte === 'lol' ? PESTANAS.filter((p) => p.id !== 'jugadores') : PESTANAS));
  protected readonly pestana = linkedSignal<Pestana>(() => this.inicial());
  /**
   * LoL, la temporada que viene: puesto a puesto, quién sigue de la plantilla de su último torneo, quién se va
   * (oficial o rumor) y quién llega (oficial o rumor, con su fuente). null si no hay ningún movimiento.
   */
  protected readonly provisional = computed(() => {
    const e = this.equipo();
    const c = e?.cambios;
    if (!e || !c || (!c.llegan.length && !c.seVan.length)) return null;
    return (Object.keys(ROLES_LOL) as RolLol[]).map((rol) => ({
      rol,
      gente: [
        ...(e.plantilla ?? [])
          .filter((j) => j.rol === rol)
          .map((j) => {
            const s = c.seVan.find((x) => x.nick === j.nick);
            return { nick: j.nick, tipo: s ? (s.estado === 'oficial' ? 'sale' : 'sale-rumor') : 'sigue', detalle: s?.otro ? `a ${s.otro}` : null, fuente: s?.fuente ?? null };
          }),
        ...c.llegan.filter((x) => x.rol === rol).map((x) => ({ nick: x.nick, tipo: x.estado === 'oficial' ? 'llega' : 'llega-rumor', detalle: x.otro ? `desde ${x.otro}` : null, fuente: x.fuente })),
      ],
    }));
  });
  protected readonly etiquetaCambio: Record<string, string> = { sigue: 'Sigue', sale: 'Se va', 'sale-rumor': 'Suena para irse', llega: 'Fichado', 'llega-rumor': 'Rumor' };
  /** LoL: titulares (los cinco puestos) y suplentes. */
  protected readonly plantillaLol = computed(() => {
    const p = this.equipo()?.plantilla ?? [];
    return { titulares: p.filter((j) => !j.suplente), suplentes: p.filter((j) => j.suplente) };
  });

  protected readonly equipo = computed(() => this.store.equipo(this.id()));
  /** La liga doméstica (de ella salen la plantilla y las cifras de la ficha). */
  protected readonly ligaDom = computed(() => this.equipo()?.ligas.find((l) => l !== 'champions') ?? null);
  protected readonly datos = computed(() => this.store.ficha(this.id()));
  protected readonly ficha = computed<FichaEquipo | null>(() => {
    const d = this.datos();
    return d && d !== 'cargando' ? d : null;
  });
  protected readonly posiciones = computed(() => this.store.posiciones(this.id()));
  /**
   * Sus partidos: los de la ventana del sync (todas sus competiciones, con el directo al día) y, de su ficha, toda la
   * temporada de liga, para poder ir hacia atrás hasta el primer partido. Si un partido está en los dos, manda el de la ventana.
   */
  protected readonly suyos = computed(() => {
    const id = this.id();
    const ventana = this.store.todos().filter((p) => p.local.equipo === id || p.visitante.equipo === id);
    const vistos = new Set(ventana.map((p) => p.id));
    return [...ventana, ...(this.ficha()?.partidos ?? []).filter((p) => !vistos.has(p.id))];
  });
  protected readonly recientes = computed(() => this.suyos().filter((p) => p.estado === 'final').sort((a, b) => b.inicio.localeCompare(a.inicio)).slice(0, 6));
  protected readonly siguientes = computed(() => this.suyos().filter((p) => p.estado === 'programado').sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 5));
  // ---------------------------------------------------------------- su calendario
  protected readonly desplazamiento = computed(() => DESPLAZAMIENTO[this.equipo()?.deporte ?? 'futbol']);
  private readonly porDia = computed(() => {
    const dep = this.equipo()?.deporte ?? 'futbol';
    const m = new Map<string, Partido[]>();
    for (const p of [...this.suyos()].sort((a, b) => a.inicio.localeCompare(b.inicio))) {
      const k = claveDia(p, dep);
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  });
  protected readonly diasCalendario = computed<DiaConPartidos[]>(() => [...this.porDia()].map(([clave, ps]) => ({ clave, n: ps.length, vivo: ps.some((p) => p.estado === 'en_juego'), r: ps.filter((p) => p.estado === 'final').map((p) => this.resultado(p)).at(-1) })));
  /** Primero, su próximo partido; si no tiene, el último que jugó. */
  protected readonly diaElegido = linkedSignal<string, string | null>({
    source: () => this.id(),
    computation: () => {
      const dep = this.equipo()?.deporte ?? 'futbol';
      const p = this.siguientes()[0] ?? this.recientes()[0];
      return p ? claveDia(p, dep) : null;
    },
  });
  /** Lo que le queda por jugar (con lo que está en juego), en orden: «Ver todos los que quedan». */
  protected readonly pendientes = computed(() => this.suyos().filter((p) => p.estado === 'programado' || p.estado === 'en_juego').sort((a, b) => a.inicio.localeCompare(b.inicio)));
  protected readonly verTodos = linkedSignal({ source: () => this.id(), computation: () => false });
  /** Lo ya jugado, lo último arriba. */
  protected readonly jugados = computed(() => this.suyos().filter((p) => p.estado === 'final').sort((a, b) => b.inicio.localeCompare(a.inicio)));
  /** «Ver todos»: lo que queda o lo jugado, y sus pestañas por competición (con cuántos partidos). */
  protected readonly lado = linkedSignal<string, 'quedan' | 'jugados'>({ source: () => this.id(), computation: () => 'quedan' });
  protected readonly listaTodos = computed(() => (this.lado() === 'quedan' ? this.pendientes() : this.jugados()));
  protected readonly competiciones = computed(() => {
    const n = new Map<LigaSlug, number>();
    for (const p of this.listaTodos()) n.set(p.liga, (n.get(p.liga) ?? 0) + 1);
    return [...n].map(([liga, c]) => ({ liga, n: c })).sort((a, b) => b.n - a.n);
  });
  protected readonly comp = linkedSignal<string, LigaSlug | 'todas'>({ source: () => this.id(), computation: () => 'todas' });
  /** La competición elegida, si existe en la lista que se ve (al pasar a «Jugados» puede no estar). */
  protected readonly compVista = computed(() => (this.competiciones().some((c) => c.liga === this.comp()) ? this.comp() : 'todas'));
  protected readonly listaVista = computed(() => (this.compVista() === 'todas' ? this.listaTodos() : this.listaTodos().filter((p) => p.liga === this.compVista())));
  protected readonly tituloTodos = computed(() => {
    const n = this.listaVista().length;
    const c = this.compVista();
    const de = c === 'todas' ? '' : ` de ${INFO_LIGA[c].nombre}`;
    if (this.lado() === 'jugados') return `${n === 1 ? 'Ha jugado 1 partido' : `Ha jugado ${n} partidos`}${de}`;
    return `${n === 1 ? 'Le queda 1 partido' : `Le quedan ${n} partidos`}${de}`;
  });
  protected readonly partidosDelDia = computed(() => {
    const d = this.diaElegido();
    return (d ? this.porDia().get(d) : null) ?? [];
  });
  /**
   * «Jornada 13» o «Semana 12» de cada partido. NFL: la semana de ESPN. Fútbol: ESPN no da el número, así que se cuenta
   * su orden en la temporada de liga entera de la ficha (sin aplazados ni cancelados); las copas, sin número.
   */
  protected readonly jornadas = computed(() => {
    const m = new Map<string, string>();
    const ps = [...this.suyos()].sort((a, b) => a.inicio.localeCompare(b.inicio));
    if (this.equipo()?.deporte === 'nfl') {
      for (const p of ps) if (p.jornada !== null) m.set(p.id, `Semana ${p.jornada}`);
      return m;
    }
    if (this.equipo()?.deporte !== 'futbol') return m;
    const conTemporada = new Set((this.ficha()?.partidos ?? []).map((p) => p.liga));
    const n = new Map<string, number>();
    for (const p of ps) {
      if (!conTemporada.has(p.liga) || p.estado === 'aplazado' || p.estado === 'cancelado') continue;
      n.set(p.liga, (n.get(p.liga) ?? 0) + 1);
      m.set(p.id, `Jornada ${n.get(p.liga)}`);
    }
    return m;
  });
  protected tituloDia(k: string): string {
    return tituloDia(k, this.equipo()?.deporte ?? 'futbol');
  }

  /** La plantilla por líneas, en el orden en que llegan (porteros, defensas… / ataque, defensa…). */
  protected readonly lineas = computed(() => {
    const m = new Map<string, FichaEquipo['plantilla']>();
    for (const j of this.ficha()?.plantilla ?? []) m.set(j.grupo, [...(m.get(j.grupo) ?? []), j]);
    return [...m].map(([nombre, jugadores]) => ({ nombre, jugadores }));
  });

  protected elegir(p: Pestana): void {
    this.pestana.set(p);
  }
  protected teclas(e: KeyboardEvent): void {
    const ps = this.pestanas();
    const i = ps.findIndex((p) => p.id === this.pestana());
    const j = e.key === 'ArrowRight' ? (i + 1) % ps.length : e.key === 'ArrowLeft' ? (i - 1 + ps.length) % ps.length : -1;
    if (j < 0) return;
    e.preventDefault();
    this.pestana.set(ps[j].id);
    queueMicrotask(() => (e.currentTarget as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }

  // ---------------------------------------------------------------- textos
  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected resultado(p: Partido): 'v' | 'e' | 'd' {
    const yo = p.local.equipo === this.id() ? p.local.marcador : p.visitante.marcador;
    const el = p.local.equipo === this.id() ? p.visitante.marcador : p.local.marcador;
    return (yo ?? 0) > (el ?? 0) ? 'v' : (yo ?? 0) < (el ?? 0) ? 'd' : 'e';
  }
  /** Lo que cuenta de una fila: puntos en fútbol, victorias y derrotas en NBA y NFL. */
  protected cifras(valores: Record<string, string | number>): string {
    if (valores['pts'] !== undefined) return `${valores['pts']} puntos, ${valores['pj'] ?? '?'} jugados`;
    // LoL: series ganadas y perdidas, y las partidas.
    if (valores['pg'] !== undefined) return `${valores['v']}-${valores['d']} en series, ${valores['pg']}-${valores['pp']} en partidas`;
    const e = valores['e'] ? `-${valores['e']}` : '';
    return `${valores['v']}-${valores['d']}${e} (${valores['pct']})`;
  }
  protected estadoCopa(c: FichaEquipo['copas'][number]): string {
    const jugados = c.partidos.filter((p) => p.terminado);
    const ult = jugados.at(-1);
    const sig = c.partidos.find((p) => !p.terminado);
    if (c.estado === 'campeon') return 'Campeón';
    if (c.estado === 'eliminado') return `Eliminado${ult?.ronda ? ` en ${this.minus(ult.ronda)}` : ''}`;
    if (sig) return `Sigue vivo: ${sig.ronda ? this.minus(sig.ronda) + ' ' : ''}contra ${sig.rival}, ${dia(sig.fecha)}`;
    if (ult) return `Pasó ${ult.ronda ? this.minus(ult.ronda) : 'su último partido'}`;
    return 'Aún no ha jugado esta temporada';
  }
  protected marcadorCopa(p: PartidoCopa): string {
    if (!p.terminado || !p.marcador) return `${dia(p.fecha)}, ${hora(p.fecha)}`;
    const pen = p.penaltis === 'gana' ? ', gana en los penaltis' : p.penaltis === 'pierde' ? ', pierde en los penaltis' : p.penaltis ? ', penaltis' : '';
    return `${p.marcador[0]}-${p.marcador[1]}${pen}`;
  }
  private minus(t: string): string {
    return t.charAt(0).toLowerCase() + t.slice(1);
  }
}
