import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService, describeError } from '../core/api.service';
import { formatDateTime, formatDuration, formatMoney, formatRelative } from '../core/format';
import { BudgetSummary, RunHistory } from '../core/models';

@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">THIS MONTH</p>
          <h1 class="page-title mt-1">Monthly AI allowance</h1>
          <p class="page-sub max-w-2xl">
            See how much of this month's allowance remains for AI-assisted maintenance jobs.
          </p>
        </div>
        <button type="button" class="btn-secondary" (click)="load()" [disabled]="loading()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
            <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          Refresh
        </button>
      </header>

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{{ error() }}</div>
      }

      @if (loading() && !budget()) {
        <div class="panel panel-pad space-y-4">
          <div class="skeleton h-10 w-1/3"></div>
          <div class="skeleton h-3 w-full"></div>
          <div class="skeleton h-3 w-2/3"></div>
        </div>
      }

      @if (budget(); as summary) {
        <div class="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
          <!-- Meter -->
          <section class="panel panel-pad">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p class="eyebrow">Left this month</p>
                <p class="mt-1 font-mono text-4xl font-semibold tracking-tight text-slate-50">{{ money(summary.available) }}</p>
                <p class="mt-1 text-[12px] text-slate-500">
                  of {{ money(summary.totalBudget) }} monthly allowance
                </p>
              </div>
              <div class="text-right">
                <p class="eyebrow">Used</p>
                <p class="mt-1 font-mono text-2xl font-semibold text-amber-300">{{ percent() }}%</p>
              </div>
            </div>

            <div class="mt-6">
              <div class="flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
                <div class="h-full bg-amber-400 transition-all" [style.width.%]="share(summary.consumed)" title="Used"></div>
                <div class="h-full bg-sky-400/80 transition-all" [style.width.%]="share(summary.reserved)" title="Set aside"></div>
              </div>
              <div class="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
                <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-amber-400"></span>Used {{ money(summary.consumed) }}</span>
                <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-sky-400/80"></span>Set aside {{ money(summary.reserved) }}</span>
                <span class="inline-flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-slate-700"></span>Left {{ money(summary.available) }}</span>
              </div>
            </div>

            <div class="mt-6 grid gap-3 sm:grid-cols-3">
              <div class="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p class="kv-key">Used</p>
                <p class="mt-1 font-mono text-lg text-slate-100">{{ money(summary.consumed) }}</p>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p class="kv-key">Set aside</p>
                <p class="mt-1 font-mono text-lg text-slate-100">{{ money(summary.reserved) }}</p>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <p class="kv-key">Left this month</p>
                <p class="mt-1 font-mono text-lg text-slate-100">{{ money(summary.available) }}</p>
              </div>
            </div>
          </section>

          <!-- Explainer -->
          <section class="panel panel-pad">
            <p class="eyebrow">How your allowance works</p>
            <ol class="mt-3 space-y-3">
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">1</span>
                <p class="text-[12.5px] leading-relaxed text-slate-400">
                  AI-assisted jobs use part of the monthly allowance.
                </p>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">2</span>
                <p class="text-[12.5px] leading-relaxed text-slate-400">
                  An estimate is set aside before a job begins.
                </p>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">3</span>
                <p class="text-[12.5px] leading-relaxed text-slate-400">
                  Unused allowance is returned if a job cannot be completed.
                </p>
              </li>
            </ol>

            @if (summary.available <= 0) {
              <div class="mt-4 rounded-xl border border-rose-500/25 bg-rose-950/20 p-3">
                <p class="text-[12px] font-medium text-rose-200">Allowance used up</p>
                <p class="mt-1 text-[11.5px] leading-relaxed text-rose-200/70">
                  New AI-assisted jobs cannot start until the monthly allowance resets on the first of the month.
                </p>
                <a routerLink="/diagnose" class="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-rose-200 hover:text-rose-100">
                  Start diagnosis <span aria-hidden="true">→</span>
                </a>
              </div>
            }
          </section>
        </div>

        <!-- Recent use -->
        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">Recent use</p>
              <p class="text-[11px] text-slate-500">AI-assisted jobs</p>
            </div>
            <span class="font-mono text-[11px] text-slate-500">{{ summary.recentRuns.length }} entries</span>
          </div>

          @if (summary.recentRuns.length === 0) {
            <div class="px-5 py-12 text-center">
              <p class="text-sm font-medium text-slate-300">No AI assistance used yet</p>
              <p class="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-slate-500">
                Allowance use from maintenance jobs will appear here.
              </p>
            </div>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (run of runs(); track run.runId + $index) {
                <li class="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3">
                  <span class="text-[11px] text-slate-500" [title]="run.timestamp">{{ when(run.timestamp) }}</span>
                  <span class="text-[11px] text-slate-500">{{ durationFor(run.runId) }}</span>
                  <span class="ml-auto flex items-center gap-3 font-mono text-[11px]">
                    <span class="text-amber-200">Used {{ money(run.actualCost) }}</span>
                    <span class="rounded-full border px-2 py-0.5 text-[10px]" [class]="statusClass(run.status)">
                      {{ statusLabel(run.status) }}
                    </span>
                  </span>
                </li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `
})
export class BudgetPage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);

  readonly budget = signal<BudgetSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly runDurations = signal<Record<string, string>>({});
  private durationSubscriptions = new Subscription();

  readonly runs = computed(() =>
    [...(this.budget()?.recentRuns ?? [])].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
  );

  readonly percent = computed(() => {
    const summary = this.budget();
    if (!summary || summary.totalBudget <= 0) {
      return 0;
    }
    return Math.round(((summary.consumed + summary.reserved) / summary.totalBudget) * 100);
  });

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.durationSubscriptions.unsubscribe();
  }

  load(): void {
    this.durationSubscriptions.unsubscribe();
    this.durationSubscriptions = new Subscription();
    this.runDurations.set({});
    this.loading.set(true);
    this.error.set(null);

    this.api.myBudget().subscribe({
      next: (summary) => {
        this.budget.set(summary);
        this.loading.set(false);
        this.loadRunDurations(summary.recentRuns);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  money(value: number): string {
    return formatMoney(value);
  }

  share(value: number): number {
    const summary = this.budget();
    if (!summary || summary.totalBudget <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (value / summary.totalBudget) * 100));
  }

  statusLabel(status: string): string {
    return status === 'Success' ? 'Completed' : 'Review needed';
  }

  statusClass(status: string): string {
    return status === 'Success'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : 'border-amber-400/40 bg-amber-400/10 text-amber-200';
  }

  durationFor(runId: string): string {
    return this.runDurations()[runId] ?? 'Checking duration…';
  }

  when(iso: string): string {
    return `${formatDateTime(iso)} · ${formatRelative(iso)}`;
  }

  private loadRunDurations(runs: RunHistory[]): void {
    for (const run of runs) {
      this.durationSubscriptions.add(
        this.api.agentRun(run.runId).subscribe({
          next: (recorded) => {
            const startedAt = Date.parse(recorded.startedAt);
            const endedAt = recorded.endedAt ? Date.parse(recorded.endedAt) : Number.NaN;
            const duration =
              Number.isFinite(startedAt) && Number.isFinite(endedAt) && endedAt >= startedAt
                ? formatDuration(endedAt - startedAt)
                : 'Duration unavailable';
            this.runDurations.update((current) => ({ ...current, [run.runId]: duration }));
          },
          error: () => {
            this.runDurations.update((current) => ({ ...current, [run.runId]: 'Duration unavailable' }));
          }
        })
      );
    }
  }
}
