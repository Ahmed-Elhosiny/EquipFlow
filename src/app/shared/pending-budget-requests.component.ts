import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { formatDateTime, formatMoney, shortId } from '../core/format';
import { PendingBudgetIncrease } from '../core/models';

/**
 * The requests waiting on a manager or a supervisor.
 *
 * It lives in its own component because two roles see it and nothing else: a supervisor
 * never runs the AI, so this list is their whole budget screen, while a manager sees it
 * below their own numbers.
 */
@Component({
  selector: 'app-pending-budget-requests',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
        <div>
          <p class="text-sm font-semibold text-slate-100">{{ heading() }}</p>
          <p class="mt-0.5 text-[11px] text-slate-500">{{ blurb() }}</p>
        </div>
        @if (requests().length > 0) {
          <p class="font-mono text-[11px] text-slate-500">{{ requests().length }} waiting</p>
        }
      </div>

      @if (error()) {
        <p class="px-5 py-4 text-[13px] text-rose-200">{{ error() }}</p>
      } @else if (requests().length === 0) {
        <p class="px-5 py-6 text-[13px] text-slate-500">Nothing is waiting for a decision.</p>
      } @else {
        <ul class="divide-y divide-slate-800/70">
          @for (request of requests(); track request.id) {
            <li class="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
              <div class="min-w-0">
                <p class="text-[13px] font-medium text-slate-200">
                  {{ money(request.requestedAmount) }}
                  <span class="ml-1.5 font-mono text-[11px] text-slate-500">{{ requester(request) }}</span>
                </p>
                <p class="mt-1 text-[12px] leading-relaxed text-slate-400">{{ request.reason }}</p>
                <p class="mt-1 text-[11px] text-slate-500">Asked {{ when(request.createdAt) }}</p>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="btn-primary h-8 py-1 text-xs"
                  [disabled]="busyId() === request.id"
                  (click)="decide.emit({ request, approve: true })"
                >
                  Approve
                </button>
                <button
                  type="button"
                  class="btn-secondary h-8 py-1 text-xs"
                  [disabled]="busyId() === request.id"
                  (click)="decide.emit({ request, approve: false })"
                >
                  Reject
                </button>
              </div>
            </li>
          }
        </ul>
      }

      @if (reviewError()) {
        <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-rose-200">{{ reviewError() }}</p>
      }
      @if (notice()) {
        <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-emerald-200">{{ notice() }}</p>
      }
    </section>
  `
})
export class PendingBudgetRequestsComponent {
  readonly requests = input<PendingBudgetIncrease[]>([]);
  readonly error = input<string | null>(null);
  readonly reviewError = input<string | null>(null);
  readonly notice = input<string | null>(null);
  readonly busyId = input<string | null>(null);
  readonly heading = input('Requests waiting for you');
  readonly blurb = input("Approving raises that person's limit through the API. Rejecting leaves it as it is.");

  readonly decide = output<{ request: PendingBudgetIncrease; approve: boolean }>();

  money(value: number | null | undefined): string {
    return formatMoney(value);
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  /** A username once the API sends one, the short id until then. */
  requester(request: PendingBudgetIncrease): string {
    return request.username?.trim() || `user ${shortId(request.userId, 6)}`;
  }
}
