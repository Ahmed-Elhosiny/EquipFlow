import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { actorLabel, formatDateTime } from '../core/format';
import { WorkOrder } from '../core/models';
import { map } from 'rxjs/operators';
import { StatusBadgeComponent } from '../shared/status-badge.component';

type FilterKey = 'all' | 'Draft' | 'PendingApproval' | 'Approved' | 'Rejected' | 'Dispatched';

@Component({
  selector: 'app-work-orders-page',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">{{ auth.canDecideWorkOrders() ? 'Approval queue' : 'Maintenance workflow' }}</p>
          <h1 class="page-title mt-1">{{ auth.canDecideWorkOrders() ? 'Waiting for your decision' : 'Work orders' }}</h1>
          <p class="page-sub max-w-2xl">
            @if (auth.canDecideWorkOrders()) {
              Everything the crew has submitted, with your queue as the default. Open one to approve it or send it
              back, and use the filters to find a machine or a line.
            } @else if (auth.canRunCrew()) {
              Every order on the plant, from a draft to a dispatched repair. You decide what happens to an approved
              one: dispatch it to the floor, or cancel it.
            } @else {
              A work order starts as a draft. Add the required safety steps and complete them before sending it for
              approval. An engineer or a supervisor approves it, and a supervisor sends it to the floor.
            }
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button type="button" class="btn-secondary" (click)="load()" [disabled]="loading()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
              <path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            Refresh
          </button>
          @if (auth.canRaiseWorkOrder()) {
            <a routerLink="/work-orders/new" class="btn-primary">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
                <path d="M12 5v14M5 12h14" stroke-linecap="round" />
              </svg>
              New work order
            </a>
          }
        </div>
      </header>

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{{ error() }}</div>
      }

      <div class="flex flex-wrap items-center gap-1.5">
          @for (filter of filters; track filter.key) {
            <button
              type="button"
              (click)="selectFilter(filter.key)"
              class="rounded-lg border px-3 py-1.5 text-xs font-medium transition"
              [class]="
                activeFilter() === filter.key
                  ? 'border-amber-400/50 bg-amber-400/10 text-amber-200'
                  : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              "
            >
              {{ filter.label }}
              @if (!canSeeFleet()) {
                <span class="ml-1 font-mono text-[10px] text-slate-500">{{ countFor(filter.key) }}</span>
              }
            </button>
          }
      </div>

      @if (canSeeFleet()) {
        <div class="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3">
          <label class="flex items-center gap-2 text-[12px] text-slate-400">
            Whose
            <select
              class="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[12px] text-slate-200"
              [value]="scope()"
              (change)="setScope($any($event.target).value)"
            >
              <option value="everyone">Everyone</option>
              <option value="mine">Mine</option>
            </select>
          </label>
          <label class="flex min-w-0 flex-1 items-center gap-2 text-[12px] text-slate-400">
            Machine
            <input
              type="text"
              class="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[12px] text-slate-200"
              placeholder="Tag, asset number or part of the name"
              [value]="machine()"
              (input)="setMachine($any($event.target).value)"
            />
          </label>
          <button type="button" class="btn-secondary h-8 py-1 text-xs" (click)="load()" [disabled]="loading()">Apply</button>
        </div>
      }

      @if (loading()) {
        <div class="space-y-3">
          @for (placeholder of [1, 2, 3]; track placeholder) {
            <div class="panel panel-pad">
              <div class="skeleton h-4 w-1/3"></div>
              <div class="skeleton mt-3 h-3 w-2/3"></div>
              <div class="skeleton mt-2 h-3 w-1/2"></div>
            </div>
          }
        </div>
      } @else if (visibleOrders().length === 0) {
        <div class="panel flex flex-col items-center justify-center px-6 py-16 text-center">
          <span class="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800/70 text-slate-500">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="h-6 w-6">
              <path d="M7 3h7l4 4v14H7V3Zm7 1.5V8h3.5" stroke-linejoin="round" />
            </svg>
          </span>
          <p class="mt-4 text-sm font-medium text-slate-200">
            {{ emptyTitle() }}
          </p>
          <p class="mt-1 max-w-sm text-[13px] leading-relaxed text-slate-500">
            {{ emptyDetail() }}
          </p>
          @if (auth.canUseAi() && showsCreateActions()) {
            <div class="mt-5 flex gap-2">
              @if (auth.canRaiseWorkOrder()) {
                <a routerLink="/work-orders/new" class="btn-secondary">Create manually</a>
              }
              <a routerLink="/diagnose" class="btn-primary">Start diagnosis</a>
            </div>
          }
        </div>
      } @else {
        <ul class="space-y-3">
          @for (order of visibleOrders(); track order.id) {
            <li>
              <a
                [routerLink]="['/work-orders', order.id]"
                class="panel group block px-5 py-4 transition hover:border-slate-700 hover:bg-slate-900/70"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="truncate text-[15px] font-medium text-slate-100">{{ order.title }}</p>
                    <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span class="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-slate-300">{{ order.equipmentName }}</span>
                      @if (order.equipmentAssetNumber) {
                        <span class="font-mono">{{ order.equipmentAssetNumber }}</span>
                      }
                      @if (order.location) {
                        <span>{{ order.location }}</span>
                      }
                      <span>created {{ when(order.createdAtUtc) }}</span>
                      <span>by {{ actor(order.createdBy, order.createdByUsername) }}</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-3">
                    <app-status-badge [status]="order.status" />
                    <span class="text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-300">→</span>
                  </div>
                </div>

                <p class="mt-2.5 line-clamp-2 max-w-3xl text-[13px] leading-relaxed text-slate-400">{{ order.symptom }}</p>

                <div class="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800/70 pt-2.5 text-[11px] text-slate-500">
                  <span class="inline-flex items-center gap-1.5">
                    <span class="h-1.5 w-1.5 rounded-full" [class]="safetyDone(order) ? 'bg-emerald-400' : 'bg-amber-400'"></span>
                    {{ safetyLabel(order) }}
                  </span>
                  @if (order.approvalActions.length > 0) {
                    <span>{{ order.approvalActions.length }} {{ order.approvalActions.length === 1 ? 'update' : 'updates' }}</span>
                  }
                </div>
              </a>
            </li>
          }
        </ul>
      }

    </div>
  `
})
export class WorkOrdersPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly filters: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'Draft', label: 'Draft' },
    { key: 'PendingApproval', label: 'Pending approval' },
    { key: 'Approved', label: 'Approved' },
    { key: 'Rejected', label: 'Rejected' },
    { key: 'Dispatched', label: 'Dispatched' }
  ];

  readonly workOrders = signal<WorkOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  /** The engineer and the supervisor see every line; a technician sees what he raised. */
  readonly canSeeFleet = computed(() => this.auth.canDecideWorkOrders() || this.auth.canRunCrew());

  /**
   * The engineer opens on his queue, because approving is the job. The supervisor opens on everything,
   * because he runs the crew. A technician has one list, so the filter starts at all of it.
   */
  readonly activeFilter = signal<FilterKey>(this.auth.canDecideWorkOrders() ? 'PendingApproval' : 'all');
  readonly scope = signal<'everyone' | 'mine'>('everyone');
  readonly machine = signal('');

  readonly visibleOrders = computed(() => {
    const filter = this.activeFilter();
    const orders = this.workOrders();
    if (this.canSeeFleet()) {
      // The server already filtered, so what arrived is what is shown.
      return orders;
    }
    return filter === 'all' ? orders : orders.filter((order) => order.status === filter);
  });

  /**
   * The empty state belongs to the filter that produced it. "Nothing is waiting for your decision" is
   * the approval queue's sentence and is wrong under the Draft tab, where the true answer is that no
   * draft of yours exists, not that nobody submitted anything.
   */
  readonly emptyTitle = computed(() => {
    const filter = this.activeFilter();
    if (filter === 'Draft') {
      return 'No drafts of yours';
    }
    if (this.machine().trim().length > 0) {
      return 'Nothing matches that machine';
    }
    if (filter !== 'all') {
      return `No ${this.labelFor(filter).toLowerCase()} orders`;
    }
    if (this.scope() === 'mine') {
      return 'Nothing of yours here';
    }
    return this.auth.canDecideWorkOrders() ? 'Nothing waiting for your decision' : 'No work orders yet';
  });

  readonly emptyDetail = computed(() => {
    const machine = this.machine().trim();
    if (machine.length > 0) {
      return `No order on "${machine}" with these filters. Clear the machine to see the rest.`;
    }
    if (this.activeFilter() === 'Draft') {
      return 'A draft belongs to the person writing it until it is submitted, so only your own appear here. Widen the status filter to see the rest.';
    }
    if (this.activeFilter() !== 'all') {
      return 'No order is in this state with these filters. Widen the status filter to see the rest.';
    }
    if (this.scope() === 'mine') {
      return 'Nothing raised by you with these filters. Switch to Everyone to see the plant.';
    }
    if (this.auth.canDecideWorkOrders()) {
      return 'Nothing has been submitted for a decision yet.';
    }
    if (this.auth.canRunCrew()) {
      return 'Nothing on the plant matches these filters.';
    }
    return 'Create a work order to record a repair or inspection, or start a diagnosis to draft one.';
  });

  /** The create buttons belong to "you have nothing at all", not to an empty filter. */
  readonly showsCreateActions = computed(
    () => this.activeFilter() === 'all' && this.machine().trim().length === 0 && this.scope() !== 'mine'
  );

  labelFor(filter: FilterKey): string {
    return this.filters.find((entry) => entry.key === filter)?.label ?? 'work';
  }

  ngOnInit(): void {
    this.load();
  }

  setScope(value: string): void {
    this.scope.set(value === 'mine' ? 'mine' : 'everyone');
    this.load();
  }

  setMachine(value: string): void {
    this.machine.set(value);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    const filter = this.activeFilter();

    // The approval queue is routed, not a status filter: it is the orders waiting on this caller,
    // which excludes their own and whatever waits on the other approving role. Reading it as
    // "every PendingApproval row" would list work this person cannot act on.
    if (this.canSeeFleet() && filter === 'PendingApproval' && this.auth.canDecideWorkOrders()) {
      this.api.pendingApprovals().subscribe({
        next: (orders) => {
          this.workOrders.set(this.narrowQueue(orders));
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(describeError(error));
        }
      });
      return;
    }

    const request = this.canSeeFleet()
      ? this.api
          .fleetWorkOrders({
            status: filter === 'all' ? undefined : filter,
            createdBy: this.scope() === 'mine' ? 'me' : undefined,
            equipment: this.machine().trim() || undefined,
            page: 1,
            pageSize: 100
          })
          .pipe(map((page) => page.items))
      : this.api.myWorkOrders();

    request.subscribe({
      next: (orders) => {
        this.workOrders.set(orders);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  /** The routed queue still answers to the machine box, and to nothing else: it is never "mine". */
  private narrowQueue(orders: WorkOrder[]): WorkOrder[] {
    if (this.scope() === 'mine') {
      return [];
    }
    const machine = this.machine().trim().toLowerCase();
    if (!machine) {
      return orders;
    }
    return orders.filter(
      (order) =>
        (order.equipmentName ?? '').toLowerCase().includes(machine) ||
        (order.equipmentAssetNumber ?? '').toLowerCase().includes(machine)
    );
  }

  selectFilter(key: FilterKey): void {
    this.activeFilter.set(key);
    if (this.canSeeFleet()) {
      this.load();
    }
  }

  countFor(key: FilterKey): number {
    const orders = this.workOrders();
    return key === 'all' ? orders.length : orders.filter((order) => order.status === key).length;
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  actor(userId: string, username?: string | null): string {
    return actorLabel(userId, this.auth.userId(), username);
  }

  safetyDone(order: WorkOrder): boolean {
    const mandatory = order.safetyPrerequisites.filter((item) => item.isMandatory);
    return mandatory.length > 0 && mandatory.every((item) => !!item.completedAtUtc);
  }

  safetyLabel(order: WorkOrder): string {
    const all = order.safetyPrerequisites;
    if (all.length === 0) {
      return 'No safety steps yet';
    }

    const done = all.filter((item) => !!item.completedAtUtc).length;
    return `${done}/${all.length} safety steps done`;
  }

}
