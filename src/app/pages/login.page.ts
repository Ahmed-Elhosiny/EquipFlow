import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { describeSignInError } from '../core/api.service';
import { AuthService } from '../core/auth.service';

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
            Clear maintenance guidance.<br />
            Work reviewed before action.
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-slate-400">
            Find answers in plant manuals, work through likely causes and prepare work orders. An engineer or a
            supervisor approves the work before it goes to the floor.
          </p>

          <ul class="mt-8 space-y-4">
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">01</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Manual answers with page references</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  Read wording from plant documents and check the page before acting.
                </p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">02</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Guided fault diagnosis</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  Work through likely causes, checks and safety steps, then review the work order.
                </p>
              </div>
            </li>
            <li class="flex gap-3">
              <span class="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-[11px] font-mono text-amber-200">03</span>
              <div>
                <p class="text-sm font-medium text-slate-200">Work reviewed before action</p>
                <p class="mt-0.5 text-[13px] leading-relaxed text-slate-400">
                  An engineer or a supervisor approves the work before anyone touches the machine.
                </p>
              </div>
            </li>
          </ul>
        </div>

        <p class="relative text-[11px] text-slate-600">
          Plant maintenance · work orders · safe approvals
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
            Use the account your manager gave you.
          </p>

          <form class="mt-6 space-y-4" (submit)="submit($event)">
            <div>
              <label class="label" for="username">Username</label>
              <input
                id="username"
                class="input font-mono"
                type="text"
                autocomplete="username"
                spellcheck="false"
                [value]="username()"
                (input)="username.set(valueOf($event))"
              />
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <input
                id="password"
                type="password"
                class="input font-mono"
                autocomplete="current-password"
                [value]="password()"
                (input)="password.set(valueOf($event))"
              />
            </div>

            @if (error()) {
              <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] leading-relaxed text-rose-200">
                {{ error() }}
              </p>
            }

            <button type="submit" class="btn-primary w-full" [disabled]="loading() || username().trim().length === 0 || password().length === 0">
              @if (loading()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Signing in…
              } @else {
                Sign in
              }
            </button>
          </form>

        </div>
      </section>
    </div>
  `
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly username = signal('');
  readonly password = signal('');
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    if (this.auth.isAuthenticated()) {
      void this.router.navigateByUrl(this.auth.landingRoute());
    }
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.loading() || this.username().trim().length === 0 || this.password().length === 0) {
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
        this.error.set(describeSignInError(error));
      }
    });
  }
}
