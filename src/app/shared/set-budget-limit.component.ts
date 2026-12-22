import { ChangeDetectionStrategy, Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { ApiService, describeError } from '../core/api.service';
import { formatMoney, parseAmountInput } from '../core/format';
import { CrewMember } from '../core/models';

/**
 * Setting one person's monthly limit outright.
 *
 * It lives on the manager's Allowance screen, above the crew table it changes: the page that
 * shows what everyone has is the page where the number is set. The picker takes typing,
 * because a plant has more people than a dropdown can show at a glance.
 */
@Component({
  selector: 'app-set-budget-limit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel overflow-hidden">
      <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
        <p class="text-sm font-semibold text-slate-100">Set a budget limit</p>
        <p class="mt-0.5 text-[11px] text-slate-500">
          The number is that person's <span class="text-slate-300">new total</span> for the month, not an addition to
          it. Setting 0.01 leaves them one cent, which is how the refusal is reached on purpose.
        </p>
      </div>

      <form class="grid gap-3 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_180px_auto]" (submit)="setLimit($event)">
        <div>
          <label class="label" for="limit-person">Person</label>

          @if (picked(); as member) {
            <div class="flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2">
              <p class="min-w-0 truncate text-[13px] text-slate-200">
                {{ member.username }}
                <span class="ml-1.5 text-[11px] text-slate-500">{{ member.role }}</span>
              </p>
              <button type="button" class="text-[11px] text-slate-400 underline-offset-2 hover:underline" (click)="clear()">
                Change
              </button>
            </div>
          } @else {
            <input
              id="limit-person"
              class="input"
              type="search"
              autocomplete="off"
              placeholder="Type a name or a role"
              [value]="search()"
              (input)="search.set(valueOf($event))"
            />

            @if (matches().length === 0) {
              <p class="mt-2 text-[12px] text-slate-500">No one matches that.</p>
            } @else {
              <ul class="mt-2 max-h-44 divide-y divide-slate-800/70 overflow-y-auto rounded-lg border border-slate-800">
                @for (member of matches(); track member.id) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-slate-900/60"
                      (click)="pick(member)"
                    >
                      <span class="min-w-0 truncate text-[13px] text-slate-200">{{ member.username }}</span>
                      <span class="shrink-0 text-[11px] text-slate-500">{{ member.role }}</span>
                    </button>
                  </li>
                }
              </ul>
            }
          }
        </div>

        <div>
          <label class="label" for="limit-amount">New limit, dollars</label>
          <input
            id="limit-amount"
            class="input font-mono"
            type="text"
            inputmode="decimal"
            placeholder="0.01"
            [value]="amount()"
            (input)="amount.set(valueOf($event))"
            [disabled]="saving()"
          />
        </div>

        <div class="flex items-end">
          <button type="submit" class="btn-primary" [disabled]="saving() || !canSet()">
            @if (saving()) {
              Setting
            } @else {
              Set budget limit
            }
          </button>
        </div>
      </form>

      @if (error()) {
        <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-rose-200">{{ error() }}</p>
      }
      @if (notice()) {
        <p class="border-t border-slate-800/70 px-5 py-3 text-[12.5px] text-emerald-200">{{ notice() }}</p>
      }
    </section>
  `
})
export class SetBudgetLimitComponent implements OnInit {
  private readonly api = inject(ApiService);

  /** The table above reloads its numbers from this, so the two halves cannot disagree. */
  readonly changed = output<void>();

  readonly crew = signal<CrewMember[]>([]);
  readonly search = signal('');
  readonly picked = signal<CrewMember | null>(null);
  readonly amount = signal('');
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  /** Typing narrows the list; an empty box offers the first few people rather than all of them. */
  readonly matches = computed(() => {
    const needle = this.search().trim().toLowerCase();
    const crew = this.crew();
    const filtered = needle
      ? crew.filter((member) => `${member.username} ${member.role}`.toLowerCase().includes(needle))
      : crew;
    return filtered.slice(0, 8);
  });

  readonly canSet = computed(() => {
    const member = this.picked();
    const amount = parseAmountInput(this.amount());
    return member !== null && Number.isFinite(amount) && amount >= 0;
  });

  ngOnInit(): void {
    this.api.users().subscribe({
      next: (members) => this.crew.set(members),
      error: (error: unknown) => this.error.set(describeError(error))
    });
  }

  pick(member: CrewMember): void {
    this.picked.set(member);
    this.search.set('');
    this.notice.set(null);
    this.error.set(null);
  }

  clear(): void {
    this.picked.set(null);
  }

  setLimit(event: Event): void {
    event.preventDefault();
    const member = this.picked();
    if (!member || !this.canSet() || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);

    this.api.setBudgetLimit(member.id, parseAmountInput(this.amount())).subscribe({
      next: (budget) => {
        this.saving.set(false);
        this.notice.set(
          `${member.username}'s limit is now ${formatMoney(budget.totalLimit)} for the month, as a total.`
        );
        this.amount.set('');
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
