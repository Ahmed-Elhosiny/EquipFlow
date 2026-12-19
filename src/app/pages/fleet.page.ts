import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime } from '../core/format';
import { PagedWorkOrders, WorkOrder, WorkOrderStatus } from '../core/models';
import { StatusBadgeComponent } from '../shared/status-badge.component';

type Mode = 'fleet' | 'decisions';

const STATUSES: WorkOrderStatus[] = [
  'Draft',
  'PendingApproval',
  'Approved',
  'Rejected',
  'Dispatched',
  'Cancelled'
];

/** The two states the API will cancel; everything else comes back 409 and is shown as it says. */
const CANCELLABLE: WorkOrderStatus[] = ['PendingApproval', 'Approved'];

/**
 * Work orders across the whole fleet, filtered and paged on the server.
 *
 * mode=fleet is the manager's view of everything; mode=decisions is the supervisor's own record
 * of what they decided, so an order does not vanish once it leaves the pending queue.
 */
@Component({
  selector: 'app-fleet-page',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">{{ mode === 'decisions' ? 'Supervisor record' : 'Fleet' }}</p>
          <h1 class="page-title mt-1">{{ mode === 'decisions' ? 'What you decided' : 'Every work order' }}</h1>
          <p class="page-sub max-w-2xl">
            @if (mode === 'decisions') {
              Every order you approved, rejected or cancelled, with the one still open to you. It stays here after
              it leaves the pending queue.
            } @else {
              Every work order anyone raised, filtered and paged on the server. Open one to see its safety record
              and audit trail.
            }
          </p>
        </div>

        <button type="button" class="btn-secondary" (click)="load(1)" [disabled]="loading()">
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

      <section class="panel panel-pad">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label class="label" for="f-status">Status</label>
            <select id="f-status" class="input" [value]="status()" (change)="setStatus(valueOf($event))">
              <option value="">Any status</option>
              @for (option of statuses; track option) {
                <option [value]="option">{{ label(option) }}</option>
              }
            </select>
          </div>
          <div>
            <label class="label" for="f-equipment">Machine</label>
            <input
              id="f-equipment"
              class="input"
              type="text"
              placeholder="P-101 or SN-P101"
              [value]="equipment()"
              (input)="equipment.set(valueOf($event))"
              (keydown.enter)="load(1)"
            />
          </div>
          <div>
            <label class="label" for="f-from">Raised from</label>
            <input id="f-from" class="input" type="date" [value]="createdFrom()" (change)="createdFrom.set(valueOf($event)); load(1)" />
          </div>
          <div>
            <label class="label" for="f-to">Raised to</label>
            <input id="f-to" class="input" type="date" [value]="createdTo()" (change)="createdTo.set(valueOf($event)); load(1)" />
          </div>
        </div>

        <div class="mt-3 flex flex-wrap items-center gap-3">
          <label class="flex items-center gap-2 text-[12.5px] text-slate-400">
            <input
              type="checkbox"
              class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900"
              [checked]="mineOnly()"
              (change)="mineOnly.set(checkedOf($event)); load(1)"
            />
            Only what I raised
          </label>
          @if (mode === 'fleet') {
            <label class="flex items-center gap-2 text-[12.5px] text-slate-400">
              <input
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900"
                [checked]="decidedByMe()"
                (change)="decidedByMe.set(checkedOf($event)); load(1)"
              />
              Only what I decided
            </label>
          }
          <button type="button" class="btn-secondary h-8 py-1 text-xs" (click)="load(1)" [disabled]="loading()">Apply</button>
          @if (anyFilter()) {
            <button type="button" class="text-[12px] text-slate-400 underline underline-offset-2 hover:text-slate-200" (click)="clear()">
              Clear the filters
            </button>
          }
        </div>
      </section>

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      }

      <section class="panel overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
          <div>
            <p class="text-sm font-semibold text-slate-100">
              {{ page()?.totalCount ?? 0 }} {{ (page()?.totalCount ?? 0) === 1 ? 'work order' : 'work orders' }}
            </p>
            <p class="mt-0.5 text-[11px] text-slate-500">Newest first. Filtered and paged by the API, not in the browser.</p>
          </div>
          @if (notice()) {
            <p class="text-[12px] text-emerald-200">{{ notice() }}</p>
          }
        </div>

        @if (loading()) {
          <div class="space-y-3 px-5 py-5" role="status" aria-busy="true" aria-label="Loading work orders">
            <div class="skeleton h-4 w-2/3"></div>
            <div class="skeleton h-3 w-1/3"></div>
            <div class="skeleton h-3 w-1/2"></div>
          </div>
        } @else if (rows().length === 0) {
          <p class="px-5 py-8 text-[13px] leading-relaxed text-slate-500">
            @if (anyFilter()) {
              Nothing matches these filters.
            } @else if (mode === 'decisions') {
              You have not decided on a work order yet. Approve or reject one and it appears here.
            } @else {
              No work orders exist yet.
            }
          </p>
        } @else {
          <ul class="divide-y divide-slate-800/70">
            @for (order of rows(); track order.id) {
              <li class="px-5 py-3.5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <a [routerLink]="['/work-orders', order.id]" class="min-w-0 flex-1 group">
                    <p class="text-[13.5px] font-medium text-slate-200 group-hover:text-amber-200">{{ order.title }}</p>
                    <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
                      <span class="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-slate-300">{{ order.equipmentName }}</span>
                      <span>raised {{ when(order.createdAtUtc) }}</span>
                      @if (order.decisionAtUtc) {
                        <span>decided {{ when(order.decisionAtUtc) }}</span>
                      }
                    </p>
                  </a>
                  <div class="flex items-center gap-2">
                    <app-status-badge [status]="order.status" />
                    @if (canCancel(order)) {
                      <button
                        type="button"
                        class="btn-secondary h-8 py-1 text-xs"
                        [disabled]="cancelling() === order.id"
                        (click)="startCancel(order)"
                      >
                        Cancel
                      </button>
                    }
                  </div>
                </div>

                @if (cancelTarget()?.id === order.id) {
                  <div class="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/5 px-3 py-3">
                    <p class="text-[12.5px] text-amber-100">
                      Cancel "{{ order.title }}"? It leaves the queue and stays in the record.
                    </p>
                    <label class="label mt-2" for="cancel-comment">Reason (optional)</label>
                    <input
                      id="cancel-comment"
                      class="input"
                      type="text"
                      placeholder="Duplicate of WO-1042"
                      [value]="cancelComment()"
                      (input)="cancelComment.set(valueOf($event))"
                    />
                    <div class="mt-2 flex items-center gap-2">
                      <button type="button" class="btn-primary h-8 py-1 text-xs" [disabled]="cancelling() === order.id" (click)="confirmCancel(order)">
                        @if (cancelling() === order.id) {
                          Cancelling
                        } @else {
                          Cancel the work order
                        }
                      </button>
                      <button type="button" class="btn-secondary h-8 py-1 text-xs" (click)="cancelTarget.set(null)">Keep it</button>
                    </div>
                  </div>
                }
              </li>
            }
          </ul>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 px-5 py-3">
            <p class="font-mono text-[11px] text-slate-500">
              page {{ page()?.page ?? 1 }} of {{ page()?.totalPages || 1 }}
            </p>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="btn-secondary h-8 py-1 text-xs"
                [disabled]="!hasPrevious() || loading()"
                (click)="load((page()?.page ?? 1) - 1)"
              >
                Previous
              </button>
              <button
                type="button"
                class="btn-secondary h-8 py-1 text-xs"
                [disabled]="!hasNext() || loading()"
                (click)="load((page()?.page ?? 1) + 1)"
              >
                Next
              </button>
            </div>
          </div>
        }

        @if (cancelError()) {
          <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-rose-200">{{ cancelError() }}</p>
        }
      </section>
    </div>
  `
})
export class FleetPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly statuses = STATUSES;
  readonly mode: Mode = (this.route.snapshot.data['mode'] as Mode) ?? 'fleet';

  readonly status = signal<WorkOrderStatus | ''>('');
  readonly equipment = signal('');
  readonly createdFrom = signal('');
  readonly createdTo = signal('');
  readonly mineOnly = signal(false);
  readonly decidedByMe = signal(this.mode === 'decisions');

  readonly page = signal<PagedWorkOrders | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly cancelTarget = signal<WorkOrder | null>(null);
  readonly cancelComment = signal('');
  readonly cancelling = signal<string | null>(null);
  readonly cancelError = signal<string | null>(null);

  readonly rows = computed(() => this.page()?.items ?? []);

  readonly anyFilter = computed(
    () =>
      this.status() !== '' ||
      this.equipment().trim() !== '' ||
      this.createdFrom() !== '' ||
      this.createdTo() !== '' ||
      this.mineOnly() ||
      (this.mode === 'fleet' && this.decidedByMe())
  );

  readonly hasPrevious = computed(() => (this.page()?.page ?? 1) > 1);
  readonly hasNext = computed(() => {
    const page = this.page();
    return !!page && page.page < page.totalPages;
  });

  ngOnInit(): void {
    this.load(1);
  }

  load(pageNumber: number): void {
    // The notice from a cancel is set by the caller and must survive the reload it triggers.
    this.loading.set(true);
    this.error.set(null);
    this.cancelTarget.set(null);

    this.api
      .fleetWorkOrders({
        status: this.status() || undefined,
        equipment: this.equipment().trim() || undefined,
        createdBy: this.mineOnly() ? 'me' : undefined,
        decidedBy: this.mode === 'decisions' || this.decidedByMe() ? 'me' : undefined,
        createdFrom: this.createdFrom() || undefined,
        createdTo: this.createdTo() || undefined,
        page: pageNumber,
        pageSize: 20
      })
      .subscribe({
        next: (result) => {
          this.page.set(result);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.error.set(describeError(error));
        }
      });
  }

  clear(): void {
    this.status.set('');
    this.equipment.set('');
    this.createdFrom.set('');
    this.createdTo.set('');
    this.mineOnly.set(false);
    this.decidedByMe.set(this.mode === 'decisions');
    this.load(1);
  }

  /** Only a supervisor may cancel, and only from a state the API will accept. */
  canCancel(order: WorkOrder): boolean {
    return this.auth.isSupervisor() && CANCELLABLE.includes(order.status);
  }

  startCancel(order: WorkOrder): void {
    this.cancelError.set(null);
    this.cancelComment.set('');
    this.cancelTarget.set(order);
  }

  confirmCancel(order: WorkOrder): void {
    if (this.cancelling()) {
      return;
    }

    this.cancelling.set(order.id);
    this.cancelError.set(null);

    this.api.cancelWorkOrder(order.id, this.cancelComment().trim() || null).subscribe({
      next: () => {
        this.cancelling.set(null);
        this.cancelTarget.set(null);
        this.notice.set('Cancelled. It stays in the record with the reason you gave.');
        this.load(this.page()?.page ?? 1);
      },
      error: (error: unknown) => {
        this.cancelling.set(null);
        // The API answers 409 with a sentence in the body; show that rather than a generic failure.
        this.cancelError.set(describeError(error));
        this.load(this.page()?.page ?? 1);
      }
    });
  }

  setStatus(value: string): void {
    this.status.set(value === '' ? '' : (value as WorkOrderStatus));
    this.load(1);
  }

  label(status: WorkOrderStatus): string {
    return status === 'PendingApproval' ? 'Pending approval' : status;
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  checkedOf(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
