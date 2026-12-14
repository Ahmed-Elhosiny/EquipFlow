import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime } from '../core/format';
import { Equipment, WorkOrder } from '../core/models';
import { StatusBadgeComponent } from '../shared/status-badge.component';

@Component({
  selector: 'app-machine-detail-page',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      @if (loadingMachine()) {
        <section class="panel panel-pad space-y-3" role="status" aria-busy="true" aria-label="Loading machine">
          <div class="skeleton h-7 w-2/3"></div>
          <div class="skeleton h-3 w-1/3"></div>
        </section>
      } @else if (machineError()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ machineError() }}
        </div>
      } @else if (machine(); as item) {
        <section class="panel panel-pad">
          <a routerLink="/machines" class="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-slate-300">
            <span aria-hidden="true">←</span> Machines
          </a>
          <div class="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <h1 class="page-title">{{ item.name }}</h1>
              <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
                <span>Asset number <span class="font-mono text-slate-300">{{ item.serialNumber || '—' }}</span></span>
                <span>Line <span class="text-slate-300">{{ item.line || '—' }}</span></span>
              </div>
            </div>
            @if (auth.canUseAi()) {
              <div class="flex flex-wrap gap-2">
                <button type="button" class="btn-secondary" (click)="askAboutMachine(item)">Ask about this machine</button>
                <button type="button" class="btn-primary" (click)="diagnoseMachine(item)">Diagnose this machine</button>
              </div>
            }
          </div>
        </section>

        <section class="panel overflow-hidden">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <h2 class="text-sm font-semibold text-slate-100">Maintenance history</h2>
            <p class="mt-0.5 text-[11px] text-slate-500">Raised on this machine</p>
          </div>
          @if (loadingMaintenance()) {
            <div class="space-y-3 px-5 py-4" role="status" aria-busy="true" aria-label="Loading maintenance history">
              <div class="skeleton h-4 w-1/2"></div>
              <div class="skeleton h-3 w-1/3"></div>
            </div>
          } @else if (maintenanceError()) {
            <p class="px-5 py-4 text-[13px] text-rose-200">{{ maintenanceError() }}</p>
          } @else if (maintenanceHistory().length === 0) {
            <p class="px-5 py-5 text-[13px] text-slate-500">No maintenance recorded on this machine yet.</p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (order of maintenanceHistory(); track order.id) {
                <li>
                  <a
                    [routerLink]="['/work-orders', order.id]"
                    class="block px-5 py-3.5 transition hover:bg-slate-900/50"
                  >
                    <div class="flex flex-wrap items-start justify-between gap-3">
                      <span class="text-[13px] font-medium text-slate-200">{{ order.title }}</span>
                      <app-status-badge [status]="order.status" />
                    </div>
                    <p class="mt-1.5 text-[11px] text-slate-500">{{ when(order.createdAtUtc) }}</p>
                    @if (order.decisionComment) {
                      <p class="mt-2 border-l-2 border-slate-700 pl-2.5 text-[12px] italic leading-relaxed text-slate-400">
                        {{ order.decisionComment }}
                      </p>
                    }
                  </a>
                </li>
              }
            </ul>
          }
        </section>

        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <h2 class="text-sm font-semibold text-slate-100">Open work</h2>
            @if (auth.canUseAi()) {
              <button type="button" class="btn-secondary h-8 py-1 text-xs" (click)="newWorkOrder(item)">
                New work order
              </button>
            }
          </div>
          @if (loadingWorkOrders()) {
            <div class="space-y-3 px-5 py-4" role="status" aria-busy="true" aria-label="Loading open work">
              <div class="skeleton h-4 w-1/2"></div>
              <div class="skeleton h-3 w-1/3"></div>
            </div>
          } @else if (workOrdersError()) {
            <p class="px-5 py-4 text-[13px] text-rose-200">{{ workOrdersError() }}</p>
          } @else if (openWork().length === 0) {
            <p class="px-5 py-5 text-[13px] text-slate-500">Nothing open on this machine.</p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (order of openWork(); track order.id) {
                <li>
                  <a
                    [routerLink]="['/work-orders', order.id]"
                    class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-900/50"
                  >
                    <span class="text-[13px] font-medium text-slate-200">{{ order.title }}</span>
                    <app-status-badge [status]="order.status" />
                  </a>
                </li>
              }
            </ul>
          }
        </section>
      }
    </div>
  `
})
export class MachineDetailPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly machine = signal<Equipment | null>(null);
  readonly maintenance = signal<WorkOrder[]>([]);
  readonly workOrders = signal<WorkOrder[]>([]);
  readonly loadingMachine = signal(true);
  readonly loadingMaintenance = signal(true);
  readonly loadingWorkOrders = signal(true);
  readonly machineError = signal<string | null>(null);
  readonly maintenanceError = signal<string | null>(null);
  readonly workOrdersError = signal<string | null>(null);

  readonly maintenanceHistory = computed(() =>
    [...this.maintenance()].sort(
      (first, second) => Date.parse(second.createdAtUtc) - Date.parse(first.createdAtUtc)
    )
  );

  readonly openWork = computed(() => {
    const name = this.machine()?.name;
    return name
      ? this.workOrders().filter((order) => order.equipmentName === name && order.status !== 'Dispatched')
      : [];
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.machineError.set('We could not find this machine.');
      this.loadingMachine.set(false);
      this.loadingMaintenance.set(false);
      this.loadingWorkOrders.set(false);
      return;
    }

    this.api.equipmentDetail(id).subscribe({
      next: (machine) => {
        this.machine.set(machine);
        this.loadingMachine.set(false);
      },
      error: (error: unknown) => {
        this.loadingMachine.set(false);
        this.machineError.set(describeError(error));
      }
    });

    this.api.equipmentMaintenance(id).subscribe({
      next: (orders) => {
        this.maintenance.set(orders);
        this.loadingMaintenance.set(false);
      },
      error: (error: unknown) => {
        this.loadingMaintenance.set(false);
        this.maintenanceError.set(describeError(error));
      }
    });

    this.api.myWorkOrders().subscribe({
      next: (orders) => {
        this.workOrders.set(orders);
        this.loadingWorkOrders.set(false);
      },
      error: (error: unknown) => {
        this.loadingWorkOrders.set(false);
        this.workOrdersError.set(describeError(error));
      }
    });
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  askAboutMachine(machine: Equipment): void {
    void this.router.navigate(['/ask'], { queryParams: { question: machine.name } });
  }

  diagnoseMachine(machine: Equipment): void {
    void this.router.navigate(['/diagnose'], { queryParams: { machine: machine.name } });
  }

  newWorkOrder(machine: Equipment): void {
    void this.router.navigate(['/work-orders/new'], {
      queryParams: { equipment: machine.name, assetNumber: machine.serialNumber ?? '' }
    });
  }
}
