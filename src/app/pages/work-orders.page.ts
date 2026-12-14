import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { actorLabel, allowanceRequesterName, formatDateTime, formatMoney } from '../core/format';
import { AllowanceRequestSummary, WorkOrder } from '../core/models';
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
          <p class="eyebrow">{{ auth.isSupervisor() ? 'Supervisor queue' : 'Maintenance workflow' }}</p>
          <h1 class="page-title mt-1">{{ auth.isSupervisor() ? 'Waiting for your decision' : 'Work orders' }}</h1>
          <p class="page-sub max-w-2xl">
            @if (auth.isSupervisor()) {
              Everything a technician, engineer or manager has submitted. Open one to approve, return for changes, or
              send it to the floor. Approved work orders stay open on their detail page after you decide.
            } @else {
              A work order starts as a draft. Add the required safety steps and complete them before sending it for
              approval. Only a supervisor can approve or send work to the floor.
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
          @if (auth.canUseAi()) {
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

      @if (!auth.isSupervisor() && workOrders().length > 0) {
        <div class="flex flex-wrap items-center gap-1.5">
          @for (filter of filters; track filter.key) {
            <button
              type="button"
              (click)="activeFilter.set(filter.key)"
              class="rounded-lg border px-3 py-1.5 text-xs font-medium transition"
              [class]="
                activeFilter() === filter.key
                  ? 'border-amber-400/50 bg-amber-400/10 text-amber-200'
                  : 'border-slate-800 bg-slate-900/40 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              "
            >
              {{ filter.label }}
              <span class="ml-1 font-mono text-[10px] text-slate-500">{{ countFor(filter.key) }}</span>
            </button>
          }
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
            {{ auth.isSupervisor() ? 'Nothing waiting for approval' : 'No work orders yet' }}
          </p>
          <p class="mt-1 max-w-sm text-[13px] leading-relaxed text-slate-500">
            @if (auth.isSupervisor()) {
              Submitted work orders appear here. Use Switch user to view the technician's work and create one.
            } @else {
              Create a work order to record a repair or inspection, or start a diagnosis to draft one.
            }
          </p>
          @if (auth.canUseAi()) {
            <div class="mt-5 flex gap-2">
              <a routerLink="/work-orders/new" class="btn-secondary">Create manually</a>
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
                      <span>by {{ actor(order.createdBy) }}</span>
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

      @if (canReviewAllowanceRequests()) {
        <section class="panel overflow-hidden" aria-labelledby="allowance-requests-title">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <h2 id="allowance-requests-title" class="text-sm font-semibold text-slate-100">Allowance requests</h2>
            <p class="mt-1 text-[11px] text-slate-500">People asking for a bigger monthly allowance.</p>
          </div>

          @if (allowanceReviewError()) {
            <p class="px-5 py-3 text-sm text-rose-300" role="alert">{{ allowanceReviewError() }}</p>
          }

          @if (allowanceRequestsError()) {
            <p class="px-5 py-4 text-sm text-rose-300" role="alert">{{ allowanceRequestsError() }}</p>
          } @else if (allowanceRequestsLoading()) {
            <p class="px-5 py-4 text-sm text-slate-400" role="status">Loading requests…</p>
          } @else if (allowanceRequests().length === 0) {
            <p class="px-5 py-6 text-sm text-slate-400">No allowance requests waiting.</p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (request of allowanceRequests(); track request.id) {
                <li class="flex flex-wrap items-start gap-x-5 gap-y-3 px-5 py-4">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p class="text-sm font-medium text-slate-100">{{ requesterName(request.userId) }}</p>
                      <p class="font-mono text-sm text-amber-200">{{ money(request.requestedAmount) }}</p>
                    </div>
                    <p class="mt-1 whitespace-pre-wrap break-words text-[12px] text-slate-400">{{ request.reason }}</p>
                    <time class="mt-2 block text-[11px] text-slate-500" [attr.datetime]="request.createdAt">
                      {{ when(request.createdAt) }}
                    </time>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      type="button"
                      class="btn-primary"
                      [disabled]="reviewingAllowanceRequestId() !== null || allowanceRequestsLoading()"
                      (click)="reviewAllowanceRequest(request.id, true)"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      class="btn-secondary"
                      [disabled]="reviewingAllowanceRequestId() !== null || allowanceRequestsLoading()"
                      (click)="reviewAllowanceRequest(request.id, false)"
                    >
                      Turn down
                    </button>
                  </div>
                </li>
              }
            </ul>
          }
        </section>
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
  readonly activeFilter = signal<FilterKey>('all');
  readonly allowanceRequests = signal<AllowanceRequestSummary[]>([]);
  readonly allowanceRequestsLoading = signal(true);
  readonly allowanceRequestsError = signal<string | null>(null);
  readonly allowanceReviewError = signal<string | null>(null);
  readonly reviewingAllowanceRequestId = signal<string | null>(null);

  readonly canReviewAllowanceRequests = computed(() => {
    const role = this.auth.role();
    return role === 'Supervisor' || role === 'Manager';
  });

  readonly visibleOrders = computed(() => {
    const filter = this.activeFilter();
    const orders = this.workOrders();
    return filter === 'all' ? orders : orders.filter((order) => order.status === filter);
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    if (this.canReviewAllowanceRequests()) {
      this.loadAllowanceRequests();
    }

    const request = this.auth.isSupervisor() ? this.api.pendingApprovals() : this.api.myWorkOrders();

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

  countFor(key: FilterKey): number {
    const orders = this.workOrders();
    return key === 'all' ? orders.length : orders.filter((order) => order.status === key).length;
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  actor(userId: string): string {
    return actorLabel(userId, this.auth.userId());
  }

  requesterName(userId: string): string {
    return allowanceRequesterName(userId);
  }

  money(amount: number): string {
    return formatMoney(amount);
  }

  reviewAllowanceRequest(id: string, isApproved: boolean): void {
    if (this.reviewingAllowanceRequestId() !== null) {
      return;
    }

    this.reviewingAllowanceRequestId.set(id);
    this.allowanceReviewError.set(null);
    this.api.reviewAllowanceRequest(id, isApproved).subscribe({
      next: () => {
        this.allowanceRequests.update((requests) => requests.filter((request) => request.id !== id));
        this.reviewingAllowanceRequestId.set(null);
        this.loadAllowanceRequests();
      },
      error: (error: unknown) => {
        this.reviewingAllowanceRequestId.set(null);
        this.allowanceReviewError.set(describeError(error));
      }
    });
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

  private loadAllowanceRequests(): void {
    this.allowanceRequestsLoading.set(true);
    this.allowanceRequestsError.set(null);
    this.api.pendingAllowanceRequests().subscribe({
      next: (requests) => {
        this.allowanceRequests.set(requests);
        this.allowanceRequestsLoading.set(false);
      },
      error: (error: unknown) => {
        this.allowanceRequestsLoading.set(false);
        this.allowanceRequestsError.set(describeError(error));
      }
    });
  }
}
