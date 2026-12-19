import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./host/host-page').then((module) => module.HostPage),
  },
  {
    path: 'table/:tableId',
    loadComponent: () => import('./table/table-page').then((module) => module.TablePage),
  },
  { path: '**', redirectTo: '' },
];
