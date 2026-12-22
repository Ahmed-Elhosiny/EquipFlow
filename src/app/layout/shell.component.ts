import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';

interface NavItem {
  path: string;
  label: string;
  hint: string;
  icon: string;
  /** A count worth interrupting for, such as work orders waiting on this person. */
  badge?: number;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen">
      <!-- Sidebar -->
      <aside
        class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-800/80 bg-slate-950/70 px-4 py-6 backdrop-blur md:flex"
      >
        <a routerLink="/" class="flex items-center gap-3 px-2">
          <span
            class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" class="h-5 w-5">
              <path d="M13.6 2 5 13.4h5.3L9.2 22l8.6-11.4h-5.3L13.6 2Z" />
            </svg>
          </span>
          <span class="leading-tight">
            <span class="block text-sm font-semibold tracking-tight text-slate-50">EquipFlow</span>
            <span class="block whitespace-nowrap text-[10px] uppercase tracking-[0.13em] text-slate-500">Maintenance copilot</span>
          </span>
        </a>

        <nav class="mt-8 flex flex-col gap-1">
          @for (item of navItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="border-amber-400/40 bg-amber-400/10 text-amber-100"
              [routerLinkActiveOptions]="{ exact: item.path === '/work-orders' }"
              class="group flex items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 text-slate-400 transition hover:bg-slate-900/70 hover:text-slate-100"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="mt-0.5 h-[18px] w-[18px] shrink-0"
              >
                <path [attr.d]="item.icon" />
              </svg>
              <span class="leading-tight">
                <span class="flex items-center gap-1.5 text-[13px] font-medium">
                  {{ item.label }}
                  @if (item.badge) {
                    <span class="rounded-full bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">{{ item.badge }}</span>
                  }
                </span>
                <span class="block text-[11px] text-slate-500 group-hover:text-slate-400">{{ item.hint }}</span>
              </span>
            </a>
          }
        </nav>

        <div class="mt-auto space-y-3">
          <div class="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2.5">
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold uppercase text-slate-300"
            >
              {{ initials() }}
            </span>
            <div class="min-w-0 leading-tight">
              <p class="truncate text-[13px] font-medium text-slate-100">{{ auth.username() || 'signed in' }}</p>
              <p class="text-[11px] text-slate-500">{{ auth.role() ?? 'unknown role' }}</p>
            </div>
            <button
              type="button"
              (click)="auth.signOut()"
              class="ml-auto rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200"
              title="Sign out"
              aria-label="Sign out"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="h-4 w-4">
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h9" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      <!-- Main column -->
      <div class="md:pl-64">
        <header
          class="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-slate-800/80 bg-slate-950/80 px-5 backdrop-blur sm:px-8"
        >
          <div class="md:hidden">
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-slate-950">
              <svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4">
                <path d="M13.6 2 5 13.4h5.3L9.2 22l8.6-11.4h-5.3L13.6 2Z" />
              </svg>
            </span>
          </div>
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-slate-200">{{ pageTitle() }}</p>
            <p class="truncate text-[11px] text-slate-500">{{ pageHint() }}</p>
          </div>
          <div class="ml-auto flex items-center gap-2">
            <span class="rounded-full border border-slate-700/70 bg-slate-900/60 px-3 py-1.5 text-[11px] font-medium text-slate-300">
              {{ auth.role() ?? '—' }}
            </span>
          </div>
        </header>

        <!-- Compact nav for narrow screens -->
        <nav class="flex gap-1 overflow-x-auto border-b border-slate-800/80 px-4 py-2 md:hidden">
          @for (item of navItems(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="border-amber-400/50 bg-amber-400/10 text-amber-100"
              class="whitespace-nowrap rounded-lg border border-transparent px-2.5 py-1 text-xs text-slate-400"
            >
              {{ item.label }}@if (item.badge) {<span class="ml-1 font-mono text-[10px] text-amber-200">{{ item.badge }}</span>}
            </a>
          }
          <button
            type="button"
            (click)="auth.signOut()"
            class="ml-auto whitespace-nowrap rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
          >
            Sign out
          </button>
        </nav>

        <main class="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
          <router-outlet />
        </main>
      </div>
    </div>
  `
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly url = signal(this.router.url);

  /** How many orders are waiting on this person, so the queue cannot be missed from any page. */
  readonly pendingCount = signal(0);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((event) => this.url.set(event.urlAfterRedirects));

    // The badge counts the caller's own queue, which the API routes: an Engineer's own submission
    // waits on a Supervisor and is not in his count, and a Supervisor does not count what waits on
    // an Engineer. A badge that counts something you cannot act on is worse than no badge.
    if (this.auth.canDecideWorkOrders()) {
      this.api
        .pendingApprovals()
        .pipe(takeUntilDestroyed())
        .subscribe({
          next: (orders) => this.pendingCount.set(orders.length),
          error: () => this.pendingCount.set(0)
        });
    }
  }

  readonly initials = computed(() => (this.auth.username() || '?').slice(0, 2).toUpperCase());

  /** The AI surfaces come first: diagnosis is the product, the rest supports it. */
  readonly navItems = computed<NavItem[]>(() => {
    const items: NavItem[] = [];

    if (this.auth.canDiagnose()) {
      items.push({
        path: '/diagnose',
        label: 'Diagnose',
        hint: 'Three agents draft the fix',
        icon: 'M12 3v2.5M12 18.5V21M4.6 7.2l2.1 1.2M17.3 15.6l2.1 1.2M4.6 16.8l2.1-1.2M17.3 8.4l2.1-1.2M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z'
      });
    }

    if (this.auth.canUseAi()) {
      items.push({
        path: '/ask',
        label: 'Ask the manuals',
        hint: 'Answers quoted from the manuals',
        icon: 'M10.5 4a6.5 6.5 0 1 0 4.06 11.58l4.23 4.23 1.41-1.41-4.23-4.23A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z'
      });
    }

    if (this.auth.canDiagnose() || this.auth.canRunCrew()) {
      items.push({
        path: '/work-orders',
        label: 'Work orders',
        hint: this.auth.canDecideWorkOrders() ? 'Your queue, and every line' : 'Every order on the plant',
        badge: this.pendingCount(),
        icon: 'M7 3h7l4 4v14H7V3Zm7 1.5V8h3.5M9.5 12h6M9.5 15.5h6M9.5 8.5h2'
      });
    }

    items.push({
      path: '/machines',
      label: 'Machines',
      hint: 'Every machine, and the ones waiting for a manual',
      icon: 'M4 17h16M6 17V9l6-4 6 4v8M10 17v-4h4v4'
    });

    items.push({
      path: '/documents',
      label: 'Manuals',
      hint: 'The corpus the AI answers from',
      icon: 'M6 3h9l4 4v14H6V3Zm9 1.5V8h3.5M9 12h6M9 15.5h4'
    });

    items.push({
      path: '/budget',
      label: this.auth.isManager() ? 'Allowance' : 'Your allowance',
      hint: this.auth.isManager() ? 'What the crew has, and what they have asked for' : 'What the AI has cost and what is left',
      icon: 'M4 7h16v10H4V7Zm0 4h16M8 15h3'
    });

    if (this.auth.isManager()) {
      items.push({
        path: '/accounts',
        label: 'Accounts',
        hint: 'Create logins for the crew',
        icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0M18.5 6.5v5M16 9h5'
      });
    }

    return items;
  });

  readonly pageTitle = computed(() => {
    const url = this.url();
    if (url.startsWith('/ask')) return 'Ask the manuals';
    if (url.startsWith('/diagnose')) return 'Diagnose a fault';
    if (url.startsWith('/machines')) return 'Machines';
    if (url.startsWith('/work-orders/new')) return 'New work order';
    if (url.startsWith('/work-orders/')) return 'Work order';
    if (url.startsWith('/accounts')) return 'Accounts';
    if (url.startsWith('/budget')) return this.auth.isManager() ? 'Allowance' : 'Your allowance';
    if (url.startsWith('/documents')) return 'The plant documents';
    if (url.startsWith('/machines')) return 'Machine';
    if (url.startsWith('/work-orders')) return 'Work orders';
    return 'EquipFlow';
  });

  readonly pageHint = computed(() => {
    const url = this.url();
    if (url.startsWith('/ask')) return 'Answers quoted from the plant documentation';
    if (url.startsWith('/diagnose')) return 'Symptom in, drafted work order out';
    if (url.startsWith('/accounts')) return 'Create logins and see who made them';
    if (url.startsWith('/budget')) return 'What the AI has cost you this month';
    if (url.startsWith('/documents')) return 'Everything the AI is allowed to answer from';
    if (url.startsWith('/fleet')) return 'Across the whole plant, paged by the API';
    if (url.startsWith('/decisions')) return 'Your record after the queue moves on';
    if (url.startsWith('/machines')) return 'Its work orders, open and finished';
    if (url.startsWith('/work-orders')) return 'Draft, submit and track work orders';
    return '';
  });
}
