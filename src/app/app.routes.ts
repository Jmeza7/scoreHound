import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'scoreHound: resultados de fútbol, NBA y NFL', loadComponent: () => import('./inicio/inicio-page').then((m) => m.InicioPage) },
  ...(['futbol', 'nba', 'nfl'] as const).map((deporte) => ({
    path: deporte,
    data: { deporte },
    title: `scoreHound: ${deporte === 'futbol' ? 'fútbol' : deporte.toUpperCase()}`,
    loadComponent: () => import('./deporte/deporte-page').then((m) => m.DeportePage),
  })),
  { path: 'fantasy', title: 'scoreHound: fantasy', loadComponent: () => import('./fantasy/fantasy-page').then((m) => m.FantasyPage) },
  { path: 'equipos', title: 'scoreHound: equipos y favoritos', loadComponent: () => import('./equipos/equipos-page').then((m) => m.EquiposPage) },
  { path: 'creditos', title: 'scoreHound: créditos', loadComponent: () => import('./creditos/creditos-page').then((m) => m.CreditosPage) },
  { path: '**', redirectTo: '' },
];
