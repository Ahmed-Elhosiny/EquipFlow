import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { formatMoney } from '../core/format';
import { BudgetRefusal } from '../core/models';

@Component({
  selector: 'app-budget-refusal-card',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="overflow-hidden rounded-2xl border border-rose-500/30 bg-rose-950/20">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/20 bg-rose-500/10 px-5 py-3">
        <div class="flex items-center gap-2.5">
          <span class="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/20 text-rose-200">
            <svg viewBox="0 0 20 20" fill="currentColor" class="h-4 w-4" aria-hidden="true">
              <path
                fill-rule="evenodd"
                d="M10 1a4.5 4.5 0 0 0-4.5 4.5v1.75H4.5A1.5 1.5 0 0 0 3 8.75v8A1.5 1.5 0 0 0 4.5 18.25h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5h-1V5.5A4.5 4.5 0 0 0 10 1Zm2.5 6.25V5.5a2.5 2.5 0 0 0-5 0v1.75h5Z"
                clip-rule="evenodd"
              />
            </svg>
          </span>
          <div>
            <p class="text-sm font-semibold text-rose-100">Allowance used up</p>
          </div>
        </div>
      </div>

      <div class="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <div class="kv">
          <p class="kv-key text-rose-300/60">Left this month</p>
          <p class="font-mono text-xl font-semibold text-rose-100">{{ remaining() }}</p>
        </div>
        <div class="kv">
          <p class="kv-key text-rose-300/60">What this job would have used</p>
          <p class="font-mono text-xl font-semibold text-rose-100">{{ estimated() }}</p>
        </div>
      </div>

      <div class="border-t border-rose-500/20 px-5 py-4">
        <p class="text-[11px] uppercase tracking-wider text-rose-300/60">What you can do</p>
        <ul class="mt-2 space-y-1.5">
          <li class="flex items-start gap-2 text-sm text-rose-100/90">
            <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-300/70"></span>
            Wait for the monthly reset
          </li>
          <li class="flex items-start gap-2 text-sm text-rose-100/90">
            <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-300/70"></span>
            <button type="button" class="text-left hover:text-rose-50" (click)="openAllowanceRequest()">
              Ask your supervisor to raise the allowance
            </button>
          </li>
          <li class="flex items-start gap-2 text-sm text-rose-100/90">
            <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-300/70"></span>
            Write the work order by hand on the Work orders screen
          </li>
        </ul>
        <p class="mt-3 text-xs leading-relaxed text-rose-200/60">
          This job could not start because this month's allowance for maintenance help is used up. It renews on the
          first of the month.
        </p>
        <a
          routerLink="/budget"
          class="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-100 transition hover:bg-rose-500/20"
        >
          View monthly allowance
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </div>
  `
})
export class BudgetRefusalCardComponent {
  private readonly router = inject(Router);
  readonly refusal = input.required<BudgetRefusal>();

  readonly remaining = computed(() => formatMoney(this.refusal().remaining_budget_usd));
  readonly estimated = computed(() => formatMoney(this.refusal().estimated_cost_usd));

  async openAllowanceRequest(): Promise<void> {
    if (await this.router.navigate(['/budget'], { fragment: 'allowance-request' })) {
      document.getElementById('allowance-request')?.focus();
    }
  }
}
