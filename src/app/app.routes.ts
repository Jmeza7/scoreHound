import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'ScoreHound', loadComponent: () => import('./inicio/inicio-page').then((m) => m.InicioPage) },
  // Las antiguas secciones de deporte llevan a la portada con ese deporte.
  ...(['futbol', 'nba', 'nfl'] as const).map((d) => ({ path: d, redirectTo: `/?d=${d}` })),
  { path: 'hoy', title: 'ScoreHound', loadComponent: () => import('./hoy/hoy-page').then((m) => m.HoyPage) },
  { path: 'fantasy', title: 'ScoreHound', loadComponent: () => import('./fantasy/fantasy-page').then((m) => m.FantasyPage) },
  // Apuestas, bloqueada hasta decidir cómo leer la foto del boleto (en la barra sale «Próximamente»).
  { path: 'apuestas', redirectTo: '' },
  { path: 'lol', redirectTo: '/?d=lol' },
  { path: 'equipos', redirectTo: '' },
  { path: 'creditos', title: 'ScoreHound', loadComponent: () => import('./creditos/creditos-page').then((m) => m.CreditosPage) },
  { path: '**', redirectTo: '' },
];
