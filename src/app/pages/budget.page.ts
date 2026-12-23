import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime, formatMoney, parseAmountInput, shortId } from '../core/format';
import {
  AgentRun,
  BudgetIncreaseRequest,
  CrewMember,
  BudgetSummary,
  PendingBudgetIncrease,
  RunHistory,
  UserBudget
} from '../core/models';
import { PendingBudgetRequestsComponent } from '../shared/pending-budget-requests.component';
import { SetBudgetLimitComponent } from '../shared/set-budget-limit.component';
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
  imports: [PendingBudgetRequestsComponent, RunDrawerComponent, SetBudgetLimitComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        @if (isManager()) {
          <div>
            <p class="eyebrow">Cost governor</p>
            <h1 class="page-title mt-1">Allowance requests</h1>
            <p class="page-sub max-w-2xl">
              Every login, the allowance each one has this month and what they have spent of it. You set the limits
              here, and you decide on the requests for more.
            </p>
          </div>
        } @else {
          <div>
            <p class="eyebrow">Cost governor</p>
            <h1 class="page-title mt-1">Your allowance</h1>
            <p class="page-sub max-w-2xl">
              The AI work you run is paid for out of a monthly allowance. This is what it has left, what each run cost,
              @if (canRequest()) {
                and how to ask for more when it runs out.
              } @else {
                and who can raise it when it runs out.
              }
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

      @if (isManager()) {
        <section class="panel overflow-hidden">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <p class="text-sm font-semibold text-slate-100">Crew allowances</p>
            <p class="mt-0.5 text-[11px] text-slate-500">
              The limit each person has for the month, what they have spent of it, and what is left.
            </p>
          </div>

          @if (crewRows().length === 0) {
            <p class="panel-pad text-[13px] text-slate-500">No logins to show yet.</p>
          } @else {
            <table class="w-full text-left text-[13px]">
              <thead>
                <tr class="border-b border-slate-800/80 text-[11px] uppercase tracking-[0.14em] text-slate-500">
                  <th class="px-5 py-2 font-semibold">Person</th>
                  <th class="px-3 py-2 font-semibold">Limit</th>
                  <th class="px-3 py-2 text-right font-semibold">Spent</th>
                  <th class="px-5 py-2 text-right font-semibold">Left</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/70">
                @for (row of crewRows(); track row.id) {
                  <tr>
                    <td class="px-5 py-3">
                      <span class="font-mono text-slate-100">{{ row.username }}</span>
                      <span class="ml-2 text-[11px] text-slate-500">{{ row.role }}</span>
                      @if (!row.isActive) {
                        <span class="ml-2 rounded-full border border-slate-700/70 px-2 py-0.5 text-[10px] text-slate-400">
                          inactive
                        </span>
                      }
                    </td>
                    @if (row.hasBudget) {
                      <td class="px-3 py-3 font-mono text-slate-200">{{ money(row.limit) }}</td>
                      <td class="px-3 py-3 text-right font-mono text-slate-400">{{ money(row.spent) }}</td>
                      <td class="px-5 py-3 text-right font-mono text-slate-200">{{ money(row.left) }}</td>
                    } @else {
                      <td class="px-3 py-3 text-[12px] text-slate-500" colspan="3">
                        No allowance yet: the API opens one the first time they run the AI.
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          }
        </section>

        <app-set-budget-limit (changed)="loadCrewBudgets()" />

        <app-pending-budget-requests
          [requests]="pendingRows()"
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
                @if (noAllowance()) {
                  <span class="text-2xl font-semibold text-slate-100">No allowance</span>
                  <span class="ml-1.5 text-slate-500">is set for this account</span>
                } @else if (overLimit()) {
                  <span class="text-2xl font-semibold text-rose-200">Nothing left</span>
                  <span class="ml-1.5 text-slate-500">of {{ money(budget.totalBudget) }}</span>
                } @else {
                  <span class="text-2xl font-semibold text-slate-100">{{ money(budget.available) }}</span>
                  <span class="ml-1.5 text-slate-500">left of {{ money(budget.totalBudget) }}</span>
                }
              </p>
              <div class="text-right">
                @if (noAllowance()) {
                  <p class="font-mono text-[11px] text-slate-500">no limit to measure against</p>
                } @else if (overLimit()) {
                  <p class="font-mono text-[11px] text-rose-300">{{ money(overBy()) }} over the limit</p>
                } @else {
                  <p class="font-mono text-[11px] text-slate-500">{{ percentUsed() }}% used</p>
                }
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
                <dd class="mt-1 font-mono text-lg text-slate-100">{{ money(leftNow(budget.available)) }}</dd>
                <p class="mt-0.5 text-[11px] text-slate-500">
                  @if (noAllowance()) {
                    No allowance to spend.
                  } @else if (overLimit()) {
                    Nothing left; the next run is refused.
                  } @else {
                    What the next run can spend.
                  }
                </p>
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

        <!-- Asking for more: the people who cannot set a limit themselves -->
        @if (canRequest()) {
        <section class="panel overflow-hidden" #requestSection>
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-100">Ask for more allowance</p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                A manager reviews it. The increase only lands when they approve it.
              </p>
            </div>
          </div>

          <div class="grid gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <form (submit)="submitRequest($event)" class="space-y-3">
              <div>
                <label class="label" for="amount">How much more, in dollars</label>
                <input
                  id="amount"
                  type="text"
                  inputmode="decimal"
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
        }

        @if (canApprove()) {
          <app-pending-budget-requests
            [requests]="pendingRows()"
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
          <app-run-drawer
            mode="run"
            presentation="modal"
            [run]="run"
            [logUnavailable]="runLogMissing()"
            (closed)="closeRun()"
          />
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
  /** True when the row's numbers opened but the API had no step log behind them. */
  readonly runLogMissing = signal(false);

  readonly myRequests = signal<BudgetIncreaseRequest[]>([]);
  readonly myRequestsError = signal<string | null>(null);
  readonly pending = signal<PendingBudgetIncrease[]>([]);
  /** The crew, only so a pending request can name its requester. The API sends an id alone. */
  readonly crew = signal<CrewMember[]>([]);
  /** Each person's allowance, straight from GET /api/budgets. Manager only. */
  readonly crewBudgets = signal<UserBudget[]>([]);
  readonly pendingError = signal<string | null>(null);
  readonly busyRequest = signal<string | null>(null);
  readonly reviewError = signal<string | null>(null);
  readonly reviewNotice = signal<string | null>(null);

  readonly amount = signal('');
  readonly reason = signal('');
  readonly submitting = signal(false);
  readonly formError = signal<string | null>(null);
  readonly formNotice = signal<string | null>(null);

  readonly rows = computed(() => this.spend().slice(0, this.limit));
  readonly totalRows = computed(() => this.spend().length);

  readonly consumedPercent = computed(() => this.share(this.summary()?.consumed ?? 0));
  readonly reservedPercent = computed(() => this.share(this.summary()?.reserved ?? 0));
  readonly percentUsed = computed(() =>
    Math.min(100, Math.round(this.consumedPercent() + this.reservedPercent()))
  );

  /** A total of zero is not "0% used": there is no limit to measure anything against. */
  readonly noAllowance = computed(() => (this.summary()?.totalBudget ?? 0) <= 0);

  /** Spent and held together past the limit. The bar cannot show it, so the label says it. */
  readonly overLimit = computed(() => {
    const budget = this.summary();
    return budget !== null && budget.totalBudget > 0 && budget.consumed + budget.reserved > budget.totalBudget;
  });

  /** A negative remainder is not "minus eight hundredths left": it is nothing left. */
  leftNow(available: number): number {
    return this.overLimit() || this.noAllowance() ? 0 : available;
  }

  readonly overBy = computed(() => {
    const budget = this.summary();
    return budget ? Math.max(0, budget.consumed + budget.reserved - budget.totalBudget) : 0;
  });

  /** The manager holds the allowance for the whole crew, so this page is theirs to run. */
  readonly isManager = computed(() => this.auth.role() === 'Manager');

  /**
   * Who asks and who decides are different people, by construction.
   *
   * A technician or an engineer cannot set a limit, so they ask. A supervisor sets limits
   * directly on the accounts screen and never needs to ask, so they are the ones who decide.
   * A manager sets anyone's limit directly too, so they neither ask nor approve. Nobody can
   * approve their own request.
   */
  readonly canRequest = computed(() => {
    const role = this.auth.role();
    return role === 'Technician' || role === 'Engineer';
  });

  /** The manager decides on other people's requests, never their own. */
  readonly canApprove = computed(() => this.isManager());

  /** Pending requests with a name attached, resolved against the crew list. */
  readonly pendingRows = computed(() =>
    this.pending().map((request) => ({
      ...request,
      username: request.username?.trim() || this.nameFor(request.userId)
    }))
  );

  readonly canSubmit = computed(() => {
    const value = parseAmountInput(this.amount());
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
    if (this.canRequest() && this.route.snapshot.queryParamMap.get('request') === '1') {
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

    // The manager runs the crew's allowance rather than holding one, and asking for a budget of
    // their own would stop the page before the list they are here for.
    if (this.isManager()) {
      this.loading.set(false);
      this.loadCrew();
      this.loadCrewBudgets();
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
        if (this.canApprove()) {
          this.loadCrew();
          this.loadPending();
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

  private nameFor(userId: string): string {
    const member = this.crew().find((item) => item.id.toLowerCase() === userId.toLowerCase());
    return member?.username ?? `user ${shortId(userId, 6)}`;
  }

  /**
   * The crew with their allowance joined on. A login with no budget row yet is shown as such
   * rather than hidden: the manager is looking for people, not for budget rows.
   */
  readonly crewRows = computed(() =>
    this.crew().map((member) => {
      const budget = this.crewBudgets().find((row) => row.userId.toLowerCase() === member.id.toLowerCase());
      return {
        id: member.id,
        username: member.username,
        role: member.role,
        isActive: member.isActive,
        hasBudget: budget !== undefined,
        limit: budget?.totalLimit ?? 0,
        spent: budget?.consumed ?? 0,
        left: budget?.available ?? 0
      };
    })
  );

  loadCrewBudgets(): void {
    this.api.allBudgets().subscribe({
      next: (budgets) => this.crewBudgets.set(budgets),
      error: () => this.crewBudgets.set([])
    });
  }

  private loadCrew(): void {
    this.api.users().subscribe({
      next: (members) => this.crew.set(members),
      error: () => this.crew.set([])
    });
  }

  private loadPending(): void {
    this.api.pendingBudgetRequests().subscribe({
      // The API refuses an increase request from a manager or a supervisor, so one of theirs
      // should not exist to filter. It is filtered anyway: the screen keeps its own rule
      // rather than trusting the API to be the only thing that holds it.
      next: (requests) => this.pending.set(requests.filter((request) => !this.isMine(request.userId))),
      error: (error: unknown) => {
        this.pending.set([]);
        this.pendingError.set(describeError(error));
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

    this.api.requestBudgetIncrease(parseAmountInput(this.amount()), this.reason().trim()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.formNotice.set('Sent. A manager has to approve it before the allowance changes.');
        this.amount.set('');
        this.reason.set('');
        this.loadMyRequests();
        if (this.canApprove()) {
          this.loadCrew();
          this.loadPending();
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

  closeRun(): void {
    this.openRun.set(null);
    this.runLogMissing.set(false);
  }

  /**
   * A spend row carries the agent run that produced it. Rows written before the API recorded that
   * id carry none, and there is nothing honest to look up: the receipt is all there is. The panel
   * says so rather than asking for a log under an id that never named a run.
   */
  openRunDetail(row: RunHistory): void {
    this.runError.set(null);
    this.runLogMissing.set(false);
    if (!row.agentRunId) {
      this.runLogMissing.set(true);
      this.openRun.set({
        correlationId: row.agentRunId ?? '',
        status: row.status,
        startedAt: row.timestamp,
        endedAt: null,
        events: [],
        totalCostUsd: row.actualCost
      });
      return;
    }
    this.api.agentRun(row.agentRunId).subscribe({
      next: (run) => {
        this.runLogMissing.set(false);
        this.openRun.set(run);
      },
      error: () => {
        this.runLogMissing.set(true);
        this.openRun.set({
          correlationId: row.agentRunId ?? '',
          status: row.status,
          startedAt: row.timestamp,
          endedAt: null,
          events: [],
          totalCostUsd: row.actualCost
        });
      }
    });
  }

  private isMine(userId: string): boolean {
    const me = this.auth.userId();
    return me !== null && userId.toLowerCase() === me.toLowerCase();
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
