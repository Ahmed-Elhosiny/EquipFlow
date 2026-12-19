import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime, formatMoney, shortId } from '../core/format';
import {
  AgentRun,
  BudgetIncreaseRequest,
  CrewMember,
  BudgetSummary,
  PendingBudgetIncrease,
  RunHistory
} from '../core/models';
import { PendingBudgetRequestsComponent } from '../shared/pending-budget-requests.component';
import { RunDrawerComponent } from '../shared/run-drawer.component';

/**
 * The cost governor, seen from the people it governs.
 *
 * Every number here comes from the API: available is the server's own
 * total - consumed - reserved, not something this page recomputes. The
 * increase loop is the API's own loop, not a UI state change.
 */
@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [PendingBudgetRequestsComponent, RunDrawerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        @if (isSupervisor()) {
          <div>
            <p class="eyebrow">Cost governor</p>
            <h1 class="page-title mt-1">Allowance requests</h1>
            <p class="page-sub max-w-2xl">
              What the people who use the AI have asked for. You decide on it here. A supervisor does not run the AI,
              so there is no allowance of your own on this screen.
            </p>
          </div>
        } @else {
          <div>
            <p class="eyebrow">Cost governor</p>
            <h1 class="page-title mt-1">Your allowance</h1>
            <p class="page-sub max-w-2xl">
              The AI work you run is paid for out of a monthly allowance. This is what it has left, what each run cost,
              and how to ask for more when it runs out.
            </p>
          </div>
        }

        <button type="button" class="btn-secondary" (click)="load()" [disabled]="loading()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
            <path
              d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          Refresh
        </button>
      </header>

      @if (isSupervisor()) {
        <app-pending-budget-requests
          [requests]="pending()"
          [error]="pendingError()"
          [reviewError]="reviewError()"
          [notice]="reviewNotice()"
          [busyId]="busyRequest()"
          (decide)="review($event.request, $event.approve)"
        />
      } @else {
      @if (loading()) {
        <section class="panel panel-pad space-y-3" role="status" aria-busy="true" aria-label="Loading your allowance">
          <div class="skeleton h-8 w-1/3"></div>
          <div class="skeleton h-3 w-2/3"></div>
          <div class="skeleton h-3 w-1/2"></div>
        </section>
      } @else if (missing()) {
        <section class="panel panel-pad">
          <p class="text-sm font-medium text-slate-200">No allowance is set up for your account yet</p>
          <p class="mt-1.5 max-w-xl text-[13px] leading-relaxed text-slate-500">
            The API creates a budget the first time you use the AI, and a plant manager can raise it. Until then there
            is nothing to show here.
          </p>
        </section>
      } @else if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      } @else if (summary(); as budget) {
        <section class="panel overflow-hidden">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <p class="text-sm font-semibold text-slate-100">This month</p>
            <p class="mt-0.5 text-[11px] text-slate-500">
              Amounts are in US dollars, the unit the cost governor records.
            </p>
          </div>

          <div class="px-5 py-5">
            <div class="flex flex-wrap items-end justify-between gap-3">
              <p class="text-[13px] text-slate-400">
                <span class="text-2xl font-semibold text-slate-100">{{ money(budget.available) }}</span>
                <span class="ml-1.5 text-slate-500">left of {{ money(budget.totalBudget) }}</span>
              </p>
              <div class="text-right">
                <p class="font-mono text-[11px] text-slate-500">{{ percentUsed() }}% used</p>
                <p class="mt-1 text-[13px] text-slate-400">
                  Spent this month
                  <span class="ml-1 font-mono text-slate-100">{{ money(budget.consumed) }}</span>
                </p>
              </div>
            </div>

            <div
              class="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
              role="img"
              [attr.aria-label]="barLabel()"
            >
              <div class="h-full bg-slate-400" [style.width.%]="consumedPercent()"></div>
              <div class="h-full bg-amber-400/70" [style.width.%]="reservedPercent()"></div>
            </div>

            <dl class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div class="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3">
                <dt class="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Spent</dt>
                <dd class="mt-1 font-mono text-lg text-slate-100">{{ money(budget.consumed) }}</dd>
                <p class="mt-0.5 text-[11px] text-slate-500">Charged for runs that finished.</p>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3">
                <dt class="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Held</dt>
                <dd class="mt-1 font-mono text-lg text-slate-100">{{ money(budget.reserved) }}</dd>
                <p class="mt-0.5 text-[11px] text-slate-500">Reserved up front for runs still in flight.</p>
              </div>
              <div class="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3">
                <dt class="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Left</dt>
                <dd class="mt-1 font-mono text-lg text-slate-100">{{ money(budget.available) }}</dd>
                <p class="mt-0.5 text-[11px] text-slate-500">What the next run can spend.</p>
              </div>
            </dl>

            @if (budget.available <= 0) {
              <p
                class="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-[12.5px] leading-relaxed text-amber-100"
              >
                The allowance is used up, so AI runs are refused. A refusal costs nothing. Ask for more below, or a
                plant manager can raise it.
              </p>
            }
          </div>
        </section>

        <!-- Asking for more -->
        <section class="panel overflow-hidden" #requestSection>
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-100">Ask for more allowance</p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                A manager or supervisor reviews it. The increase only lands when they approve it.
              </p>
            </div>
          </div>

          <div class="grid gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <form (submit)="submitRequest($event)" class="space-y-3">
              <div>
                <label class="label" for="amount">How much more, in dollars</label>
                <input
                  id="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  class="input font-mono"
                  [value]="amount()"
                  (input)="amount.set(valueOf($event))"
                  [disabled]="submitting()"
                  placeholder="5.00"
                />
              </div>
              <div>
                <label class="label" for="reason">Why</label>
                <textarea
                  id="reason"
                  rows="3"
                  class="input"
                  [value]="reason()"
                  (input)="reason.set(valueOf($event))"
                  [disabled]="submitting()"
                  placeholder="Four pumps on Line-1 failed this week and each diagnosis costs about 2 dollars."
                ></textarea>
              </div>

              @if (formError()) {
                <p class="text-[12.5px] text-rose-300">{{ formError() }}</p>
              }
              @if (formNotice()) {
                <p class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-200">
                  {{ formNotice() }}
                </p>
              }

              <button type="submit" class="btn-primary" [disabled]="submitting() || !canSubmit()">
                @if (submitting()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Sending
                } @else {
                  Send the request
                }
              </button>
            </form>

            <div>
              <p class="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Your requests</p>
              @if (myRequestsError()) {
                <p class="mt-2 text-[12.5px] text-rose-300">{{ myRequestsError() }}</p>
              } @else if (myRequests().length === 0) {
                <p class="mt-2 text-[13px] text-slate-500">You have not asked for more allowance yet.</p>
              } @else {
                <ul class="mt-2 divide-y divide-slate-800/70">
                  @for (request of myRequests(); track request.id) {
                    <li class="flex flex-wrap items-start justify-between gap-2 py-2.5">
                      <div class="min-w-0">
                        <p class="text-[13px] text-slate-200">
                          {{ money(request.requestedAmount) }}
                          <span class="text-slate-500">· asked {{ when(request.createdAt) }}</span>
                        </p>
                        <p class="mt-0.5 text-[12px] leading-relaxed text-slate-500">{{ request.reason }}</p>
                      </div>
                      <span
                        class="rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                        [class]="requestClass(request.status)"
                        >{{ request.status }}</span
                      >
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
        </section>

        <!-- Setting someone's limit outright -->
        @if (canReview()) {
          <section class="panel overflow-hidden">
            <div
              class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3"
            >
              <div>
                <p class="text-sm font-semibold text-slate-100">Set budget limit</p>
                <p class="mt-0.5 text-[11px] text-slate-500">
                  The number is that person's <span class="text-slate-300">new total</span> for the month, not an
                  addition to it. Setting 0.01 leaves them one cent, which is how the refusal is reached on purpose.
                </p>
              </div>
            </div>

            <form class="grid gap-3 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_160px_auto]" (submit)="setLimit($event)">
              <div>
                <label class="label" for="limit-user">Person</label>
                <select id="limit-user" class="input" [value]="limitUserId()" (change)="limitUserId.set(valueOf($event))">
                  <option value="">Choose someone</option>
                  @for (member of crew(); track member.id) {
                    <option [value]="member.id">{{ member.username }} · {{ member.role }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="limit-amount">New limit, dollars</label>
                <input
                  id="limit-amount"
                  class="input font-mono"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.01"
                  [value]="limitAmount()"
                  (input)="limitAmount.set(valueOf($event))"
                />
              </div>
              <div class="flex items-end">
                <button type="submit" class="btn-primary" [disabled]="settingLimit() || !canSetLimit()">
                  @if (settingLimit()) {
                    Setting
                  } @else {
                    Set budget limit
                  }
                </button>
              </div>
            </form>

            @if (limitError()) {
              <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-rose-200">{{ limitError() }}</p>
            }
            @if (limitNotice()) {
              <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-emerald-200">{{ limitNotice() }}</p>
            }
          </section>
        }

        @if (canReview()) {
          <app-pending-budget-requests
            [requests]="pending()"
            [error]="pendingError()"
            [reviewError]="reviewError()"
            [notice]="reviewNotice()"
            [busyId]="busyRequest()"
            (decide)="review($event.request, $event.approve)"
          />
        }

        <section class="panel overflow-hidden">
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-100">What each run cost</p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                Newest first. Open a row for the run record behind it.
              </p>
            </div>
            @if (totalRows() > limit) {
              <p class="font-mono text-[11px] text-slate-500">showing {{ rows().length }} of {{ totalRows() }}</p>
            }
          </div>

          @if (spendError()) {
            <p class="px-5 py-4 text-[13px] text-rose-200">{{ spendError() }}</p>
          } @else if (rows().length === 0) {
            <p class="px-5 py-6 text-[13px] text-slate-500">
              Nothing has been spent yet. A diagnosis or a question against the manuals will appear here.
            </p>
          } @else {
            <table class="w-full text-left text-[13px]">
              <thead class="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                <tr class="border-b border-slate-800/70">
                  <th class="px-5 py-2.5 font-semibold">When</th>
                  <th class="px-3 py-2.5 font-semibold">Model</th>
                  <th class="px-3 py-2.5 text-right font-semibold">Estimated</th>
                  <th class="px-3 py-2.5 text-right font-semibold">Actual</th>
                  <th class="px-5 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (row of rows(); track row.runId) {
                  <tr
                    class="cursor-pointer transition hover:bg-slate-900/50"
                    (click)="openRunDetail(row)"
                    tabindex="0"
                    (keydown.enter)="openRunDetail(row)"
                  >
                    <td class="px-5 py-3 text-slate-300">{{ when(row.timestamp) }}</td>
                    <td class="px-3 py-3 font-mono text-[12px] text-slate-400">{{ row.agentName || '—' }}</td>
                    <td class="px-3 py-3 text-right font-mono text-slate-400">{{ money(row.estimatedCost) }}</td>
                    <td class="px-3 py-3 text-right font-mono text-slate-200">{{ money(row.actualCost) }}</td>
                    <td class="px-5 py-3">
                      <span
                        class="rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                        [class]="
                          row.status === 'Reserved'
                            ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
                            : 'border-slate-700 bg-slate-800/60 text-slate-300'
                        "
                        >{{ row.status }}</span
                      >
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }

          @if (runError()) {
            <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-rose-200">{{ runError() }}</p>
          }
        </section>

        @if (openRun(); as run) {
          <app-run-drawer mode="run" [run]="run" />
        }
      }
      }
    </div>
  `
})
export class BudgetPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  private readonly requestSection = viewChild<ElementRef<HTMLElement>>('requestSection');

  readonly limit = 20;

  readonly summary = signal<BudgetSummary | null>(null);
  readonly spend = signal<RunHistory[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly missing = signal(false);
  readonly spendError = signal<string | null>(null);
  readonly openRun = signal<AgentRun | null>(null);
  readonly runError = signal<string | null>(null);

  readonly myRequests = signal<BudgetIncreaseRequest[]>([]);
  readonly myRequestsError = signal<string | null>(null);
  readonly pending = signal<PendingBudgetIncrease[]>([]);
  readonly pendingError = signal<string | null>(null);
  readonly busyRequest = signal<string | null>(null);
  readonly reviewError = signal<string | null>(null);
  readonly reviewNotice = signal<string | null>(null);

  readonly crew = signal<CrewMember[]>([]);
  readonly limitUserId = signal('');
  readonly limitAmount = signal('');
  readonly settingLimit = signal(false);
  readonly limitError = signal<string | null>(null);
  readonly limitNotice = signal<string | null>(null);

  readonly amount = signal('');
  readonly reason = signal('');
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly formNotice = signal<string | null>(null);

  readonly rows = computed(() => this.spend().slice(0, this.limit));
  readonly totalRows = computed(() => this.spend().length);

  readonly consumedPercent = computed(() => this.share(this.summary()?.consumed ?? 0));
  readonly reservedPercent = computed(() => this.share(this.summary()?.reserved ?? 0));
  readonly percentUsed = computed(() => Math.round(this.consumedPercent() + this.reservedPercent()));

  /** A supervisor does not run the AI, so there is no allowance of their own to show. */
  readonly isSupervisor = computed(() => this.auth.role() === 'Supervisor');

  readonly canReview = computed(() => {
    const role = this.auth.role();
    return role === 'Manager' || role === 'Supervisor';
  });

  readonly canSetLimit = computed(() => {
    const amount = Number(this.limitAmount());
    return this.limitUserId().length > 0 && Number.isFinite(amount) && amount >= 0;
  });

  readonly canSubmit = computed(() => {
    const value = Number(this.amount());
    return Number.isFinite(value) && value > 0 && this.reason().trim().length > 0;
  });

  readonly barLabel = computed(() => {
    const budget = this.summary();
    if (!budget) {
      return '';
    }
    return `${this.money(budget.consumed)} spent, ${this.money(budget.reserved)} held, ${this.money(budget.available)} left`;
  });

  ngOnInit(): void {
    this.load();

    // The refusal card sends people here with ?request=1, so the form is where they land.
    if (this.route.snapshot.queryParamMap.get('request') === '1') {
      setTimeout(() => {
        const section = this.requestSection()?.nativeElement;
        section?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        section?.querySelector<HTMLInputElement>('#amount')?.focus();
      }, 400);
    }
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.missing.set(false);
    this.spendError.set(null);
    this.openRun.set(null);
    this.runError.set(null);

    // A supervisor has no budget of their own; asking for one returns a 404 that used to
    // stop the page before it ever reached the list they are here for.
    if (this.isSupervisor()) {
      this.loading.set(false);
      this.loadPending();
      return;
    }

    // Totals come from the budget endpoint; the run list from the spend endpoint,
    // whose status distinguishes a run still holding its reservation.
    this.api.myBudget().subscribe({
      next: (budget) => {
        this.summary.set(budget);
        this.loading.set(false);
        this.loadSpend();
        this.loadMyRequests();
        if (this.canReview()) {
          this.loadPending();
          this.loadCrew();
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (isNotFound(error)) {
          this.missing.set(true);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }

  private loadSpend(): void {
    this.api.spend().subscribe({
      next: (rows) => this.spend.set(rows),
      error: (error: unknown) => {
        this.spend.set([]);
        this.spendError.set(describeError(error));
      }
    });
  }

  private loadMyRequests(): void {
    this.api.myBudgetRequests().subscribe({
      next: (requests) => this.myRequests.set(requests),
      error: (error: unknown) => {
        this.myRequests.set([]);
        this.myRequestsError.set(describeError(error));
      }
    });
  }

  private loadPending(): void {
    this.api.pendingBudgetRequests().subscribe({
      next: (requests) => this.pending.set(requests),
      error: (error: unknown) => {
        this.pending.set([]);
        this.pendingError.set(describeError(error));
      }
    });
  }

  private loadCrew(): void {
    this.api.users().subscribe({
      next: (members) => this.crew.set(members),
      error: () => this.crew.set([])
    });
  }

  setLimit(event: Event): void {
    event.preventDefault();
    if (!this.canSetLimit() || this.settingLimit()) {
      return;
    }

    const userId = this.limitUserId();
    const amount = Number(this.limitAmount());
    const member = this.crew().find((item) => item.id === userId);

    this.settingLimit.set(true);
    this.limitError.set(null);
    this.limitNotice.set(null);

    this.api.setBudgetLimit(userId, amount).subscribe({
      next: () => {
        this.settingLimit.set(false);
        this.limitNotice.set(
          `${member?.username ?? 'That account'}'s limit is now ${this.money(amount)} for the month, as a total.`
        );
        this.limitAmount.set('');
        // If it was my own limit, the numbers above have to follow.
        if (this.auth.userId() === userId) {
          this.load();
        }
      },
      error: (error: unknown) => {
        this.settingLimit.set(false);
        this.limitError.set(describeError(error));
      }
    });
  }

  submitRequest(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit() || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.formError.set(null);
    this.formNotice.set(null);

    this.api.requestBudgetIncrease(Number(this.amount()), this.reason().trim()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.formNotice.set('Sent. A manager or supervisor has to approve it before the allowance changes.');
        this.amount.set('');
        this.reason.set('');
        this.loadMyRequests();
        if (this.canReview()) {
          this.loadPending();
          this.loadCrew();
        }
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.formError.set(describeError(error));
      }
    });
  }

  review(request: PendingBudgetIncrease, approved: boolean): void {
    if (this.busyRequest()) {
      return;
    }

    this.busyRequest.set(request.id);
    this.reviewError.set(null);
    this.reviewNotice.set(null);

    this.api.reviewBudgetRequest(request.id, approved).subscribe({
      next: () => {
        this.busyRequest.set(null);
        this.reviewNotice.set(
          approved
            ? `Approved ${this.money(request.requestedAmount)}. That person's limit has been raised.`
            : `Rejected the request for ${this.money(request.requestedAmount)}. Their limit is unchanged.`
        );
        this.loadPending();
        this.load();
      },
      error: (error: unknown) => {
        this.busyRequest.set(null);
        this.reviewError.set(describeError(error));
      }
    });
  }

  openRunDetail(row: RunHistory): void {
    this.runError.set(null);
    this.api.agentRun(row.runId).subscribe({
      next: (run) => this.openRun.set(run),
      error: () => {
        this.openRun.set(null);
        this.runError.set('That run record could not be opened. It may have been removed.');
      }
    });
  }

  requestClass(status: string): string {
    const normalised = status.toLowerCase();
    if (normalised === 'approved') {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200';
    }
    if (normalised === 'rejected') {
      return 'border-rose-500/30 bg-rose-500/10 text-rose-200';
    }
    return 'border-amber-400/30 bg-amber-400/10 text-amber-200';
  }

  short(id: string): string {
    return shortId(id, 6);
  }

  /** A username once the API sends one, the short id until then. */
  requester(request: PendingBudgetIncrease): string {
    return request.username?.trim() || `user ${this.short(request.userId)}`;
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  money(value: number | null | undefined): string {
    return formatMoney(value);
  }

  private share(amount: number): number {
    const total = this.summary()?.totalBudget ?? 0;
    if (total <= 0) {
      return 0;
    }
    return Math.min(100, (amount / total) * 100);
  }
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: number }).status === 404;
}
