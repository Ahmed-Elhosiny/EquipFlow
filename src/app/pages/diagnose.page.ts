import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService, describeError, readBudgetRefusal } from '../core/api.service';
import { DEMO_SYMPTOM } from '../core/config';
import { formatDuration, formatMoney } from '../core/format';
import { AgentEvent, AgentRun, AnalyzeResponse, BudgetRefusal, Equipment, SearchResult } from '../core/models';
import { BudgetRefusalCardComponent } from '../shared/budget-refusal-card.component';

interface PipelineStep {
  index: number;
  name: string;
  headline: string;
  detail: string;
}

@Component({
  selector: 'app-diagnose-page',
  standalone: true,
  imports: [BudgetRefusalCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Guided diagnosis</p>
          <h1 class="page-title mt-1">Diagnose a fault</h1>
          <p class="page-sub max-w-2xl">
            Describe what the machine is doing. The system searches the manuals, works out the likely fault and the
            checks to run, then drafts a work order for you to review.
          </p>
        </div>
      </header>

      <!-- Input -->
      <section class="panel panel-pad">
        <form (submit)="startRun($event)" class="space-y-4">
          <div class="grid gap-4 lg:grid-cols-[1fr_14rem]">
            <div>
              <label class="label" for="symptom">What is the equipment doing?</label>
              <textarea
                id="symptom"
                rows="3"
                class="input resize-y leading-relaxed"
                placeholder="Describe the symptom, the readings and when it started."
                [value]="symptom()"
                (input)="symptom.set(valueOf($event))"
                [disabled]="running()"
              ></textarea>
            </div>
            <div>
              <label class="label" for="equipment">Machine</label>
              <select
                id="equipment"
                class="input font-mono"
                [value]="equipmentHint()"
                (change)="equipmentHint.set(valueOf($event))"
                [disabled]="running()"
              >
                <option value="">Any machine</option>
                @for (item of equipment(); track item.id) {
                  <option [value]="item.name" [selected]="item.name === equipmentHint()">{{ item.name }} · {{ item.line ?? 'plant' }}</option>
                }
                @if (equipment().length === 0) {
                  <option value="P-101" [selected]="equipmentHint() === 'P-101'">P-101</option>
                }
              </select>
              <p class="mt-1.5 text-[11px] leading-snug text-slate-500">Optional. Focuses the search on one machine.</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="submit" class="btn-primary" [disabled]="running() || symptom().trim().length < 10">
              @if (running()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Diagnosis in progress
              } @else {
                Start diagnosis
              }
            </button>
            <button type="button" class="btn-ghost" (click)="symptom.set(example)" [disabled]="running()">
              Use the example symptom
            </button>
            @if (running()) {
              <button type="button" class="btn-ghost ml-auto text-rose-300 hover:text-rose-200" (click)="cancel()">
                Cancel diagnosis
              </button>
            }
          </div>
        </form>
      </section>

      <!-- Pipeline -->
      <section class="panel overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
          <div class="flex items-center gap-2.5">
            <p class="text-sm font-semibold text-slate-100">Diagnosis</p>
          </div>
          @if (running()) {
            <span class="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] text-amber-200">
              <span class="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-amber-400"></span>
              {{ elapsedLabel() }} elapsed
            </span>
          } @else if (!requestRefused() && (result()?.status === 'PartialSuccess' || recordedRun())) {
            <span class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2.5 py-1 font-mono text-[11px] text-slate-400">
              {{ runStatus() }}
            </span>
          }
        </div>

        <div class="grid gap-px bg-slate-800/60 md:grid-cols-3">
          @for (step of pipeline; track step.index) {
            <div class="bg-slate-900/40 px-5 py-4">
              <div class="flex items-center justify-between">
                <span class="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-[11px] text-amber-200">
                  {{ step.index }}
                </span>
                @if (running()) {
                  <span class="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-amber-400"></span>
                } @else if (!requestRefused() && durationFor(step.name); as duration) {
                  <span class="font-mono text-[11px] text-emerald-300">{{ duration }}</span>
                } @else {
                  <span class="h-1.5 w-1.5 rounded-full bg-slate-700"></span>
                }
              </div>
              <p class="mt-2.5 text-[13px] font-medium text-slate-100">{{ step.headline }}</p>
              <p class="mt-1 text-[11.5px] leading-relaxed text-slate-500">{{ step.detail }}</p>
            </div>
          }
        </div>

        @if (running()) {
          <div class="border-t border-slate-800/80 px-5 py-3">
            <div class="h-1 overflow-hidden rounded-full bg-slate-800">
              <div class="h-full w-1/3 animate-pulseSoft rounded-full bg-gradient-to-r from-amber-400/40 via-amber-400 to-amber-400/40"></div>
            </div>
            <p class="mt-2 text-[11px] leading-relaxed text-slate-500">
              Diagnosis can take a few minutes while the manuals are checked and the work order is prepared.
            </p>
          </div>
        }
      </section>

      @if (refusal(); as blocked) {
        <app-budget-refusal-card [refusal]="blocked" />
      }

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm leading-relaxed text-rose-200">
          {{ error() }}
        </div>
      }

      @if (created()) {
        <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          Work order created with {{ createdPrerequisites() }} safety
          {{ createdPrerequisites() === 1 ? 'step' : 'steps' }}.
        </div>
      }

      @if (result(); as analysis) {
        @if (analysis.status === 'PartialSuccess') {
          <section class="panel panel-pad">
            <p class="eyebrow">Checks ready, draft not written</p>
            <p class="mt-1 text-[12px] text-slate-400">The work order could not be drafted.</p>
            <p class="mt-2 text-[12px] leading-relaxed text-slate-500">
              Review the checks below. You can try again or create a work order from the Work orders screen.
            </p>
          </section>
        }

        @if (analysis.status === 'Refused') {
          <section class="panel panel-pad">
            <p class="eyebrow">No likely fault found</p>
            <p class="mt-2 text-[12px] text-slate-500">
              Try adding the machine name, readings or when the symptom started, then start diagnosis again.
            </p>
          </section>
        }

        @if (analysis.cachedResponse) {
          <section class="panel panel-pad">
            <p class="eyebrow">Previous result available</p>
            <p class="mt-2 text-[12px] text-slate-500">
              This result was already available, so no additional allowance was used.
            </p>
          </section>
        }

        @if (analysis.status === 'Degraded') {
          <section class="panel panel-pad">
            <p class="eyebrow">Diagnosis needs review</p>
            <p class="mt-2 text-sm leading-relaxed text-slate-300">
              The full diagnosis could not be completed. Check these manual references before deciding what to do.
            </p>
            @if (analysis.fallbackCitations && analysis.fallbackCitations.length > 0) {
              <ul class="mt-3 space-y-1.5">
                @for (citation of analysis.fallbackCitations; track citation.chunkId) {
                  <li class="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
                    <span class="min-w-0 truncate text-[11px] text-slate-400">{{ citation.section || 'Manual passage' }}</span>
                    <span class="shrink-0 text-[11px] text-amber-200">
                      {{ citation.page === null || citation.page === undefined ? 'see the manual' : 'see page ' + citation.page }}
                    </span>
                  </li>
                }
              </ul>
            }
          </section>
        }

        @if (analysis.draft || analysis.diagnosticPlan) {
          <div [class]="analysis.draft ? 'grid gap-5 lg:grid-cols-[1.4fr_1fr]' : 'grid grid-cols-1 gap-5'">
            <div class="space-y-5">
              @if (analysis.draft; as draft) {
                <section class="panel overflow-hidden">
                  <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
                    <p class="text-sm font-semibold text-slate-100">Draft work order</p>
                    <span class="rounded-full border px-2.5 py-1 text-[11px] font-medium" [class]="priorityClass(draft.priority)">
                      {{ draft.priority || 'priority not set' }}
                    </span>
                  </div>
                  <div class="panel-pad">
                    <h2 class="text-base font-semibold text-slate-50">{{ draft.title }}</h2>
                    <p class="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-slate-300">{{ draft.description }}</p>

                    @if (draft.requiredParts.length > 0) {
                      <div class="mt-4">
                        <p class="eyebrow">Parts</p>
                        <div class="mt-2 flex flex-wrap gap-1.5">
                          @for (part of draft.requiredParts; track part) {
                            <span class="rounded-md border border-slate-800 bg-slate-950/60 px-2 py-1 font-mono text-[11px] text-slate-300">
                              {{ part }}
                            </span>
                          }
                        </div>
                      </div>
                    }

                    @if (draft.summary) {
                      <p class="mt-4 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-400">
                        {{ draft.summary }}
                      </p>
                    }
                  </div>
                  <div class="flex flex-wrap items-center gap-3 border-t border-slate-800/80 bg-slate-950/40 px-5 py-3">
                    @if (createEquipment().trim().length === 0) {
                      <div class="min-w-[14rem] flex-1">
                        <label class="label" for="create-equipment">Equipment for this work order</label>
                        <input
                          id="create-equipment"
                          class="input font-mono"
                          type="text"
                          list="create-equipment-options"
                          placeholder="P-101"
                          [value]="createEquipment()"
                          (input)="createEquipment.set(valueOf($event))"
                        />
                        <datalist id="create-equipment-options">
                          @for (item of equipment(); track item.id) {
                            <option [value]="item.name"></option>
                          }
                        </datalist>
                      </div>
                    }
                    <button
                      type="button"
                      class="btn-primary"
                      [disabled]="creating() || created() !== null || createEquipment().trim().length === 0"
                      (click)="createWorkOrder()"
                    >
                      @if (creating()) {
                        <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                        Creating…
                      } @else {
                        Create the draft
                      }
                    </button>
                    <p class="max-w-sm text-[11px] leading-relaxed text-slate-500">
                      Creates the draft and adds each safety step on the right.
                    </p>
                  </div>
                </section>
              }
            </div>

            <div class="space-y-4">
              @if (analysis.diagnosticPlan; as plan) {
                <section class="panel panel-pad">
                  <p class="eyebrow">Diagnostic plan</p>
                  @if (plan.reasoning) {
                    <p class="mt-2 text-[12.5px] leading-relaxed text-slate-400">{{ plan.reasoning }}</p>
                  }
                  <ol class="mt-3 space-y-2.5">
                    @for (step of plan.steps; track $index) {
                      <li class="flex gap-2.5">
                        <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">
                          {{ $index + 1 }}
                        </span>
                        <div class="min-w-0">
                          <p class="text-[13px] leading-snug text-slate-300">{{ step.description }}</p>
                          @if (step.evidenceChunkId && referenceFor(step.evidenceChunkId); as reference) {
                            <p class="mt-0.5 text-[10px] text-slate-600">{{ reference }}</p>
                          }
                        </div>
                      </li>
                    } @empty {
                      <li class="text-[13px] text-slate-500">No checks were identified. Add more symptom details and try again.</li>
                    }
                  </ol>
                </section>

                <section class="panel panel-pad">
                  <div class="flex items-center justify-between">
                    <p class="eyebrow">Safety checklist</p>
                    <span class="font-mono text-[11px] text-slate-500">
                      {{ plan.safetyPrerequisites.length }}
                      {{ plan.safetyPrerequisites.length === 1 ? 'step' : 'steps' }}
                    </span>
                  </div>
                  <ul class="mt-3 space-y-2">
                    @for (item of plan.safetyPrerequisites; track $index) {
                      <li class="flex items-start gap-2">
                        <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" [class]="item.isMandatory ? 'bg-rose-400' : 'bg-slate-500'"></span>
                        <div>
                          <p class="text-[13px] leading-snug text-slate-300">{{ item.description }}</p>
                          <p class="text-[10px] uppercase tracking-wider" [class]="item.isMandatory ? 'text-rose-300/70' : 'text-slate-600'">
                            {{ item.isMandatory ? 'mandatory' : 'optional' }}
                          </p>
                        </div>
                      </li>
                    } @empty {
                      <li class="text-[13px] text-slate-500">No safety steps were identified.</li>
                    }
                  </ul>
                </section>
              }
            </div>
          </div>
        }

        @if (recordedRun(); as recorded) {
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div>
                <p class="text-sm font-semibold text-slate-100">Diagnosis activity</p>
                <p class="text-[11px] text-slate-500">What happened during diagnosis</p>
              </div>
              <div class="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>Total {{ totalDuration() ?? '—' }}</span>
                <span class="text-slate-700">·</span>
                <span>{{ formatCost(recorded.totalCostUsd) }} allowance used</span>
              </div>
            </div>
            <ul class="divide-y divide-slate-800/70">
              @for (stage of activityStages(); track stage.name) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 text-[12px]">
                  <span class="text-[12px] text-slate-300">
                    {{ stage.name }} <span class="text-slate-600">·</span>
                    <span class="font-mono text-[11px] text-slate-500">{{ stage.duration }}</span>
                  </span>
                </li>
              }
            </ul>
          </section>
        }
      }
    </div>
  `
})
export class DiagnosePage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly example = DEMO_SYMPTOM;
  readonly pipeline: PipelineStep[] = [
    {
      index: 1,
      name: 'SymptomMatcher',
      headline: 'Find the fault',
      detail: 'Searches the manuals for this symptom and lists the likely causes with the page for each.'
    },
    {
      index: 2,
      name: 'DiagnosticSafetyPlanner',
      headline: 'Plan the checks',
      detail: 'Turns the fault into the checks to run and the safety steps that must be signed off first.'
    },
    {
      index: 3,
      name: 'WorkOrderGenerator',
      headline: 'Draft the work order',
      detail: 'Writes the work order: title, description, parts and priority.'
    }
  ];

  readonly symptom = signal('');
  readonly equipmentHint = signal('P-101');
  readonly createEquipment = signal('');
  readonly equipment = signal<Equipment[]>([]);

  readonly running = signal(false);
  readonly elapsed = signal(0);
  readonly result = signal<AnalyzeResponse | null>(null);
  readonly recordedRun = signal<AgentRun | null>(null);
  readonly manualResults = signal<SearchResult[]>([]);
  readonly refusal = signal<BudgetRefusal | null>(null);
  readonly error = signal<string | null>(null);

  readonly creating = signal(false);
  readonly created = signal<string | null>(null);
  readonly createdPrerequisites = signal(0);

  private timer: ReturnType<typeof setInterval> | null = null;
  private subscription: Subscription | null = null;
  private referenceSubscription: Subscription | null = null;

  readonly runStatus = computed(() => {
    if (this.result()?.status === 'PartialSuccess') {
      return 'Stopped early';
    }

    const run = this.recordedRun();
    if (!run) {
      return '';
    }
    return run.status === 'Success' ? 'Completed' : 'Review needed';
  });

  readonly requestRefused = computed(() => this.refusal() !== null || this.result()?.status === 'Refused');

  readonly elapsedLabel = computed(() => {
    const seconds = Math.floor(this.elapsed() / 1000);
    return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  });

  readonly stepDurations = computed<Record<string, number>>(() => {
    const run = this.recordedRun();
    if (!run) {
      return {};
    }

    const durations: Record<string, number> = {};
    for (const event of run.events) {
      if (event.eventType !== 'AgentStepCompleted') {
        continue;
      }
      const duration = this.payloadNumber(event, 'DurationMs');
      if (duration !== null) {
        durations[event.agentName] = duration;
      }
    }
    return durations;
  });

  readonly activityStages = computed(() => {
    const completedStages = new Set(
      (this.recordedRun()?.events ?? [])
        .filter((event) => event.eventType === 'AgentStepCompleted')
        .map((event) => event.agentName)
    );
    const durations = this.stepDurations();
    return this.pipeline.flatMap((step) => {
      if (!completedStages.has(step.name)) {
        return [];
      }
      const duration = durations[step.name];
      return [{ name: step.headline, duration: duration === undefined ? '—' : formatDuration(duration) }];
    });
  });

  readonly totalDuration = computed(() => {
    const durations = Object.values(this.stepDurations());
    return durations.length === 0
      ? null
      : formatDuration(durations.reduce((total, duration) => total + duration, 0));
  });

  ngOnInit(): void {
    const machine = this.route.snapshot.queryParamMap.get('machine');
    if (machine) {
      this.equipmentHint.set(machine);
    }

    this.api.equipment().subscribe({
      next: (items) => this.equipment.set(items),
      error: () => this.equipment.set([])
    });
  }

  ngOnDestroy(): void {
    this.stopTimer();
    this.subscription?.unsubscribe();
    this.referenceSubscription?.unsubscribe();
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  priorityClass(priority: string): string {
    const value = (priority ?? '').toLowerCase();
    if (value.includes('critical') || value.includes('high') || value.includes('urgent')) {
      return 'border-rose-500/40 bg-rose-500/10 text-rose-200';
    }
    if (value.includes('medium') || value.includes('normal')) {
      return 'border-amber-400/40 bg-amber-400/10 text-amber-200';
    }
    return 'border-slate-700/70 bg-slate-950/50 text-slate-300';
  }

  durationFor(agentName: string): string | null {
    const value = this.stepDurations()[agentName];
    return value === undefined ? null : `${(value / 1000).toFixed(1)} s`;
  }

  formatCost(value: number): string {
    return formatMoney(value);
  }

  referenceFor(chunkId: string): string | null {
    const citation = this.result()?.fallbackCitations?.find((item) => item.chunkId === chunkId);
    const page = citation?.page ?? this.manualResults().find((item) => item.chunkId === chunkId)?.citation.page;
    return page === null || page === undefined ? null : `page ${page}`;
  }

  startRun(event: Event): void {
    event.preventDefault();
    const symptom = this.symptom().trim();
    if (symptom.length < 10 || this.running()) {
      return;
    }

    const runId = crypto.randomUUID();
    this.running.set(true);
    this.elapsed.set(0);
    this.result.set(null);
    this.recordedRun.set(null);
    this.manualResults.set([]);
    this.referenceSubscription?.unsubscribe();
    this.referenceSubscription = null;
    this.refusal.set(null);
    this.error.set(null);
    this.created.set(null);

    const startedAt = Date.now();
    this.stopTimer();
    this.timer = setInterval(() => this.elapsed.set(Date.now() - startedAt), 250);

    const hint = this.equipmentHint().trim();
    this.subscription = this.api.analyze(symptom, hint.length > 0 ? hint : null, runId).subscribe({
      next: (analysis) => {
        this.finishRun();
        this.result.set(analysis);
        this.createEquipment.set(this.equipmentHint().trim());
        this.loadRun(runId);
        const needsPageLookup = analysis.diagnosticPlan?.steps.some((step) => {
          if (!step.evidenceChunkId) {
            return false;
          }
          const citation = analysis.fallbackCitations?.find((item) => item.chunkId === step.evidenceChunkId);
          return citation?.page === null || citation?.page === undefined;
        });
        if (needsPageLookup) {
          this.loadManualReferences(symptom);
        }
      },
      error: (error: unknown) => {
        this.finishRun();
        const blocked = readBudgetRefusal(error);
        if (blocked) {
          this.refusal.set(blocked);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }

  cancel(): void {
    this.subscription?.unsubscribe();
    this.subscription = null;
    this.finishRun();
    this.error.set('Diagnosis cancelled.');
  }

  createWorkOrder(): void {
    const analysis = this.result();
    const draft = analysis?.draft;
    if (!draft || this.creating() || this.created()) {
      return;
    }

    const equipmentName = this.createEquipment().trim();
    if (!equipmentName) {
      this.error.set('Choose the equipment this work order belongs to before creating it.');
      return;
    }

    this.creating.set(true);
    this.error.set(null);

    this.api
      .createWorkOrder({
        title: draft.title,
        symptom: draft.description,
        equipmentName
      })
      .subscribe({
        next: (body) => {
          const workOrderId = (body ?? '').trim().replace(/^"|"$/g, '');
          const prerequisites = analysis?.diagnosticPlan?.safetyPrerequisites ?? [];
          this.addPrerequisites(workOrderId, prerequisites, 0);
        },
        error: (error: unknown) => {
          this.creating.set(false);
          this.error.set(describeError(error));
        }
      });
  }

  private addPrerequisites(
    workOrderId: string,
    prerequisites: Array<{ description: string; isMandatory: boolean }>,
    index: number
  ): void {
    if (index >= prerequisites.length) {
      this.creating.set(false);
      this.createdPrerequisites.set(prerequisites.length);
      this.created.set(workOrderId);
      void this.router.navigate(['/work-orders', workOrderId], { queryParams: { created: '1' } });
      return;
    }

    const prerequisite = prerequisites[index];
    this.api
      .addSafetyPrerequisite(workOrderId, {
        description: prerequisite.description,
        isMandatory: prerequisite.isMandatory,
        sortOrder: index
      })
      .subscribe({
        next: () => this.addPrerequisites(workOrderId, prerequisites, index + 1),
        error: (error: unknown) => {
          this.creating.set(false);
          this.error.set(`Work order created, but safety step ${index + 1} could not be added: ${describeError(error)}`);
          void this.router.navigate(['/work-orders', workOrderId], { queryParams: { created: '1' } });
        }
      });
  }

  private loadRun(runId: string): void {
    this.api.agentRun(runId).subscribe({
      next: (run) => this.recordedRun.set(run),
      error: () => this.recordedRun.set(null)
    });
  }

  private loadManualReferences(symptom: string): void {
    this.referenceSubscription = this.api.search(symptom, 8).subscribe({
      next: (response) => this.manualResults.set(response.results),
      error: () => {
        this.manualResults.set([]);
        this.error.set('Page references could not be loaded. Check the manual before acting.');
      }
    });
  }

  private finishRun(): void {
    this.running.set(false);
    this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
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

}
