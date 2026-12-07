import { Routes } from '@angular/router';

import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'estoque' },
  {
    path: 'login',
    title: 'Entrar | Controle de estoque',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then(({ Login }) => Login),
  },
  {
    path: 'estoque',
    canActivateChild: [authGuard],
    children: [
      {
        path: '',
        title: 'Estoque | Controle de estoque',
        loadComponent: () => import('./features/stock/home/stock-home').then(({ StockHome }) => StockHome),
      },
      {
        path: 'produtos/novo',
        title: 'Cadastrar produto | Controle de estoque',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/stock/products/product-registration')
          .then(({ ProductRegistration }) => ProductRegistration),
      },
      {
        path: 'movimentacao',
        title: 'Registrar movimentação | Controle de estoque',
        loadComponent: () => import('./features/stock/movements/stock-movement')
          .then(({ StockMovement }) => StockMovement),
      },
      {
        path: 'movimentacao/resultado',
        title: 'Resultado da movimentação | Controle de estoque',
        loadComponent: () => import('./features/stock/movements/movement-result')
          .then(({ MovementResult }) => MovementResult),
      },
    ],
  },
  { path: '**', redirectTo: 'estoque' },
];
