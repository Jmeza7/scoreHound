import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatosStore } from '../datos/datos.store';
import { FavoritosService } from '../datos/favoritos.service';
import { dia, hora } from '../datos/formato';
import { Equipo, INFO_LIGA, Partido } from '../datos/tipos';

/** Quita tildes y mayúsculas para buscar «atletico» y encontrar «Atlético de Madrid». */
const plano = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

@Component({
  selector: 'main[sh-equipos]',
  host: { id: 'top' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './equipos-page.html',
})
export class EquiposPage {
  protected readonly store = inject(DatosStore);
  protected readonly fav = inject(FavoritosService);
  protected readonly info = INFO_LIGA;
  protected readonly dia = dia;
  protected readonly hora = hora;
  protected readonly texto = signal('');
  protected readonly elegido = signal<string | null>(null);

  private readonly todos = computed<Equipo[]>(() => {
    const ids = new Set(this.store.todos().flatMap((p) => [p.local.equipo, p.visitante.equipo]));
    return [...ids].map((id) => this.store.equipo(id)).filter((e): e is Equipo => !!e).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });

  protected readonly favoritos = computed(() => this.todos().filter((e) => this.fav.ids().has(e.id)));

  protected readonly encontrados = computed(() => {
    const q = plano(this.texto().trim());
    if (q.length < 2) return [];
    return this.todos().filter((e) => plano(`${e.nombre} ${e.corto} ${e.abrev}`).includes(q)).slice(0, 12);
  });

  protected readonly equipo = computed(() => this.store.equipo(this.elegido()));
  protected readonly recientes = computed(() => this.partidos('final').slice(-5).reverse());
  protected readonly siguientes = computed(() => this.partidos('programado').slice(0, 5));

  private partidos(estado: 'final' | 'programado'): Partido[] {
    const id = this.elegido();
    if (!id) return [];
    return this.store
      .todos()
      .filter((p) => p.estado === estado && (p.local.equipo === id || p.visitante.equipo === id))
      .sort((a, b) => a.inicio.localeCompare(b.inicio));
  }

  protected nombre(id: string): string {
    return this.store.equipo(id)?.nombre ?? '?';
  }
  protected ligas(e: Equipo): string {
    return e.ligas.map((l) => INFO_LIGA[l]?.nombre ?? l).join(', ');
  }
  protected elegir(e: Equipo): void {
    this.elegido.set(e.id);
    this.texto.set('');
  }
}
