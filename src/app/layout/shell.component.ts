import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { DEMO_ACCOUNTS } from '../core/config';
import { Role } from '../core/models';

interface NavItem {
  path: string;
  label: string;
  hint: string;
  icon: string;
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
                <span class="block text-[13px] font-medium">{{ item.label }}</span>
                <span class="block text-[11px] text-slate-500 group-hover:text-slate-400">{{ item.hint }}</span>
              </span>
            </a>
          }
        </nav>

        <div class="mt-auto space-y-3">
          <div class="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
            <p class="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Switch user</p>
            <div class="mt-2 grid grid-cols-2 gap-1.5">
              @for (account of accounts; track account.username) {
                <button
                  type="button"
                  (click)="switchRole(account.username)"
                  [disabled]="switching()"
                  class="rounded-lg border px-2 py-1.5 text-[11px] font-medium transition disabled:opacity-40"
                  [class]="
                    account.role === auth.role()
                      ? 'border-amber-400/60 bg-amber-400/10 text-amber-200'
                      : 'border-slate-700/70 bg-slate-950/40 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                  "
                >
                  {{ account.role }}
                </button>
              }
            </div>
            @if (switchError()) {
              <p class="mt-2 text-[11px] leading-snug text-rose-300">{{ switchError() }}</p>
            }
          </div>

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
            <span
              class="hidden items-center gap-2 rounded-full border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-[11px] text-slate-400 sm:inline-flex"
            >
              <span class="h-1.5 w-1.5 rounded-full" [class]="auth.isAuthenticated() ? 'bg-emerald-400' : 'bg-rose-400'"></span>
              {{ auth.isAuthenticated() ? 'Connected' : 'Signed out' }}
            </span>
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
              {{ item.label }}
            </a>
          }
          <button
            type="button"
            (click)="switchRole(nextRoleAccount().username)"
            class="ml-auto whitespace-nowrap rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
          >
            Switch to {{ nextRoleAccount().role }}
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
  private readonly router = inject(Router);

  readonly accounts = DEMO_ACCOUNTS;
  readonly switching = signal(false);
  readonly switchError = signal<string | null>(null);

  private readonly url = signal(this.router.url);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe((event) => this.url.set(event.urlAfterRedirects));
  }

  readonly initials = computed(() => (this.auth.username() || '?').slice(0, 2).toUpperCase());

  readonly navItems = computed<NavItem[]>(() => {
    const items: NavItem[] = [];

    if (this.auth.canUseAi()) {
      items.push({
        path: '/ask',
        label: 'Ask the manuals',
        hint: 'Answers quoted from plant documentation',
        icon: 'M10.5 4a6.5 6.5 0 1 0 4.06 11.58l4.23 4.23 1.41-1.41-4.23-4.23A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z'
      });

      items.push({
        path: '/chat',
        label: 'Chat',
        hint: 'Ask about the manuals',
        icon: 'M4 5h16v11H8l-4 4V5Zm4 4h8M8 12h5'
      });
    }

    items.push({
      path: '/work-orders',
      label: this.auth.isSupervisor() ? 'Approvals' : 'Work orders',
      hint: this.auth.isSupervisor() ? 'Pending your decision' : 'Draft, submit, track',
      icon: 'M7 3h7l4 4v14H7V3Zm7 1.5V8h3.5M9.5 12h6M9.5 15.5h6M9.5 8.5h2'
    });

    items.push({
      path: '/machines',
      label: 'Machines',
      hint: 'Plant equipment',
      icon: 'M3 7h18v13H3V7Zm3 0V4h4v3m4 0V4h4v3M7 11h2m3 0h2m3 0h1M7 15h2m3 0h2m3 0h1'
    });

    if (this.auth.canUseAi()) {
      items.push({
        path: '/diagnose',
        label: 'Diagnose a fault',
        hint: 'Guided fault diagnosis',
        icon: 'M12 3v2.5M12 18.5V21M4.6 7.2l2.1 1.2M17.3 15.6l2.1 1.2M4.6 16.8l2.1-1.2M17.3 8.4l2.1-1.2M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z'
      });
    }

    items.push({
      path: '/budget',
      label: 'Usage',
      hint: 'Monthly allowance',
      icon: 'M3.5 7.5h17v10h-17v-10Zm0 3.5h17M7 14.5h2.5'
    });

    return items;
  });

  readonly pageTitle = computed(() => {
    const url = this.url();
    if (url.startsWith('/ask')) return 'Ask the manuals';
    if (url.startsWith('/chat')) return 'Chat with the plant documentation';
    if (url.startsWith('/diagnose')) return 'Diagnose a fault';
    if (url.startsWith('/machines')) return 'Machines';
    if (url.startsWith('/work-orders/new')) return 'New work order';
    if (url.startsWith('/work-orders/')) return 'Work order';
    if (url.startsWith('/work-orders')) return this.auth.isSupervisor() ? 'Pending approvals' : 'Work orders';
    if (url.startsWith('/budget')) return 'Monthly allowance';
    return 'EquipFlow';
  });

  readonly pageHint = computed(() => {
    const url = this.url();
    if (url.startsWith('/ask')) return 'Answers quoted from plant documentation';
    if (url.startsWith('/chat')) return 'Ask about the manuals';
    if (url.startsWith('/diagnose')) return 'Guided fault diagnosis';
    if (url.startsWith('/machines')) return 'Plant equipment';
    if (url.startsWith('/work-orders')) return 'Draft, submit and track work orders';
    if (url.startsWith('/budget')) return 'What is left for maintenance help this month.';
    return '';
  });

  nextRoleAccount() {
    const current = this.auth.role();
    const index = this.accounts.findIndex((account) => account.role === current);
    return this.accounts[(index + 1) % this.accounts.length];
  }

  switchRole(username: string): void {
    const account = this.accounts.find((item) => item.username === username);
    if (!account || this.switching()) {
      return;
    }

    this.switching.set(true);
    this.switchError.set(null);

    this.auth.switchRole(username).subscribe({
      next: () => {
        this.switching.set(false);
        void this.router.navigateByUrl(this.landingFor(account.role));
      },
      error: () => {
        this.switching.set(false);
        this.switchError.set(`Could not switch to ${account.role}. Please try again.`);
      }
    });
  }

  private landingFor(role: Role): string {
    return role === 'Supervisor' ? '/work-orders' : '/ask';
  }
}
