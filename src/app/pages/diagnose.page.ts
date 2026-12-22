import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, computed, effect, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService, describeError, readBudgetRefusal, readProblemDetail } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { DEMO_SYMPTOM } from '../core/config';
import { PageState } from '../core/page-state';
import { actorLabel, formatDateTime, formatMoney, priorityStyle } from '../core/format';
import {
  AgentEvent,
  AgentRun,
  AnalyzeResponse,
  BudgetRefusal,
  DiagnosticStep,
  Equipment,
  SearchResult,
  WorkOrder
} from '../core/models';
import { BudgetRefusalCardComponent } from '../shared/budget-refusal-card.component';
import { RunDrawerComponent } from '../shared/run-drawer.component';
import { StatusBadgeComponent } from '../shared/status-badge.component';

interface AgentCard {
  name: string;
  label: string;
  does: string;
  tools: string[];
}

interface PassageReference {
  title: string | null;
  section: string | null;
  page: number | null;
  content: string | null;
}

/** What the diagnose page keeps between visits: the run result and the draft it produced. */
interface SavedDiagnosis {
  result: AnalyzeResponse | null;
  workOrder: WorkOrder | null;
  equipmentHint: string;
  passages: Record<string, SearchResult>;
  refusal: BudgetRefusal | null;
}

const SAVED_DIAGNOSIS = 'diagnose.result';

@Component({
  selector: 'app-diagnose-page',
  standalone: true,
  imports: [BudgetRefusalCardComponent, RunDrawerComponent, StatusBadgeComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Diagnosis</p>
          <h1 class="page-title mt-1">Diagnose a fault</h1>
          <p class="page-sub max-w-2xl">
            Describe what the machine is doing. Three agents search the manuals, plan the checks and the safety steps,
            then draft a work order for a supervisor to approve.
          </p>
        </div>
        @if (workOrder(); as wo) {
          <a [routerLink]="['/work-orders', wo.id]" class="btn-secondary">Open the work order record</a>
        }
      </header>

      <!-- Input: the whole product starts with one symptom -->
      @if (!reviewMode()) {
        <section class="panel panel-pad">
          <form (submit)="startRun($event)" class="space-y-4">
            <div class="grid gap-4 lg:grid-cols-[1fr_14rem]">
              <div>
                <label class="label" for="symptom">What is the equipment doing?</label>
                <textarea
                  id="symptom"
                  rows="3"
                  class="input resize-y leading-relaxed"
                  placeholder="Pump vibrating and losing pressure on line 1, with readings if you have them."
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
                  Diagnosing
                } @else {
                  Start diagnosis
                }
              </button>
              <button type="button" class="btn-ghost" (click)="useExample()" [disabled]="running()">
                Use the example symptom
              </button>
              @if (running()) {
                <span class="ml-auto inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] text-amber-200">
                  <span class="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-amber-400"></span>
                  {{ elapsedLabel() }} elapsed
                </span>
              }
            </div>
          </form>
        </section>
      }

      <!-- The three agents -->
      @if (!reviewMode()) {
        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">The three agents</p>
              <p class="text-[11px] text-slate-500">
                One call runs them in order; the run log records each one's timing when it finishes.
              </p>
            </div>
            @if (run(); as recorded) {
              <span class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                {{ runStatusLabel() }} · {{ formatCost(recorded.totalCostUsd) }}
              </span>
            }
          </div>

          <div class="grid gap-px bg-slate-800/60 md:grid-cols-3">
            @for (agent of agents; track agent.name) {
              <div class="bg-slate-900/40 px-5 py-4" [class.opacity-50]="agentState(agent.name) === 'skipped'">
                <div class="flex items-center justify-between">
                  <span class="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 font-mono text-[11px] text-amber-200">
                    {{ $index + 1 }}
                  </span>
                  @switch (agentState(agent.name)) {
                    @case ('working') {
                      <span class="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-amber-300">
                        <span class="h-1.5 w-1.5 animate-pulseSoft rounded-full bg-amber-400"></span>
                        working
                      </span>
                    }
                    @case ('done') {
                      <span class="font-mono text-[11px] text-emerald-300">{{ agentDuration(agent.name) }}</span>
                    }
                    @case ('stopped') {
                      <span class="text-[10px] uppercase tracking-wider text-rose-300">stopped</span>
                    }
                    @case ('skipped') {
                      <span class="text-[10px] uppercase tracking-wider text-slate-600">did not run</span>
                    }
                    @case ('unknown') {
                      <span class="text-[10px] uppercase tracking-wider text-slate-600">run log unavailable</span>
                    }
                    @default {
                      <span class="h-1.5 w-1.5 rounded-full bg-slate-700"></span>
                    }
                  }
                </div>
                <p class="mt-2.5 text-[13px] font-medium text-slate-100">{{ agent.label }}</p>
                <p class="mt-1 text-[11.5px] leading-relaxed text-slate-500">{{ agent.does }}</p>
                <div class="mt-2 flex flex-wrap gap-1">
                  @for (tool of agent.tools; track tool) {
                    <span class="rounded border border-slate-800 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                      {{ tool }}
                    </span>
                  }
                </div>
              </div>
            }
          </div>

          @if (skippedAgents().length > 0) {
            <p class="border-t border-slate-800/80 bg-slate-950/40 px-5 py-2.5 text-[11.5px] leading-relaxed text-slate-500">
              The diagnosis stopped after {{ lastRanAgent() || 'the first step' }}, so
              {{ skippedAgents().join(' and ') }} did not run. Nothing failed there.
            </p>
          }
        </section>
      }

      @if (refusal(); as blocked) {
        <app-budget-refusal-card [refusal]="blocked" />
      }

      @if (providerDown()) {
        <section class="overflow-hidden rounded-2xl border border-rose-500/40 bg-rose-950/30">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-rose-500/25 bg-rose-500/10 px-5 py-3">
            <div class="flex items-center gap-2.5">
              <span class="flex h-7 w-7 items-center justify-center rounded-full bg-rose-500/20 text-rose-100">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" class="h-4 w-4">
                  <path d="M12 8v5M12 16.5v.5" stroke-linecap="round" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              </span>
              <div>
                <p class="text-sm font-semibold text-rose-50">The model provider did not answer</p>
                <p class="text-[11px] text-rose-200/70">Diagnosis did not run</p>
              </div>
            </div>
            <span class="rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 font-mono text-[10px] text-rose-100">
              HTTP 503 · provider down
            </span>
          </div>
          <div class="px-5 py-4">
            <p class="text-[13px] leading-relaxed text-rose-50/90">
              The diagnosis did not run. Nothing was analysed and no allowance was spent, so there is nothing here to
              act on and nothing to pay for.
            </p>
            @if (providerDetail(); as detail) {
              <p class="mt-3 rounded-xl border border-rose-400/25 bg-rose-950/40 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-rose-100/80">
                {{ detail }}
              </p>
            } @else {
              <p class="mt-2 text-[12px] leading-relaxed text-rose-200/70">
                The request came back with no explanation attached.
              </p>
            }
            <p class="mt-2 text-[12px] leading-relaxed text-rose-200/70">
              This is not the manuals refusing the question and it is not the allowance running out. If it keeps
              happening, whoever runs the API can check that the model provider is reachable.
            </p>
            <button type="button" class="btn-secondary mt-3" (click)="providerDown.set(false)">Dismiss</button>
          </div>
        </section>
      }

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm leading-relaxed text-rose-200">
          {{ error() }}
        </div>
      }

      @if (result(); as analysis) {
        @if (analysis.cachedResponse) {
          <div class="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-[12.5px] text-sky-100">
            This symptom was already analysed, so no additional allowance was used.
          </div>
        }

        @if (analysis.status === 'PartialSuccess') {
          <div class="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] leading-relaxed text-amber-100">
            The checks were planned but the work order could not be drafted. Review the checks below.
          </div>
        }

        @if (analysis.status === 'Refused') {
          <div class="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] leading-relaxed text-amber-100">
            No likely fault was found in the manuals for this symptom. Add the machine name, the readings or when it
            started, then start again.
          </div>
        }

        @if (analysis.status === 'Degraded') {
          <div class="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] leading-relaxed text-amber-100">
            The full diagnosis did not finish. These manual references are what the search did find; check them before
            deciding anything.
            @if (analysis.fallbackCitations && analysis.fallbackCitations.length > 0) {
              <ul class="mt-2 space-y-1">
                @for (citation of analysis.fallbackCitations; track citation.chunkId) {
                  <li class="flex items-center justify-between gap-3 rounded-lg border border-amber-400/20 bg-slate-950/30 px-3 py-1.5">
                    <span class="min-w-0 truncate text-[11px] text-amber-100/80">{{ citation.section || 'Manual passage' }}</span>
                    <span class="shrink-0 font-mono text-[11px] text-amber-200">
                      {{ citation.page === null ? 'see the manual' : 'page ' + citation.page }}
                    </span>
                  </li>
                }
              </ul>
            }
          </div>
        }
      }

      <!-- Plan: the checks and the safety steps -->
      @if (result()?.diagnosticPlan; as plan) {
        <div class="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div>
                <p class="text-sm font-semibold text-slate-100">Diagnostic steps</p>
                <p class="text-[11px] text-slate-500">Each step carries the manual passage behind it</p>
              </div>
              <span class="font-mono text-[11px] text-slate-500">{{ plan.steps.length }} steps</span>
            </div>

            @if (plan.reasoning) {
              <p class="border-b border-slate-800/70 bg-slate-950/30 px-5 py-3 text-[12.5px] leading-relaxed text-slate-400">
                {{ plan.reasoning }}
              </p>
            }

            <ol class="divide-y divide-slate-800/70">
              @for (step of plan.steps; track $index) {
                <li class="px-5 py-3.5">
                  <div class="flex gap-2.5">
                    <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">
                      {{ $index + 1 }}
                    </span>
                    <div class="min-w-0 flex-1">
                      <p class="text-[13px] leading-snug text-slate-200">{{ step.description }}</p>

                      @if (referenceFor(step); as reference) {
                        <div class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                          <span class="text-slate-500">{{ reference.title || 'Manual passage' }}</span>
                          @if (reference.section) {
                            <span class="text-slate-600">·</span>
                            <span class="text-slate-500">{{ reference.section }}</span>
                          }
                          <span class="text-slate-600">·</span>
                          <span class="font-mono" [class]="reference.page === null ? 'text-slate-600' : 'text-amber-200/80'">
                            {{ reference.page === null ? 'page not in this search' : 'page ' + reference.page }}
                          </span>
                          @if (reference.content) {
                            <button
                              type="button"
                              class="ml-1 rounded border border-slate-700/70 px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
                              (click)="togglePassage($index)"
                            >
                              {{ isPassageOpen($index) ? 'Hide the passage' : 'Read the passage' }}
                            </button>
                          } @else {
                            <a
                              routerLink="/ask"
                              [queryParams]="{ question: step.description }"
                              class="ml-1 rounded border border-slate-700/70 px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
                            >
                              Look it up
                            </a>
                          }
                        </div>
                        @if (isPassageOpen($index) && reference.content) {
                          <blockquote class="mt-2 rounded-lg border-l-2 border-amber-400/40 bg-slate-950/50 px-3 py-2 text-[12px] leading-relaxed text-slate-400">
                            {{ reference.content }}
                          </blockquote>
                        }
                      } @else {
                        <p class="mt-1 text-[11px] text-slate-600">No manual passage is attached to this step.</p>
                      }
                    </div>
                  </div>
                </li>
              } @empty {
                <li class="px-5 py-4 text-[13px] text-slate-500">No checks were identified. Add more detail and try again.</li>
              }
            </ol>
          </section>

          <!-- Safety -->
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div>
                <p class="text-sm font-semibold text-slate-100">Safety steps</p>
                <p class="text-[11px] text-slate-500">
                  @if (workOrder()) {
                    Tick each one as it is done. Mandatory steps block the submission.
                  } @else {
                    They become tickable once the draft work order exists.
                  }
                </p>
              </div>
              <span class="font-mono text-[11px] text-slate-500">
                {{ mandatoryDone() }}/{{ mandatoryTotal() }} mandatory done
                @if (optionalTotal() > 0) {
                  <span class="text-slate-600">· {{ optionalTotal() }} optional</span>
                }
              </span>
            </div>

            @if (workOrder(); as wo) {
              <ul class="divide-y divide-slate-800/70">
                @for (item of wo.safetyPrerequisites; track item.id) {
                  <li class="flex items-start gap-2.5 px-5 py-3">
                    <input
                      type="checkbox"
                      class="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-600 bg-slate-900"
                      [checked]="!!item.completedAtUtc"
                      [disabled]="!canTick() || !!item.completedAtUtc"
                      (change)="completeStep(item.id)"
                    />
                    <div class="min-w-0">
                      <p class="text-[13px] leading-snug" [class]="item.completedAtUtc ? 'text-slate-500 line-through' : 'text-slate-200'">
                        {{ item.description }}
                      </p>
                      <p class="mt-0.5 text-[10px] uppercase tracking-wider"
                         [class]="item.isMandatory ? 'text-rose-300/80' : 'text-slate-600'">
                        {{ item.isMandatory ? 'mandatory' : 'optional' }}
                        @if (item.completedAtUtc) {
                          <span class="ml-1 normal-case tracking-normal text-slate-500">
                            · ticked {{ when(item.completedAtUtc) }}
                          </span>
                        }
                      </p>
                    </div>
                  </li>
                } @empty {
                  <li class="px-5 py-4 text-[13px] text-slate-500">This work order has no safety steps.</li>
                }
              </ul>
            } @else {
              <ul class="divide-y divide-slate-800/70">
                @for (item of plan.safetyPrerequisites; track $index) {
                  <li class="flex items-start gap-2.5 px-5 py-3">
                    <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" [class]="item.isMandatory ? 'bg-rose-400' : 'bg-slate-600'"></span>
                    <div>
                      <p class="text-[13px] leading-snug text-slate-200">{{ item.description }}</p>
                      <p class="mt-0.5 text-[10px] uppercase tracking-wider"
                         [class]="item.isMandatory ? 'text-rose-300/80' : 'text-slate-600'">
                        {{ item.isMandatory ? 'mandatory' : 'optional' }}
                      </p>
                    </div>
                  </li>
                } @empty {
                  <li class="px-5 py-4 text-[13px] text-slate-500">No safety steps were identified.</li>
                }
              </ul>
            }
          </section>
        </div>
      }

      <!-- The draft work order -->
      @if (result()?.draft; as draft) {
        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div class="flex items-center gap-2.5">
              <p class="text-sm font-semibold text-slate-100">Draft work order</p>
              <span class="rounded-full border px-2 py-0.5 text-[10px] font-medium" [class]="priorityClass(draft.priority)">
                {{ draft.priority || 'no priority' }}
              </span>
            </div>
            @if (workOrder(); as wo) {
              <app-status-badge [status]="wo.status" />
            } @else {
              <span class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2.5 py-1 text-[10px] text-slate-400">
                Not created yet
              </span>
            }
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
            @if (!workOrder()) {
              <button type="button" class="btn-primary" [disabled]="creating()" (click)="createDraft()">
                @if (creating()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Creating the draft
                } @else {
                  Create the draft work order
                }
              </button>
              <p class="max-w-md text-[11px] leading-relaxed text-slate-500">
                Creates the draft and adds the {{ planSafetyCount() }} safety steps above, so they can be ticked off.
              </p>
            } @else if (canSubmit()) {
              <button type="button" class="btn-primary" [disabled]="submitting()" (click)="submitForApproval()">
                @if (submitting()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Sending
                } @else {
                  Send for supervisor approval
                }
              </button>
              <p class="max-w-md text-[11px] leading-relaxed text-slate-500">
                All mandatory safety steps are ticked. Only a supervisor can approve it.
              </p>
            } @else {
              <p class="text-[11px] leading-relaxed text-amber-200/80">
                {{ mandatoryLeftLabel() }}
              </p>
            }
          </div>
        </section>
      }

      <!-- Waiting for the supervisor -->
      @if (workOrder(); as wo) {
        @if (wo.status === 'PendingApproval' && !isSupervisor()) {
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div>
                <p class="text-sm font-semibold text-slate-100">Waiting for a supervisor</p>
                <p class="text-[11px] text-slate-500">
                  Submitted {{ when(wo.updatedAtUtc) }}. The person who raised it cannot approve it.
                </p>
              </div>
              <app-status-badge [status]="wo.status" />
            </div>
            <div class="flex flex-wrap items-center gap-3 px-5 py-4">
              <button type="button" class="btn-primary" (click)="auth.signOut()">
                Sign out for the supervisor
              </button>
              <p class="max-w-md text-[11px] leading-relaxed text-slate-500">
                The order is waiting in Approvals. Signing out returns to the login screen so a supervisor can sign in
                with their own account; the API refuses approval from any other role.
              </p>
            </div>
          </section>
        }

        <!-- The supervisor's decision -->
        @if (isSupervisor()) {
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div>
                <p class="text-sm font-semibold text-slate-100">Supervisor decision</p>
                <p class="text-[11px] text-slate-500">Raised by {{ actor(wo.createdBy) }} · {{ wo.equipmentName }}</p>
              </div>
              <app-status-badge [status]="wo.status" />
            </div>

            <div class="panel-pad space-y-4">
              <div>
                <p class="text-base font-semibold text-slate-50">{{ wo.title }}</p>
                <p class="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-slate-400">{{ wo.symptom }}</p>
              </div>

              <div class="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                <p class="text-[11px] uppercase tracking-wider text-slate-500">Safety steps on the record</p>
                <ul class="mt-1.5 space-y-1">
                  @for (item of wo.safetyPrerequisites; track item.id) {
                    <li class="flex items-start gap-2 text-[12px]">
                      <span class="mt-0.5 font-mono text-[11px]" [class]="item.completedAtUtc ? 'text-emerald-400' : 'text-slate-600'">
                        {{ item.completedAtUtc ? '✓' : '○' }}
                      </span>
                      <span [class]="item.completedAtUtc ? 'text-slate-400' : 'text-slate-300'">{{ item.description }}</span>
                      @if (item.isMandatory) {
                        <span class="ml-auto shrink-0 text-[10px] uppercase tracking-wider text-rose-300/70">mandatory</span>
                      }
                    </li>
                  }
                </ul>
              </div>

              @if (wo.approvalActions.length > 0) {
                <ul class="space-y-1 text-[11px] text-slate-500">
                  @for (action of wo.approvalActions; track action.id) {
                    <li>{{ action.actionType }} · {{ actor(action.actorUserId) }} · {{ when(action.occurredAtUtc) }}</li>
                  }
                </ul>
              }

              @if (wo.status === 'PendingApproval') {
                <div>
                  <label class="label" for="decision-comment">Comment for the record</label>
                  <textarea
                    id="decision-comment"
                    rows="2"
                    class="input resize-y"
                    placeholder="Optional. Recorded against the decision."
                    [value]="decisionComment()"
                    (input)="decisionComment.set(valueOf($event))"
                  ></textarea>
                </div>

                @if (showEdit()) {
                  <div class="grid gap-3 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
                    <div>
                      <label class="label" for="edit-title">Title</label>
                      <input id="edit-title" class="input" type="text" [value]="editTitle()" (input)="editTitle.set(valueOf($event))" />
                    </div>
                    <div>
                      <label class="label" for="edit-symptom">Symptom</label>
                      <textarea id="edit-symptom" rows="3" class="input resize-y" [value]="editSymptom()" (input)="editSymptom.set(valueOf($event))"></textarea>
                    </div>
                  </div>
                }

                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" class="btn-primary" [disabled]="deciding()" (click)="decide('approve')">
                    {{ deciding() ? 'Saving…' : 'Approve' }}
                  </button>
                  <button type="button" class="btn-secondary" [disabled]="deciding()" (click)="toggleEdit()">
                    {{ showEdit() ? 'Close the edit form' : 'Edit and approve' }}
                  </button>
                  @if (showEdit()) {
                    <button type="button" class="btn-primary" [disabled]="deciding()" (click)="decide('edit-and-approve')">
                      Save edits and approve
                    </button>
                  }
                  <button type="button" class="btn-danger ml-auto" [disabled]="deciding()" (click)="decide('reject')">
                    Return for changes
                  </button>
                </div>

                @if (decisionError()) {
                  <p class="text-[12px] text-rose-300" role="alert">{{ decisionError() }}</p>
                }
              } @else {
                <div class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-[12.5px] text-emerald-100">
                  {{ decisionSummary(wo) }}
                </div>
              }
            </div>
          </section>
        }
      }

      @if (run() || result()) {
        <app-run-drawer mode="run" [run]="run()" />
      }
    </div>
  `
})
export class DiagnosePage implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  readonly auth = inject(AuthService);

  readonly agents: AgentCard[] = [
    {
      name: 'SymptomMatcher',
      label: 'Symptom matcher',
      does: 'Searches the manuals and the fault history for this symptom and ranks the likely faults.',
      tools: ['SearchManuals', 'QueryFaultHistory']
    },
    {
      name: 'DiagnosticSafetyPlanner',
      label: 'Diagnostic and safety planner',
      does: 'Turns the fault into the checks to run, and the safety steps that must be signed off first.',
      tools: ['GetEquipmentSpecs', 'GenerateSafetyChecklist']
    },
    {
      name: 'WorkOrderGenerator',
      label: 'Work order writer',
      does: 'Writes the work order: title, description, parts and priority.',
      tools: ['DraftWorkOrder', 'ValidateBudget']
    }
  ];

  private readonly pageState = inject(PageState);
  private readonly router = inject(Router);

  constructor() {
    // The last diagnosis stays on the page when someone switches tabs and comes back. A new run
    // replaces it; nothing else clears it.
    effect(() => {
      const result = this.result();
      const workOrder = this.workOrder();
      if (!result && !workOrder) {
        this.pageState.clear(SAVED_DIAGNOSIS);
        return;
      }
      const saved: SavedDiagnosis = {
        result,
        workOrder,
        equipmentHint: this.equipmentHint(),
        passages: this.passages(),
        refusal: this.refusal()
      };
      this.pageState.write(SAVED_DIAGNOSIS, saved);
    });
  }

  readonly symptom = signal('');
  readonly equipmentHint = signal('P-101');
  readonly equipment = signal<Equipment[]>([]);

  readonly running = signal(false);
  readonly elapsed = signal(0);
  readonly result = signal<AnalyzeResponse | null>(null);
  readonly run = signal<AgentRun | null>(null);
  readonly passages = signal<Record<string, SearchResult>>({});
  readonly refusal = signal<BudgetRefusal | null>(null);
  readonly providerDown = signal(false);
  /** The provider's own words from the 503 problem document, when it carried any. */
  readonly providerDetail = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  private readonly openPassages = signal<ReadonlySet<string>>(new Set());

  readonly workOrder = signal<WorkOrder | null>(null);
  readonly creating = signal(false);
  readonly submitting = signal(false);
  readonly deciding = signal(false);
  readonly decisionError = signal<string | null>(null);
  readonly decisionComment = signal('');
  readonly showEdit = signal(false);
  readonly editTitle = signal('');
  readonly editSymptom = signal('');

  private timer: ReturnType<typeof setInterval> | null = null;
  private subscription: Subscription | null = null;
  private passageSubscription: Subscription | null = null;

  readonly isSupervisor = computed(() => this.auth.isSupervisor());

  /** A supervisor opens the page with ?workOrder=<id>: no run, just the decision. */
  readonly reviewMode = computed(() => this.isSupervisor() && this.workOrder() !== null && this.result() === null);

  readonly elapsedLabel = computed(() => {
    const seconds = Math.floor(this.elapsed() / 1000);
    return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  });

  /**
   * The checklist on screen: the work order's own steps once it exists, the planned steps before that.
   * The header counts mandatory steps against mandatory steps, never against the whole list.
   */
  private readonly safetyItems = computed(() => {
    const order = this.workOrder();
    if (order) {
      return order.safetyPrerequisites.map((item) => ({
        isMandatory: item.isMandatory,
        completed: !!item.completedAtUtc
      }));
    }
    return (this.result()?.diagnosticPlan?.safetyPrerequisites ?? []).map((item) => ({
      isMandatory: item.isMandatory,
      completed: false
    }));
  });

  readonly mandatoryTotal = computed(() => this.safetyItems().filter((item) => item.isMandatory).length);

  readonly mandatoryDone = computed(
    () => this.safetyItems().filter((item) => item.isMandatory && item.completed).length
  );

  readonly optionalTotal = computed(() => this.safetyItems().filter((item) => !item.isMandatory).length);

  readonly canTick = computed(() => {
    const status = this.workOrder()?.status;
    return status === 'Draft' || status === 'Rejected';
  });

  readonly canSubmit = computed(() => {
    const order = this.workOrder();
    if (!order) {
      return false;
    }
    const open = order.status === 'Draft' || order.status === 'Rejected';
    return open && order.safetyPrerequisites.length > 0 && this.mandatoryDone() === this.mandatoryTotal();
  });

  ngOnInit(): void {
    const saved = this.pageState.read<SavedDiagnosis>(SAVED_DIAGNOSIS);
    if (saved) {
      this.result.set(saved.result);
      this.workOrder.set(saved.workOrder);
      this.equipmentHint.set(saved.equipmentHint || this.equipmentHint());
      this.passages.set(saved.passages ?? {});
      this.refusal.set(saved.refusal);
    }

    this.api.equipment().subscribe({
      next: (items) => this.equipment.set(items),
      error: () => this.equipment.set([])
    });

    // A machine page hands the machine over in the query string, so the dropdown arrives preselected.
    const machine = this.route.snapshot.queryParamMap.get('machine');
    if (machine && machine.trim().length > 0) {
      this.equipmentHint.set(machine.trim());
    }

    const workOrderId = this.route.snapshot.queryParamMap.get('workOrder');
    if (workOrderId) {
      this.loadWorkOrder(workOrderId);
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
    this.subscription?.unsubscribe();
    this.passageSubscription?.unsubscribe();
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  useExample(): void {
    this.symptom.set(DEMO_SYMPTOM);
    this.equipmentHint.set('P-101');
  }

  formatCost(value: number | null | undefined): string {
    return formatMoney(value);
  }

  when(iso: string | null | undefined): string {
    return formatDateTime(iso);
  }

  actor(userId: string | null | undefined): string {
    return actorLabel(userId, this.auth.userId());
  }

  priorityClass(priority: string): string {
    return priorityStyle(priority);
  }

  planSafetyCount(): number {
    return this.result()?.diagnosticPlan?.safetyPrerequisites.length ?? 0;
  }

  mandatoryLeftLabel(): string {
    const status = this.workOrder()?.status;
    if (status !== 'Draft' && status !== 'Rejected') {
      return 'This work order is no longer open for submission.';
    }
    const left = this.mandatoryTotal() - this.mandatoryDone();
    return left === 0
      ? 'Add at least one safety step before submitting.'
      : `${left} mandatory safety ${left === 1 ? 'step is' : 'steps are'} still open. Tick them off above to send it.`;
  }

  runStatusLabel(): string {
    const status = this.run()?.status;
    if (!status) {
      return 'Running';
    }
    return status === 'Success' ? 'Completed' : status === 'PartialSuccess' ? 'Stopped early' : status;
  }

  agentState(name: string): 'idle' | 'working' | 'done' | 'stopped' | 'skipped' | 'unknown' {
    if (this.running()) {
      return 'working';
    }

    const run = this.run();
    if (!run) {
      return this.result() ? 'unknown' : 'idle';
    }

    const completed = run.events.find(
      (event) => event.eventType === 'AgentStepCompleted' && event.agentName === name
    );
    if (!completed) {
      // The run finished without reaching this agent: it did not run, it did not break.
      return 'skipped';
    }
    return completed.success === false ? 'stopped' : 'done';
  }

  /** The agents the run never reached, in pipeline order. */
  readonly skippedAgents = computed(() => {
    if (this.running() || !this.result()) {
      return [];
    }
    const run = this.run();
    if (!run) {
      return [];
    }
    return this.agents.filter((agent) => this.agentState(agent.name) === 'skipped').map((agent) => agent.label);
  });

  /** The agent that ran last, for the "it stopped here" line. */
  readonly lastRanAgent = computed(() => {
    const run = this.run();
    if (!run) {
      return null;
    }
    const done = this.agents.filter((agent) => this.agentState(agent.name) === 'done' || this.agentState(agent.name) === 'stopped');
    return done.length > 0 ? done[done.length - 1].label : null;
  });

  agentDuration(name: string): string {
    const run = this.run();
    if (!run) {
      return '';
    }
    const completed = run.events.find(
      (event) => event.eventType === 'AgentStepCompleted' && event.agentName === name
    );
    if (!completed) {
      return '';
    }
    const duration = this.payloadNumber(completed, 'DurationMs');
    return duration === null ? '' : `${(duration / 1000).toFixed(1)} s`;
  }

  referenceFor(step: DiagnosticStep): PassageReference | null {
    // The server now resolves the passage itself. A present-but-null evidence means it resolved
    // nothing, which is an honest empty result and must not be papered over by a client search.
    if (step.evidence !== undefined) {
      if (step.evidence === null) {
        return null;
      }
      return {
        title: step.evidence.documentTitle,
        section: step.evidence.section,
        page: step.evidence.page,
        content: step.evidence.content
      };
    }

    // Older API: no evidence field at all, so fall back to the chunk lookup.
    const chunkId = step.evidenceChunkId;
    if (!chunkId) {
      return null;
    }

    const passage = this.passages()[chunkId];
    if (passage) {
      return {
        title: passage.citation.documentTitle,
        section: passage.citation.section,
        page: passage.citation.page,
        content: passage.content
      };
    }

    const fallback = this.result()?.fallbackCitations?.find((item) => item.chunkId === chunkId);
    if (fallback) {
      return { title: null, section: fallback.section, page: fallback.page, content: null };
    }

    return null;
  }

  isPassageOpen(index: number): boolean {
    return this.openPassages().has(String(index));
  }

  togglePassage(index: number): void {
    const key = String(index);
    const next = new Set(this.openPassages());
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.openPassages.set(next);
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
    this.run.set(null);
    this.passages.set({});
    this.refusal.set(null);
    this.providerDown.set(false);
    this.providerDetail.set(null);
    this.error.set(null);
    this.workOrder.set(null);
    this.decisionComment.set('');
    this.showEdit.set(false);
    this.decisionError.set(null);
    this.openPassages.set(new Set());
    this.passageSubscription?.unsubscribe();
    this.passageSubscription = null;

    const startedAt = Date.now();
    this.stopTimer();
    this.timer = setInterval(() => this.elapsed.set(Date.now() - startedAt), 250);

    const hint = this.equipmentHint().trim();
    this.subscription = this.api.analyze(symptom, hint.length > 0 ? hint : null, runId).subscribe({
      next: (analysis) => {
        this.finishRun();
        this.result.set(analysis);
        this.loadRun(runId);
        // Only older API builds need the client-side lookup; with step evidence the plan is complete.
        const needsLookup = analysis.diagnosticPlan?.steps.some(
          (step) => step.evidence === undefined && !!step.evidenceChunkId
        );
        if (needsLookup) {
          this.loadPassages(symptom);
        }
      },
      error: (error: unknown) => {
        this.finishRun();
        const blocked = readBudgetRefusal(error);
        if (blocked) {
          this.refusal.set(blocked);
          return;
        }
        // 503 with no payload: the model provider is down and nothing was diagnosed.
        // That is not a refusal about the manuals, so it must not look like one.
        if (error instanceof HttpErrorResponse && error.status === 503) {
          this.providerDetail.set(readProblemDetail(error));
          this.providerDown.set(true);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }

  createDraft(): void {
    const draft = this.result()?.draft;
    if (!draft || this.creating() || this.workOrder()) {
      return;
    }

    const equipmentName = this.equipmentHint().trim();
    if (!equipmentName) {
      this.error.set('Choose the machine this work order belongs to before creating it.');
      return;
    }

    this.creating.set(true);
    this.error.set(null);

    this.api
      .createWorkOrder({ title: draft.title, symptom: draft.description, equipmentName })
      .subscribe({
        next: (body) => {
          const workOrderId = (body ?? '').trim().replace(/^"|"$/g, '');
          const prerequisites = this.result()?.diagnosticPlan?.safetyPrerequisites ?? [];
          this.addPrerequisites(workOrderId, prerequisites, 0);
        },
        error: (error: unknown) => {
          this.creating.set(false);
          this.error.set(describeError(error));
        }
      });
  }

  completeStep(prerequisiteId: string): void {
    const order = this.workOrder();
    if (!order || !this.canTick()) {
      return;
    }

    this.error.set(null);
    this.api.completeSafetyPrerequisite(order.id, prerequisiteId, null).subscribe({
      next: () => this.loadWorkOrder(order.id),
      error: (error: unknown) => this.error.set(describeError(error))
    });
  }

  submitForApproval(): void {
    const order = this.workOrder();
    if (!order || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.error.set(null);
    this.api.submitWorkOrder(order.id).subscribe({
      next: () => {
        this.submitting.set(false);
        this.loadWorkOrder(order.id);
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  toggleEdit(): void {
    const order = this.workOrder();
    if (!this.showEdit() && order) {
      this.editTitle.set(order.title);
      this.editSymptom.set(order.symptom);
    }
    this.showEdit.update((open) => !open);
  }

  decide(kind: 'approve' | 'reject' | 'edit-and-approve'): void {
    const order = this.workOrder();
    if (!order || this.deciding()) {
      return;
    }

    const comment = this.decisionComment().trim() || null;
    this.deciding.set(true);
    this.decisionError.set(null);

    const request =
      kind === 'approve'
        ? this.api.approveWorkOrder(order.id, comment)
        : kind === 'reject'
          ? this.api.rejectWorkOrder(order.id, comment)
          : this.api.editAndApproveWorkOrder(order.id, {
              comment,
              title: this.editTitle().trim() || null,
              symptom: this.editSymptom().trim() || null
            });

    request.subscribe({
      next: () => {
        this.deciding.set(false);
        this.showEdit.set(false);
        this.loadWorkOrder(order.id);
      },
      error: (error: unknown) => {
        this.deciding.set(false);
        this.decisionError.set(describeError(error));
      }
    });
  }

  decisionSummary(order: WorkOrder): string {
    switch (order.status) {
      case 'Approved':
        return `Approved by ${this.actor(order.decisionBy)} at ${this.when(order.decisionAtUtc)}. Dispatch it from the work order record when the crew is ready.`;
      case 'Rejected':
        return `Returned for changes by ${this.actor(order.decisionBy)} at ${this.when(order.decisionAtUtc)}. The author can edit and submit it again.`;
      case 'Dispatched':
        return 'Approved and sent to the floor.';
      default:
        return 'No decision recorded yet.';
    }
  }

  private addPrerequisites(
    workOrderId: string,
    prerequisites: Array<{ description: string; isMandatory: boolean }>,
    index: number
  ): void {
    if (index >= prerequisites.length) {
      this.creating.set(false);
      // The next thing anyone does with a fresh draft is read or approve it, so go straight to its
      // record rather than to a list where they have to find the row they just made.
      void this.router.navigate(['/work-orders', workOrderId], { state: { justCreated: true } });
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
          this.error.set(
            `The draft was created, but safety step ${index + 1} could not be added: ${describeError(error)}`
          );
          this.loadWorkOrder(workOrderId);
        }
      });
  }

  private loadWorkOrder(workOrderId: string): void {
    this.api.workOrder(workOrderId).subscribe({
      next: (order) => this.workOrder.set(order),
      error: (error: unknown) => this.error.set(describeError(error))
    });
  }

  private loadRun(runId: string): void {
    this.api.agentRun(runId).subscribe({
      next: (run) => this.run.set(run),
      error: () => this.run.set(null)
    });
  }

  private loadPassages(symptom: string): void {
    this.passageSubscription = this.api.search(symptom, 10).subscribe({
      next: (response) => {
        const map: Record<string, SearchResult> = {};
        for (const item of response.results) {
          map[item.chunkId] = item;
        }
        this.passages.set(map);
      },
      error: () => this.passages.set({})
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

  private payloadNumber(event: AgentEvent, key: string): number | null {
    const payload = event.payload;
    if (!payload || typeof payload !== 'object') {
      return null;
    }
    const record = payload as Record<string, unknown>;
    const lower = key.charAt(0).toLowerCase() + key.slice(1);
    const value = record[key] ?? record[lower];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
}
