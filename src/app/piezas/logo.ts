import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';

/** El logotipo: las dos «o» de scoreHound son los ojos del sabueso. */
@Component({
  selector: 'sh-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  template: `<span class="sr-only">scoreHound</span><span class="logo-ojos" aria-hidden="true">sc<ng-container *ngTemplateOutlet="ojo" />reH<ng-container *ngTemplateOutlet="ojo" />und</span>
    <ng-template #ojo><svg class="ojo" viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="41" ry="45" fill="none" stroke="currentColor" stroke-width="10" /><circle cx="50" cy="50" r="24" fill="#f2b33d" /><circle cx="50" cy="50" r="10" fill="#0a0a09" /><circle cx="57" cy="42" r="4" fill="#fff8e6" /></svg></ng-template>`,
})
export class Logo {}
