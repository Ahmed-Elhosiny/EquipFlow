import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService, describeError } from '../core/api.service';
import { formatDateTime, formatDuration, formatMoney, formatRelative, statusStyle } from '../core/format';
import { AllowanceRequest, BudgetSummary, RunHistory } from '../core/models';

@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">THIS MONTH</p>
          <h1 class="page-title mt-1">Monthly allowance</h1>
          <p class="page-sub max-w-2xl">
            See how much allowance remains for maintenance help this month.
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
                  Maintenance help uses part of the monthly allowance.
                </p>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">2</span>
                <p class="text-[12.5px] leading-relaxed text-slate-400">
                  Some allowance is set aside before work begins.
                </p>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">3</span>
                <p class="text-[12.5px] leading-relaxed text-slate-400">
                  Unused allowance is returned if work cannot be completed.
                </p>
              </li>
            </ol>

            @if (summary.available <= 0) {
              <div class="mt-4 rounded-xl border border-rose-500/25 bg-rose-950/20 p-3">
                <p class="text-[12px] font-medium text-rose-200">Allowance used up</p>
                <p class="mt-1 text-[11.5px] leading-relaxed text-rose-200/70">
                  New maintenance help cannot start until your allowance renews on the first of the month.
                </p>
                <button
                  type="button"
                  class="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-rose-200 hover:text-rose-100"
                  (click)="focusRequestPanel()"
                >
                  Ask for more allowance <span aria-hidden="true">→</span>
                </button>
              </div>
            }
          </section>
        </div>

        <section
          #requestPanel
          id="allowance-request"
          tabindex="-1"
          class="panel panel-pad scroll-mt-24"
          [class.h-fit]="requestSent()"
          aria-labelledby="request-panel-title"
        >
          @if (requestSent()) {
            <div class="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3" role="status">
              <h2 id="request-panel-title" class="text-sm font-semibold text-emerald-200">Request sent</h2>
              <p class="mt-1 text-[12px] text-emerald-100/70">Your supervisor will see it in their approvals.</p>
              <button
                type="button"
                class="mt-3 text-xs font-medium text-emerald-200 underline underline-offset-4 hover:text-emerald-100"
                (click)="askForAnotherRequest()"
              >
                Ask for another
              </button>
            </div>
          } @else {
            <h2 id="request-panel-title" class="text-sm font-semibold text-slate-100">Ask for more allowance</h2>
            <p class="mt-1 text-[12px] leading-relaxed text-slate-400">
              Send a request to your supervisor if this month's allowance is not enough.
            </p>
            <form class="mt-4 space-y-4" (ngSubmit)="submitRequest()">
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="label" for="request-amount">How much more</label>
                  <input
                    id="request-amount"
                    name="requestedAmount"
                    class="input"
                    type="number"
                    min="0"
                    step="any"
                    inputmode="decimal"
                    required
                    [ngModel]="requestedAmount()"
                    (ngModelChange)="requestedAmount.set($event)"
                  />
                </div>
                <div>
                  <label class="label" for="request-reason">Why you need it</label>
                  <input
                    id="request-reason"
                    name="requestReason"
                    class="input"
                    type="text"
                    maxlength="500"
                    required
                    [ngModel]="requestReason()"
                    (ngModelChange)="requestReason.set($event)"
                  />
                </div>
              </div>
              @if (requestError()) {
                <p class="text-sm text-rose-300" role="alert">{{ requestError() }}</p>
              }
              <button type="submit" class="btn-primary" [disabled]="!canSubmit() || submitting()">
                {{ submitting() ? 'Sending…' : 'Send request' }}
              </button>
            </form>
          }
        </section>

        <section class="panel overflow-hidden" aria-labelledby="requests-title">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <h2 id="requests-title" class="text-sm font-semibold text-slate-100">Your requests</h2>
          </div>

          @if (requestsError()) {
            <p class="px-5 py-4 text-sm text-rose-300" role="alert">{{ requestsError() }}</p>
          } @else if (requestsLoading()) {
            <p class="px-5 py-4 text-sm text-slate-400" role="status">Loading your requests…</p>
          } @else if (requests().length === 0) {
            <p class="px-5 py-6 text-sm text-slate-400">You have not asked for more allowance yet.</p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (request of requests(); track request.id) {
                <li class="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
                  <div class="min-w-0 flex-1">
                    <p class="font-mono text-sm font-medium text-slate-100">{{ money(request.requestedAmount) }}</p>
                    <p class="mt-1 whitespace-pre-wrap break-words text-[12px] text-slate-400">{{ request.reason }}</p>
                  </div>
                  <div class="flex items-center gap-3">
                    <time class="text-[11px] text-slate-500" [attr.datetime]="request.createdAt">
                      {{ formatDate(request.createdAt) }}
                    </time>
                    <span class="rounded-full border px-2.5 py-1 text-[10px] font-medium" [class]="requestStatusStyle(request.status).badge">
                      {{ requestStatusStyle(request.status).label }}
                    </span>
                  </div>
                </li>
              }
            </ul>
          }
        </section>

        <!-- Recent use -->
        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">Recent use</p>
              <p class="text-[11px] text-slate-500">Maintenance help</p>
            </div>
            <span class="font-mono text-[11px] text-slate-500">{{ summary.recentRuns.length }} entries</span>
          </div>

          @if (summary.recentRuns.length === 0) {
            <div class="px-5 py-12 text-center">
              <p class="text-sm font-medium text-slate-300">No maintenance help used yet</p>
              <p class="mx-auto mt-1 max-w-md text-[12.5px] leading-relaxed text-slate-500">
                Allowance used for maintenance help will appear here.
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
  private readonly route = inject(ActivatedRoute);

  readonly budget = signal<BudgetSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly runDurations = signal<Record<string, string>>({});
  readonly allowanceRequests = signal<AllowanceRequest[]>([]);
  readonly requestsLoading = signal(true);
  readonly requestsError = signal<string | null>(null);
  readonly requestedAmount = signal<number | null>(null);
  readonly requestReason = signal('');
  readonly requestError = signal<string | null>(null);
  readonly requestSent = signal(false);
  readonly submitting = signal(false);
  readonly canSubmit = computed(() => {
    const amount = this.requestedAmount();
    return amount !== null && amount > 0 && this.requestReason().trim().length > 0;
  });
  readonly requests = computed(() =>
    [...this.allowanceRequests()].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  );
  private durationSubscriptions = new Subscription();
  private readonly pageSubscriptions = new Subscription();
  private requestPanelElement: ElementRef<HTMLElement> | null = null;
  private focusRequestWhenRendered = false;

  @ViewChild('requestPanel')
  set requestPanel(element: ElementRef<HTMLElement> | undefined) {
    this.requestPanelElement = element ?? null;
    if (element && this.focusRequestWhenRendered) {
      this.focusRequestWhenRendered = false;
      this.focusRequestPanel();
    }
  }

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
    this.pageSubscriptions.add(
      this.route.fragment.subscribe((fragment) => {
        if (fragment === 'allowance-request') {
          this.focusRequestWhenRendered = true;
          if (this.requestPanelElement) {
            this.focusRequestPanel();
          }
        }
      })
    );
    this.load();
  }

  ngOnDestroy(): void {
    this.durationSubscriptions.unsubscribe();
    this.pageSubscriptions.unsubscribe();
  }

  load(): void {
    this.durationSubscriptions.unsubscribe();
    this.durationSubscriptions = new Subscription();
    this.runDurations.set({});
    this.loading.set(true);
    this.error.set(null);
    this.loadRequests();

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

  submitRequest(): void {
    if (this.submitting()) {
      return;
    }
    if (!this.canSubmit()) {
      this.requestError.set('Enter an amount above zero and explain why you need it.');
      return;
    }

    const amount = this.requestedAmount();
    if (amount === null) {
      this.requestError.set('Enter an amount above zero and explain why you need it.');
      return;
    }

    this.requestError.set(null);
    this.submitting.set(true);
    this.api.requestAllowance(amount, this.requestReason().trim()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.requestSent.set(true);
        this.loadRequests();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.requestError.set(describeError(error));
      }
    });
  }

  focusRequestPanel(): void {
    const panel = this.requestPanelElement?.nativeElement;
    if (!panel) {
      this.focusRequestWhenRendered = true;
      return;
    }

    this.focusRequestWhenRendered = false;
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    panel.focus({ preventScroll: true });
  }

  money(value: number): string {
    return formatMoney(value);
  }

  formatDate(value: string): string {
    return formatDateTime(value);
  }

  requestStatusStyle(status: AllowanceRequest['status']) {
    return statusStyle(status);
  }

  share(value: number): number {
    const summary = this.budget();
    if (!summary || summary.totalBudget <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (value / summary.totalBudget) * 100));
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'Success':
      case 'Completed':
        return 'Completed';
      case 'Reserved':
        return 'Running';
      case 'Failed':
        return 'Review needed';
      default:
        return '—';
    }
  }

  statusClass(status: string): string {
    switch (status) {
      case 'Success':
      case 'Completed':
        return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
      case 'Reserved':
        return 'border-sky-500/30 bg-sky-500/10 text-sky-300';
      case 'Failed':
        return 'border-amber-400/40 bg-amber-400/10 text-amber-200';
      default:
        return 'border-slate-600/60 bg-slate-800/60 text-slate-300';
    }
  }

  askForAnotherRequest(): void {
    this.requestedAmount.set(null);
    this.requestReason.set('');
    this.requestError.set(null);
    this.requestSent.set(false);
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

  private loadRequests(): void {
    this.requestsLoading.set(true);
    this.requestsError.set(null);
    this.api.myAllowanceRequests().subscribe({
      next: (requests) => {
        this.allowanceRequests.set(requests);
        this.requestsLoading.set(false);
      },
      error: (error: unknown) => {
        this.requestsLoading.set(false);
        this.requestsError.set(describeError(error));
      }
    });
  }
}
