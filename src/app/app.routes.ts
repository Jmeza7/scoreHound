import { Routes } from '@angular/router';
import { SLUGS } from './data/models';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./hoy/hoy-page').then((m) => m.HoyPage) },
  ...SLUGS.map((slug) => ({
    path: slug,
    data: { liga: slug },
    loadComponent: () => import('./liga/liga-page').then((m) => m.LigaPage),
  })),
  { path: '**', redirectTo: '' },
];
