import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';

const AI_ROLES = ['Technician', 'Engineer', 'Supervisor'] as const;
const DIAGNOSE_ROLES = ['Technician', 'Engineer'] as const;
const DECISION_ROLES = ['Engineer'] as const;
const ACCOUNT_ROLES = ['Manager'] as const;
const WORK_ORDER_ROLES = ['Technician', 'Engineer'] as const;
const FLEET_ROLES = ['Supervisor'] as const;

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
      // Diagnosis is the front of the app: the AI work is what the product is for.
      { path: '', pathMatch: 'full', redirectTo: 'diagnose' },
      {
        path: 'diagnose',
        canActivate: [roleGuard([...DIAGNOSE_ROLES])],
        loadComponent: () => import('./pages/diagnose.page').then((module) => module.DiagnosePage)
      },
      {
        path: 'ask',
        canActivate: [roleGuard([...AI_ROLES])],
        loadComponent: () => import('./pages/ask.page').then((module) => module.AskPage)
      },
      {
        path: 'machines',
        loadComponent: () => import('./pages/machines.page').then((module) => module.MachinesPage)
      },
      {
        path: 'documents',
        loadComponent: () => import('./pages/documents.page').then((module) => module.DocumentsPage)
      },
      {
        path: 'budget',
        loadComponent: () => import('./pages/budget.page').then((module) => module.BudgetPage)
      },
      {
        path: 'accounts',
        canActivate: [roleGuard([...ACCOUNT_ROLES])],
        loadComponent: () => import('./pages/accounts.page').then((module) => module.AccountsPage)
      },
      {
        path: 'work-orders/new',
        canActivate: [roleGuard([...WORK_ORDER_ROLES])],
        loadComponent: () => import('./pages/work-order-create.page').then((module) => module.WorkOrderCreatePage)
      },
      {
        path: 'machines/:id',
        loadComponent: () =>
          import('./pages/machine-detail.page').then((module) => module.MachineDetailPage)
      },
      {
        path: 'fleet',
        canActivate: [roleGuard([...FLEET_ROLES])],
        data: { mode: 'fleet' },
        loadComponent: () => import('./pages/fleet.page').then((module) => module.FleetPage)
      },
      {
        path: 'decisions',
        canActivate: [roleGuard([...DECISION_ROLES])],
        data: { mode: 'decisions' },
        loadComponent: () => import('./pages/fleet.page').then((module) => module.FleetPage)
      },
      {
        path: 'work-orders',
        loadComponent: () => import('./pages/work-orders.page').then((module) => module.WorkOrdersPage)
      },
      {
        path: 'work-orders/:id',
        loadComponent: () =>
          import('./pages/work-order-detail.page').then((module) => module.WorkOrderDetailPage)
      }
    ]
  },
  { path: '**', redirectTo: '' }
];
