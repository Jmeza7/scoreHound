import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'scoreHound: resultados de fútbol, NBA y NFL', loadComponent: () => import('./inicio/inicio-page').then((m) => m.InicioPage) },
  // Las antiguas secciones de deporte llevan a la portada con ese deporte.
  ...(['futbol', 'nba', 'nfl'] as const).map((d) => ({ path: d, redirectTo: `/?d=${d}` })),
  { path: 'fantasy', title: 'scoreHound: fantasy', loadComponent: () => import('./fantasy/fantasy-page').then((m) => m.FantasyPage) },
  { path: 'equipos', redirectTo: '' },
  { path: 'creditos', title: 'scoreHound: créditos', loadComponent: () => import('./creditos/creditos-page').then((m) => m.CreditosPage) },
  { path: '**', redirectTo: '' },
];
