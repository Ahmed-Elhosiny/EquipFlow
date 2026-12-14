import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';

const AI_ROLES = ['Technician', 'Engineer', 'Manager'] as const;

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login.page').then((module) => module.LoginPage)
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((module) => module.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'work-orders' },
      {
        path: 'ask',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/ask.page').then((module) => module.AskPage)
      },
      {
        path: 'chat/:id',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/chat.page').then((module) => module.ChatPage)
      },
      {
        path: 'chat',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/chat.page').then((module) => module.ChatPage)
      },
      {
        path: 'diagnose',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/diagnose.page').then((module) => module.DiagnosePage)
      },
      {
        path: 'work-orders',
        loadComponent: () => import('./pages/work-orders.page').then((module) => module.WorkOrdersPage)
      },
      {
        path: 'machines',
        loadComponent: () => import('./pages/machines.page').then((module) => module.MachinesPage)
      },
      {
        path: 'machines/:id',
        loadComponent: () => import('./pages/machine-detail.page').then((module) => module.MachineDetailPage)
      },
      {
        path: 'work-orders/new',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/work-order-create.page').then((module) => module.WorkOrderCreatePage)
      },
      {
        path: 'work-orders/:id',
        loadComponent: () =>
          import('./pages/work-order-detail.page').then((module) => module.WorkOrderDetailPage)
      },
      {
        path: 'budget',
        loadComponent: () => import('./pages/budget.page').then((module) => module.BudgetPage)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
