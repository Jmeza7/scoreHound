import { Injectable, signal } from '@angular/core';

const ALMACEN = 'sh-intro-vista';

/**
 * El inicio tipo videojuego: «intro» es la secuencia completa (ojos, logo, la tragaperras de ligas y las
 * cartas); «menu» va directo a las cartas. La intro sale una vez por sesión, al entrar en la portada sin
 * parámetros; el menú, cada vez que se pulsa el logo de la barra.
 */
@Injectable({ providedIn: 'root' })
export class InicioJuegoService {
  readonly modo = signal<'intro' | 'menu' | null>(null);

  /** Primera visita de la sesión a la portada pelada: con intro. Un enlace con ?d= o ?equipo= entra directo. */
  alEntrar(url: string): void {
    const [ruta, query = ''] = url.split('?');
    if (ruta !== '/' || query.replace(/#.*/, '') !== '') return;
    if (leer()) return;
    guardar();
    this.modo.set('intro');
  }

  abrirMenu(): void {
    this.modo.set('menu');
  }

  cerrar(): void {
    guardar();
    this.modo.set(null);
  }
}

function leer(): boolean {
  try {
    return sessionStorage.getItem(ALMACEN) === 'si';
  } catch {
    return false;
  }
}

function guardar(): void {
  try {
    sessionStorage.setItem(ALMACEN, 'si');
  } catch {
    /* sin almacenamiento: la intro saldrá en cada carga, que tampoco es grave */
  }
}
