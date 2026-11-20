import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** La corona dorada (la luz de los ojos) del campeón de la temporada pasada; el título va en el tooltip y para lectores. */
@Component({
  selector: 'sh-corona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'corona', role: 'img', '[attr.aria-label]': 'titulo()', '[attr.title]': 'titulo()' },
  template: `<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 13 1 4l5 4 4-7 4 7 5-4-1 9z" /><path d="M2.5 14.5h15" /></svg>`,
})
export class Corona {
  readonly titulo = input.required<string>();
}
