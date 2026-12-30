import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'home',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/dashboard/dashboard').then((m) => m.Dashboard),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
  },
  {
    path: 'accounts',
    canActivate: [authGuard],
    loadComponent: () => import('./features/accounts/list/list').then((m) => m.List),
  },
  {
    path: 'accounts/create',
    canActivate: [authGuard],
    loadComponent: () => import('./features/accounts/create/create').then((m) => m.Create),
  },
  {
    path: 'accounts/:numeroCuenta',
    canActivate: [authGuard],
    loadComponent: () => import('./features/accounts/detail/detail').then((m) => m.Detail),
  },
  {
    path: 'transactions',
    canActivate: [authGuard],
    loadComponent: () => import('./features/transactions/list/list').then((m) => m.List),
  },
  {
    path: 'transactions/transfer',
    canActivate: [authGuard],
    loadComponent: () => import('./features/transactions/transfer/transfer').then((m) => m.Transfer),
  },
  {
    path: 'transactions/:id',
    canActivate: [authGuard],
    loadComponent: () => import('./features/transactions/detail/detail').then((m) => m.Detail),
  },
  { path: '**', redirectTo: 'home' },
];
