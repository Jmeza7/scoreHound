import { Pipe, PipeTransform } from '@angular/core';

/**
 * Limpia la puntuación de plantilla que trae el JSON al pintarla:
 * " · " pasa a coma y la raya de rangos pasa a guion. El JSON no se toca.
 */
@Pipe({ name: 'texto' })
export class TextoPipe implements PipeTransform {
  transform(valor: string | null | undefined): string {
    if (!valor) return '';
    return valor
      .replace(/\s+·\s+/g, ', ')
      .replace(/\s*[–—]\s*/g, ' - ');
  }
}
