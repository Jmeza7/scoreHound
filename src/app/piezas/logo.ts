import { ChangeDetectionStrategy, Component } from '@angular/core';

/** El logotipo de scoreHound: el lobo que asoma con los ojos encendidos (public/img/logo). */
@Component({
  selector: 'sh-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<picture>
    <source srcset="img/logo/scorehound-480.webp" type="image/webp" />
    <img class="logo-img" src="img/logo/scorehound-480.png" alt="scoreHound" width="480" height="207" />
  </picture>`,
})
export class Logo {}
