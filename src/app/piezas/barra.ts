import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { DatosStore } from '../datos/datos.store';
import { InicioJuegoService } from '../datos/inicio-juego.service';
import { FavoritosService } from '../datos/favoritos.service';
import { Reloj, haceCuanto } from '../datos/formato';
import { DEPORTES, Deporte, INFO_LIGA } from '../datos/tipos';
import { BotonSonido } from './boton-sonido';
import { Logo } from './logo';

const plano = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * La barra de scoreHound, la misma en todas las páginas: el logotipo, los tres deportes, cuándo se
 * actualizó, Fantasy, Apuestas (bloqueada: dice «Próximamente»), el sonido y el buscador de equipos. En la portada los deportes cambian el tablero;
 * fuera de ella llevan a la portada con ese deporte (?d=). El buscador abre la ficha del equipo en la
 * portada (?equipo=).
 */
@Component({
  selector: 'sh-barra',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive, Logo, BotonSonido],
  template: `
    <header class="barra">
      <a class="barra__logo" routerLink="/" [queryParams]="{}" aria-label="scoreHound: elegir deporte" (click)="$event.preventDefault(); juego.abrirMenu()"><sh-logo /></a>
      <div class="barra__deportes" role="tablist" aria-label="Deporte" (keydown)="teclas($event)">
        @for (d of deportes; track d.id) {
          <button type="button" role="tab" class="pest" [attr.aria-selected]="d.id === deporte()" [tabIndex]="d.id === (deporte() ?? 'futbol') ? 0 : -1" [attr.aria-controls]="enPortada() ? 'tablero' : null" (click)="ir(d.id)">{{ d.nombre }}</button>
        }
      </div>
      <div class="barra__fin">
        <span class="barra__estado" role="status">{{ store.carga() === 'error' ? 'Sin conexión con los datos' : actualizado() }}</span>
        <a class="barra__fantasy barra__hoy" routerLink="/hoy" routerLinkActive="es-activa" #hoy="routerLinkActive" [attr.aria-current]="hoy.isActive ? 'page' : null" aria-label="Hoy: todo lo que se juega hoy">
          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12" rx="2.5" /><path d="M3 8.5h14M7 2.5v4M13 2.5v4" /></svg><span>Hoy</span>
          @if (store.enJuego().length) { <i class="barra__vivo" aria-hidden="true"></i> }
        </a>
        <a class="barra__fantasy" routerLink="/fantasy" routerLinkActive="es-activa" #fx="routerLinkActive" [attr.aria-current]="fx.isActive ? 'page' : null" aria-label="Fantasy">
          <img src="img/sleeper/robot.png" alt="" /><span>Fantasy</span>
        </a>
        <button type="button" class="barra__fantasy barra__apuestas" aria-disabled="true" aria-label="Apuestas: próximamente" (click)="avisarPronto()">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.5v15M14 5.5c-.6-1-2-1.7-4-1.7-2.4 0-4 1.1-4 2.9 0 4 8 2.3 8 6.4 0 1.8-1.7 3-4 3-2.1 0-3.6-.8-4.2-2" /></svg>
          @if (pronto()) { <b class="barra__pronto" role="status">Próximamente</b> }
        </button>
        <sh-boton-sonido />
        <button type="button" class="barra__buscar" aria-label="Buscar un equipo" (click)="abrirBuscador()">
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4 4" /></svg>
        </button>
      </div>
    </header>

    <dialog #buscador class="buscador" aria-labelledby="buscador-h" (click)="clicFondo($event)" (close)="texto.set('')">
      <div class="buscador__hoja">
        <div class="buscador__cab">
          <h2 id="buscador-h">Buscar un equipo</h2>
          <button type="button" class="ficha__cerrar" aria-label="Cerrar" (click)="cerrarBuscador()"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></button>
        </div>
        <label class="sr-only" for="buscador-q">Nombre del equipo</label>
        <input #campo id="buscador-q" class="buscador__campo" type="search" autocomplete="off" spellcheck="false" placeholder="Barça, Lakers, Chiefs…" [value]="texto()" (input)="texto.set($any($event.target).value)" (keydown.enter)="primero()" />
        <ul class="buscador__lista" role="list">
          @for (e of resultados(); track e.id) {
            <li>
              <button type="button" class="buscador__eq" (click)="abrirEquipo(e.id)">
                @if (e.escudo) { <img [src]="e.escudo" alt="" /> } @else { <span class="buscador__hueco"></span> }
                <span><b>{{ e.nombre }}</b><small>{{ ligas(e.ligas) }}</small></span>
                @if (fav.es(e.id)) { <span class="buscador__fav" aria-label="Favorito">★</span> }
              </button>
            </li>
          } @empty {
            <li class="vacio">{{ texto().trim() ? 'Ningún equipo se llama así.' : 'Escribe el nombre de un equipo.' }}</li>
          }
        </ul>
      </div>
    </dialog>
  `,
})
export class Barra {
  protected readonly store = inject(DatosStore);
  protected readonly juego = inject(InicioJuegoService);
  protected readonly fav = inject(FavoritosService);
  private readonly router = inject(Router);
  private readonly reloj = inject(Reloj);
  /** El deporte que se está viendo (null fuera de los deportes, como en Fantasy). */
  readonly deporte = input<Deporte | null>(null);
  /** En la portada, elegir deporte cambia el tablero sin navegar. */
  readonly enPortada = input(false);
  readonly elegir = output<Deporte>();

  protected readonly deportes = (['futbol', 'nba', 'nfl', 'lol'] as const).map((id) => ({ id, nombre: DEPORTES[id].nombre }));
  protected readonly actualizado = computed(() => {
    const en = this.store.actualizadoEn();
    return en ? `Actualizado ${haceCuanto(en, this.reloj.ahora())}` : '';
  });

  protected readonly pronto = signal(false);
  private plazo = 0;
  protected avisarPronto(): void {
    this.pronto.set(true);
    clearTimeout(this.plazo);
    this.plazo = window.setTimeout(() => this.pronto.set(false), 2000);
  }

  protected ir(d: Deporte): void {
    if (this.enPortada()) this.elegir.emit(d);
    else void this.router.navigate(['/'], { queryParams: { d } });
  }
  protected teclas(e: KeyboardEvent): void {
    const ids = this.deportes.map((d) => d.id);
    const i = ids.indexOf(this.deporte() ?? 'futbol');
    const j = e.key === 'ArrowRight' ? (i + 1) % ids.length : e.key === 'ArrowLeft' ? (i - 1 + ids.length) % ids.length : -1;
    if (j < 0) return;
    e.preventDefault();
    this.ir(ids[j]);
    const lista = e.currentTarget as HTMLElement;
    queueMicrotask(() => lista.querySelectorAll<HTMLElement>('[role=tab]')[j]?.focus());
  }

  // ---------------------------------------------------------------- el buscador
  private readonly buscador = viewChild.required<ElementRef<HTMLDialogElement>>('buscador');
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  protected readonly texto = signal('');
  /** Por nombre, nombre corto o abreviatura, sin tildes; los favoritos primero. */
  protected readonly resultados = computed(() => {
    const q = plano(this.texto().trim());
    const todos = this.store.listaEquipos();
    const lista = q ? todos.filter((e) => [e.nombre, e.corto, e.abrev].some((n) => n && plano(n).includes(q))) : todos.filter((e) => this.fav.es(e.id));
    return [...lista].sort((a, b) => Number(this.fav.es(b.id)) - Number(this.fav.es(a.id)) || a.nombre.localeCompare(b.nombre, 'es')).slice(0, 30);
  });
  protected ligas(l: readonly string[]): string {
    return l.map((x) => INFO_LIGA[x as keyof typeof INFO_LIGA]?.nombre ?? x).join(' · ');
  }
  protected abrirBuscador(): void {
    this.buscador().nativeElement.showModal();
    queueMicrotask(() => this.campo().nativeElement.focus());
  }
  protected cerrarBuscador(): void {
    this.buscador().nativeElement.close();
  }
  protected clicFondo(e: MouseEvent): void {
    if (e.target === this.buscador().nativeElement) this.cerrarBuscador();
  }
  protected primero(): void {
    const e = this.resultados()[0];
    if (e) this.abrirEquipo(e.id);
  }
  protected abrirEquipo(id: string): void {
    this.cerrarBuscador();
    void this.router.navigate(['/'], { queryParams: { equipo: id } });
  }
}
