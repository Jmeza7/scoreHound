import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { dia } from '../datos/formato';
import { DEPORTES, Deporte, INFO_LIGA, Partido } from '../datos/tipos';
import { AvisoDatos } from '../piezas/aviso-datos';
import { usarMomentos } from '../piezas/momentos';
import { GrupoPartidos, Partidos } from '../piezas/partidos';
import { Ranking } from '../piezas/ranking';

const NOMBRE: Record<Deporte, string> = { futbol: 'el fútbol', nba: 'la NBA', nfl: 'la NFL' };

@Component({
  selector: 'main[sh-portada]',
  host: { id: 'top' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AvisoDatos, Partidos, Ranking],
  templateUrl: './portada-page.html',
})
export class PortadaPage {
  protected readonly store = inject(DatosStore);
  protected readonly dia = dia;
  protected readonly info = INFO_LIGA;
  protected readonly deportes = (['futbol', 'nba', 'nfl'] as const).map((d) => ({ id: d, ...DEPORTES[d] }));

  constructor() {
    usarMomentos(() => this.store.carga() === 'listo');
  }

  /** El partido abierto en la ventana de la portada: el primero de los destacados. */
  protected readonly abierto = computed(() => this.store.destacados()[0]?.partido ?? null);

  /** Sus goles uno a uno, con el marcador de cada momento. */
  protected readonly pasos = computed(() => {
    const p = this.abierto();
    let l = 0;
    let v = 0;
    return (p?.goles ?? []).map((g) => {
      if (g.equipo === p!.local.equipo) l++;
      else v++;
      return { ...g, marcador: `${l}-${v}` };
    });
  });

  protected readonly grupos = computed<GrupoPartidos[]>(() =>
    (['futbol', 'nba', 'nfl'] as const).map((d) => {
      const vivos = DEPORTES[d].ligas.flatMap((l) => this.store.enJuego(l));
      const ultimos = this.store.ultimosDeporte(d);
      const partidos = [...vivos, ...ultimos.filter((p) => !vivos.some((x) => x.id === p.id))];
      const texto =
        (vivos.length ? `${vivos.length} en juego ahora. ` : '') +
        `${ultimos.length} partidos en la última jornada${d === 'futbol' ? ', con cada gol y su minuto' : d === 'nba' ? ', con el máximo anotador de cada uno' : ', con su mejor pasador'}. Primero, los que más importan.`;
      return { id: d, pestana: `Ver ${NOMBRE[d]}`, texto, partidos };
    }),
  );

  protected corto(id: string): string {
    return this.store.equipo(id)?.corto ?? '?';
  }
  protected motivo(p: Partido): string {
    const m = p.importancia?.motivos[0] ?? '';
    if (/^duelo de arriba/.test(m)) return 'Duelo de arriba';
    if (/^campanada/.test(m)) return 'Campanada';
    if (/^juega el/.test(m)) return m.replace('juega el ', '').trim() + ' en juego';
    const s = m.split(':')[0].split(' (')[0];
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}
