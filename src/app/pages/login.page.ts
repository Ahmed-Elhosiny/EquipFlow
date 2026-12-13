import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DemoAccount } from '../core/config';

@Component({
  selector: 'app-login-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <!-- Story panel -->
      <section class="relative hidden flex-col justify-between overflow-hidden border-r border-slate-800/80 p-12 lg:flex">
        <div class="pointer-events-none absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"></div>
        <div class="pointer-events-none absolute -right-16 bottom-0 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl"></div>

        <div class="relative flex items-center gap-3">
          <span class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20">
            <svg viewBox="0 0 24 24" fill="currentColor" class="h-5 w-5">
              <path d="M13.6 2 5 13.4h5.3L9.2 22l8.6-11.4h-5.3L13.6 2Z" />
            </svg>
          </span>
          <div class="leading-tight">
            <p class="text-sm font-semibold tracking-tight text-slate-50">EquipFlow</p>
            <p class="text-[11px] uppercase tracking-[0.16em] text-slate-500">Industrial maintenance copilot</p>
          </div>
        </div>

        <div class="relative max-w-lg">
          <h1 class="text-3xl font-semibold leading-tight tracking-tight text-slate-50">
            Answers that name their page.<br />
            Approvals a human signs.
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-slate-400">
            EquipFlow reads the plant documentation, retrieves the passage that answers the question, and cites it.
            Diagnosis runs through three specialised agents, and nothing reaches the floor without a supervisor.
          </p>

          <ul class="mt-8 space-y-4">
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">01</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Retrieval you can audit</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  Vector search and keyword search fused, then a relevance threshold. Every answer shows its document,
                  section, page and score.
                </p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">02</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Three agents, one work order</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  Symptom matcher, diagnostic and safety planner, work order generator. Each step is recorded and can be
                  inspected afterwards.
                </p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">03</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Budget reserved before the call</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  The cost governor estimates, reserves and refuses. A refusal is a structured 402, not an apology.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <p class="relative text-[11px] text-slate-600">
          ITI assessment build · D5T3 · industrial field maintenance with a cost governor
        </p>
      </section>

      <!-- Sign in -->
      <section class="flex items-center justify-center px-5 py-10 sm:px-8">
        <div class="w-full max-w-md">
          <div class="mb-8 flex items-center gap-3 lg:hidden">
            <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
              <svg viewBox="0 0 24 24" fill="currentColor" class="h-4 w-4">
                <path d="M13.6 2 5 13.4h5.3L9.2 22l8.6-11.4h-5.3L13.6 2Z" />
              </svg>
            </span>
            <p class="text-sm font-semibold text-slate-50">EquipFlow</p>
          </div>

          <h2 class="text-xl font-semibold tracking-tight text-slate-50">Sign in</h2>
          <p class="mt-1 text-sm text-slate-400">
            Pick a seeded account. The role decides what the API lets you do, and the UI follows it.
          </p>

          <div class="mt-5 grid grid-cols-2 gap-2">
            @for (account of accounts; track account.username) {
              <button
                type="button"
                (click)="select(account)"
                class="rounded-xl border px-3 py-2.5 text-left transition"
                [class]="
                  selected().username === account.username
                    ? 'border-amber-400/70 bg-amber-400/10 shadow-sm shadow-amber-500/10'
                    : 'border-slate-800 bg-slate-900/40 hover:border-slate-600'
                "
              >
                <span class="flex items-center justify-between">
                  <span class="text-[13px] font-medium text-slate-100">{{ account.role }}</span>
                  @if (selected().username === account.username) {
                    <span class="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
                  }
                </span>
                <span class="mt-0.5 block text-[11px] leading-snug text-slate-500">{{ account.blurb }}</span>
              </button>
            }
          </div>

          <form class="mt-6 space-y-4" (submit)="submit($event)">
            <div>
              <label class="label" for="username">Username</label>
              <input
                id="username"
                class="input font-mono"
                [value]="username()"
                (input)="username.set(valueOf($event))"
                autocomplete="username"
                spellcheck="false"
              />
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <input
                id="password"
                type="password"
                class="input font-mono"
                [value]="password()"
                (input)="password.set(valueOf($event))"
                autocomplete="current-password"
              />
              <p class="mt-1.5 text-[11px] text-slate-500">Seeded demo password: <span class="font-mono text-slate-400">password</span></p>
            </div>

            @if (error()) {
              <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] leading-relaxed text-rose-200">
                {{ error() }}
              </p>
            }

            <button type="submit" class="btn-primary w-full" [disabled]="loading()">
              @if (loading()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Signing in…
              } @else {
                Sign in as {{ selected().role }}
              }
            </button>
          </form>

          <p class="mt-6 text-[11px] leading-relaxed text-slate-600">
            The token is a JWT from <span class="font-mono text-slate-500">POST /api/auth/login</span>, stored in
            localStorage and attached to every API call by an HTTP interceptor. It expires after 60 minutes.
          </p>
        </div>
      </section>
    </div>
  `
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly accounts = DEMO_ACCOUNTS;
  readonly selected = signal<DemoAccount>(DEMO_ACCOUNTS[0]);
  readonly username = signal(DEMO_ACCOUNTS[0].username);
  readonly password = signal(DEMO_PASSWORD);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  readonly canSubmit = computed(() => this.username().trim().length > 0 && this.password().length > 0);

  constructor() {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl(this.auth.landingRoute());
    }
  }

  select(account: DemoAccount): void {
    this.selected.set(account);
    this.username.set(account.username);
    this.error.set(null);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.loading() || !this.canSubmit()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.auth.login(this.username().trim(), this.password()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl(this.auth.landingRoute());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }
}
