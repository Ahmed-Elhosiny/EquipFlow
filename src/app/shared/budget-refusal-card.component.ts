import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { formatMoney } from '../core/format';
import { BudgetRefusal } from '../core/models';

/**
 * The API's structured 402, shown as a result rather than a crash.
 * The refusal is the cost governor working, so it reads as a wall the plant can see.
 */
@Component({
  selector: 'app-budget-refusal-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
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
            <p class="text-[11px] text-rose-300/70">The run was stopped before it cost anything more</p>
          </div>
        </div>
        <span class="rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 font-mono text-[10px] text-rose-200">
          HTTP 402 · {{ refusal().type }}
        </span>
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
            @if (canRequest()) {
              Ask for more allowance from your own budget screen, and a supervisor reviews it.
            } @else {
              A supervisor can raise this allowance; you can also set a limit yourself from the accounts screen.
            }
          </li>
          <li class="flex items-start gap-2 text-sm text-rose-100/90">
            <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-300/70"></span>
            Write the work order by hand from the work orders screen.
          </li>
        </ul>
        @if (canRequest()) {
          <a routerLink="/budget" [queryParams]="{ request: 1 }" class="btn-primary mt-3 inline-flex h-8 py-1 text-xs">
            Request more allowance
          </a>
        }
        <p class="mt-3 text-xs leading-relaxed text-rose-200/60">
          Nothing was drafted and no work order was created. The plant's monthly allowance is a hard stop, not a
          suggestion.
        </p>
      </div>
    </div>
  `
})
export class BudgetRefusalCardComponent {
  private readonly auth = inject(AuthService);

  readonly refusal = input.required<BudgetRefusal>();

  /** Only the roles that cannot set a limit themselves can ask for one. */
  readonly canRequest = computed(() => {
    const role = this.auth.role();
    return role === 'Technician' || role === 'Engineer';
  });

  readonly remaining = computed(() => formatMoney(this.refusal().remaining_budget_usd));
  readonly estimated = computed(() => formatMoney(this.refusal().estimated_cost_usd));
}
