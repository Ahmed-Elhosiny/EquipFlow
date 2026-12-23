import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import { ApiService } from '../core/api.service';
import { AgentEvent, AgentRun, BudgetSummary } from '../core/models';
import { formatDuration, formatMoney, formatTime, shortId } from '../core/format';

/** What a manual search did, for the "how this was made" side of the drawer. */
export interface SearchTrace {
  query: string;
  documents: number;
  passages: number;
  refused: boolean;
  top: Array<{ title: string; section: string | null; page: number | null }>;
}

const AGENT_LABELS: Record<string, string> = {
  SymptomMatcher: 'Symptom matcher',
  DiagnosticSafetyPlanner: 'Diagnostic and safety planner',
  WorkOrderGenerator: 'Work order writer',
  Orchestrator: 'Orchestrator'
};

/**
 * The run record and the allowance, folded into one small drawer.
 * It is closed by default: the answer is the product, this is the receipt.
 */
@Component({
  selector: 'app-run-drawer',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    @if (presentation() === 'modal') {
      <div
        class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
        (click)="closed.emit()"
      >
        <div
          class="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label="The run record"
          tabindex="-1"
          #card
          (click)="$event.stopPropagation()"
        >
          <div class="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-800/80 bg-slate-900 px-5 py-3">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-slate-100">How this was made and what it cost</p>
              <p class="mt-0.5 text-[11px] text-slate-500">{{ headline() }} · {{ summaryRight() }}</p>
            </div>
            <button
              type="button"
              class="btn-secondary h-8 shrink-0 px-2 py-1"
              aria-label="Close the run record"
              (click)="closed.emit()"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-4 w-4">
                <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
              </svg>
            </button>
          </div>
          <ng-container *ngTemplateOutlet="body" />
        </div>
      </div>
    } @else {
    <details class="panel overflow-hidden" (toggle)="onToggle($event)">
      <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-3 transition hover:bg-slate-900/60">
        <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-amber-200">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" class="h-3.5 w-3.5">
            <path d="M4 6h16M4 12h16M4 18h10" stroke-linecap="round" />
          </svg>
        </span>
        <span class="min-w-0">
          <span class="block text-[13px] font-medium text-slate-200">How this was made and what it cost</span>
          <span class="block text-[11px] text-slate-500">{{ headline() }}</span>
        </span>
        <span class="ml-auto shrink-0 font-mono text-[11px] text-slate-400">{{ summaryRight() }}</span>
        <span class="shrink-0 text-slate-600">▾</span>
      </summary>

      <ng-container *ngTemplateOutlet="body" />
    </details>
    }

    <ng-template #body>
      <div class="grid gap-px border-t border-slate-800/80 bg-slate-800/60 md:grid-cols-2">
        <!-- How it was made -->
        <div class="bg-slate-900/40 px-5 py-4">
          <p class="eyebrow">How it was made</p>

          @if (mode() === 'run') {
            <p class="mt-1 text-[11px] leading-relaxed text-slate-500">
              The tools each step called in this run.
            </p>
            <ol class="mt-3 space-y-3">
              @for (stage of stages(); track stage.name) {
                <li>
                  <div class="flex items-baseline gap-2">
                    <span class="text-[12.5px] text-slate-200">{{ stage.label }}</span>
                    <span class="ml-auto font-mono text-[11px] text-slate-500">{{ stage.duration }}</span>
                  </div>
                  @if (stage.tools.length > 0) {
                    <div class="mt-1 flex flex-wrap gap-1">
                      @for (tool of stage.tools; track $index) {
                        <span class="rounded border border-slate-800 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {{ tool }}
                        </span>
                      }
                    </div>
                  } @else {
                    <p class="mt-1 text-[10.5px] text-slate-600">called no tools in this run</p>
                  }
                </li>
              } @empty {
                <li class="text-[12px] leading-relaxed text-slate-500">
                  @if (logUnavailable()) {
                    No step log is recorded for this spend. A row written before the API recorded the run id carries
                    none, and the numbers beside it are the ones it did record.
                  } @else {
                    No run log yet. The API writes the events once the whole run finishes.
                  }
                </li>
              }
            </ol>

            <dl class="mt-4 space-y-1.5 border-t border-slate-800/70 pt-3 font-mono text-[11px]">
              <div class="flex justify-between gap-3"><dt class="text-slate-500">Run</dt><dd class="text-slate-400">{{ runShortId() }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-slate-500">Started</dt><dd class="text-slate-400">{{ startedLabel() }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-slate-500">Model calls</dt><dd class="text-slate-400">{{ modelCalls() }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-slate-500">Tokens</dt><dd class="text-slate-400">{{ tokens() }}</dd></div>
              <div class="flex justify-between gap-3"><dt class="text-slate-500">Outcome</dt><dd class="text-slate-400">{{ runStatus() }}</dd></div>
            </dl>
          } @else {
            <ul class="mt-3 space-y-2 text-[12.5px] leading-relaxed text-slate-400">
              <li class="flex gap-2">
                <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-600"></span>
                <span>Searched {{ searchDocuments() }} plant documents for &ldquo;{{ searchQuery() }}&rdquo;.</span>
              </li>
              <li class="flex gap-2">
                <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-600"></span>
                <span>
                  Read {{ searchPassages() }} passages with hybrid retrieval (vector and keyword search, fused), then
                  quoted the best one word for word.
                </span>
              </li>
              <li class="flex gap-2">
                <span class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-600"></span>
                <span>
                  @if (searchRefused()) {
                    No passage cleared the relevance threshold, so the API refused instead of answering.
                  } @else {
                    Each passage carries its document, section and page so the wording can be checked.
                  }
                </span>
              </li>
            </ul>

            @if (searchTop().length > 0) {
              <ol class="mt-3 space-y-1.5 border-t border-slate-800/70 pt-3">
                @for (item of searchTop(); track $index) {
                  <li class="flex items-baseline gap-2 text-[11px]">
                    <span class="min-w-0 truncate text-slate-400">{{ item.title }}</span>
                    <span class="ml-auto shrink-0 font-mono text-slate-500">
                      {{ item.section || 'General' }}{{ item.page === null ? '' : ' · p.' + item.page }}
                    </span>
                  </li>
                }
              </ol>
            }
          }
        </div>

        <!-- What it cost -->
        <div class="bg-slate-900/40 px-5 py-4">
          <p class="eyebrow">What it cost</p>

          @if (budget(); as summary) {
            <div class="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p class="font-mono text-2xl font-semibold tracking-tight text-slate-50">{{ costValue() }}</p>
                <p class="mt-0.5 text-[11px] text-slate-500">{{ costLabel() }}</p>
              </div>
              <p class="text-right text-[11px] text-slate-500">{{ percent() }}% of this month's allowance</p>
            </div>

            <div class="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div class="h-full bg-amber-400" [style.width.%]="share(summary.consumed)"></div>
              <div class="h-full bg-sky-400/80" [style.width.%]="share(summary.reserved)"></div>
            </div>
            <p class="mt-2 text-[11px] text-slate-500">
              Used {{ money(summary.consumed) }} · set aside {{ money(summary.reserved) }} · left
              <span class="text-slate-300">{{ money(summary.available) }}</span> of {{ money(summary.totalBudget) }}
            </p>
          } @else {
            <p class="mt-3 text-[12px] text-slate-500">Allowance unavailable right now.</p>
          }

          <p class="mt-3 border-t border-slate-800/70 pt-3 text-[11px] leading-relaxed text-slate-500">
            The API reserves an estimate before an agent run and reconciles it to the actual cost after, so a run that
            stops early is charged for what it used, not what it planned.
          </p>
        </div>
      </div>
    </ng-template>
  `
})
export class RunDrawerComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');
  private previousOverflow: string | null = null;

  /**
   * inline is the drawer that opens under the answer; modal is the card that covers the page,
   * which is how a run opens from the spend table.
   */
  readonly presentation = input<'inline' | 'modal'>('inline');
  readonly closed = output<void>();

  readonly mode = input<'run' | 'search'>('run');
  readonly run = input<AgentRun | null>(null);
  readonly search = input<SearchTrace | null>(null);
  /** Cost of a single answer that has no agent run of its own (a manual search). */
  readonly answerCost = input<number | null>(null);
  /** Set when the run's numbers came from the spend row because the API had no log for it. */
  readonly logUnavailable = input(false);

  readonly budget = signal<BudgetSummary | null>(null);

  ngOnInit(): void {
    this.loadBudget();

    if (this.presentation() === 'modal') {
      // The page behind the card must not scroll under it.
      this.previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      setTimeout(() => this.card()?.nativeElement.focus(), 0);
    }
  }

  ngOnDestroy(): void {
    if (this.previousOverflow !== null) {
      document.body.style.overflow = this.previousOverflow;
      this.previousOverflow = null;
    }
  }

  onEscape(): void {
    if (this.presentation() === 'modal') {
      this.closed.emit();
    }
  }

  onToggle(event: Event): void {
    const element = event.target as HTMLDetailsElement;
    if (element.open && !this.budget()) {
      this.loadBudget();
    }
  }

  readonly headline = computed(() => {
    if (this.mode() !== 'run') {
      return 'Retrieval over the plant documentation';
    }
    return this.logUnavailable()
      ? 'The numbers the ledger recorded for this run'
      : 'Three agents, one recorded run';
  });

  readonly summaryRight = computed(() => {
    const cost = this.costValue();
    const parts = [cost];
    if (this.mode() === 'run') {
      const total = this.totalDuration();
      if (total) {
        parts.push(total);
      }
    }
    return parts.join(' · ');
  });

  readonly costValue = computed(() => {
    if (this.mode() === 'run') {
      return formatMoney(this.run()?.totalCostUsd ?? null);
    }
    return formatMoney(this.answerCost());
  });

  readonly costLabel = computed(() =>
    this.mode() === 'run' ? 'Charged for this run' : 'Charged for this answer'
  );

  readonly stages = computed(() => {
    const run = this.run();
    if (!run) {
      return [];
    }

    const toolsByAgent = new Map<string, string[]>();
    for (const event of run.events) {
      if (event.eventType !== 'ToolInvoked') {
        continue;
      }
      const name = this.payloadString(event, 'ToolName');
      if (!name) {
        continue;
      }
      const list = toolsByAgent.get(event.agentName) ?? [];
      if (!list.includes(name)) {
        list.push(name);
      }
      toolsByAgent.set(event.agentName, list);
    }

    return run.events
      .filter((event) => event.eventType === 'AgentStepCompleted')
      .map((event) => ({
        name: event.agentName,
        label: AGENT_LABELS[event.agentName] ?? event.agentName,
        duration: formatDuration(this.payloadNumber(event, 'DurationMs') ?? 0),
        tools: toolsByAgent.get(event.agentName) ?? []
      }));
  });

  readonly totalDuration = computed(() => {
    const run = this.run();
    if (!run?.endedAt) {
      return null;
    }
    const started = Date.parse(run.startedAt);
    const ended = Date.parse(run.endedAt);
    return Number.isFinite(started) && Number.isFinite(ended) && ended >= started
      ? formatDuration(ended - started)
      : null;
  });

  readonly modelCalls = computed(() => {
    const events = this.run()?.events ?? [];
    return String(events.filter((event) => event.eventType === 'LlmCallCompleted').length);
  });

  readonly tokens = computed(() => {
    const events = this.run()?.events ?? [];
    const total = events
      .filter((event) => event.eventType === 'LlmCallCompleted')
      .reduce((sum, event) => sum + (this.payloadNumber(event, 'TotalTokens') ?? 0), 0);
    return total.toLocaleString();
  });

  readonly runStatus = computed(() => {
    const run = this.run();
    if (!run) {
      return '—';
    }
    switch (run.status) {
      case 'Success':
        return 'Completed';
      case 'PartialSuccess':
        return 'Stopped early';
      case 'Failed':
        return 'Failed';
      default:
        return run.status ?? '—';
    }
  });

  readonly runShortId = computed(() => shortId(this.run()?.correlationId ?? null));
  readonly startedLabel = computed(() => formatTime(this.run()?.startedAt ?? null));

  readonly searchQuery = computed(() => this.search()?.query ?? '');
  readonly searchDocuments = computed(() => String(this.search()?.documents ?? 0));
  readonly searchPassages = computed(() => String(this.search()?.passages ?? 0));
  readonly searchRefused = computed(() => this.search()?.refused ?? false);
  readonly searchTop = computed(() => this.search()?.top ?? []);

  readonly percent = computed(() => {
    const summary = this.budget();
    if (!summary || summary.totalBudget <= 0) {
      return 0;
    }
    return Math.round(((summary.consumed + summary.reserved) / summary.totalBudget) * 100);
  });

  money(value: number | null | undefined): string {
    return formatMoney(value);
  }

  share(value: number): number {
    const summary = this.budget();
    if (!summary || summary.totalBudget <= 0) {
      return 0;
    }
    return Math.min(100, Math.max(0, (value / summary.totalBudget) * 100));
  }

  private loadBudget(): void {
    this.api.myBudget().subscribe({
      next: (summary) => this.budget.set(summary),
      error: () => this.budget.set(null)
    });
  }

  private payloadValue(event: AgentEvent, key: string): unknown {
    const payload = event.payload;
    if (!payload || typeof payload !== 'object') {
      return undefined;
    }
    const record = payload as Record<string, unknown>;
    const lower = key.charAt(0).toLowerCase() + key.slice(1);
    return record[key] ?? record[lower];
  }

  private payloadNumber(event: AgentEvent, key: string): number | null {
    const value = this.payloadValue(event, key);
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  private payloadString(event: AgentEvent, key: string): string | null {
    const value = this.payloadValue(event, key);
    return typeof value === 'string' ? value : null;
  }
}
