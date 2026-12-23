import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { actorLabel, formatDateTime, formatRelative } from '../core/format';
import { Equipment, SafetyPrerequisite, WorkOrder } from '../core/models';
import { AuditTimelineComponent } from '../shared/audit-timeline.component';
import { StatusBadgeComponent } from '../shared/status-badge.component';

interface Step {
  label: string;
  state: 'done' | 'current' | 'pending' | 'skipped';
}

@Component({
  selector: 'app-work-order-detail-page',
  standalone: true,
  imports: [RouterLink, StatusBadgeComponent, AuditTimelineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-5">
      <div>
        <a routerLink="/work-orders" class="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-slate-300">
          <span aria-hidden="true">←</span> {{ auth.canDecideWorkOrders() ? 'Approvals' : 'Work orders' }}
        </a>

        @if (loading()) {
          <div class="mt-3 space-y-3">
            <div class="skeleton h-7 w-2/3"></div>
            <div class="skeleton h-3 w-1/3"></div>
          </div>
        } @else if (order()) {
          @if (order(); as wo) {
          <div class="mt-2 flex flex-wrap items-center gap-3">
            <h1 class="page-title">{{ wo.title }}</h1>
            <app-status-badge [status]="wo.status" />
          </div>
          <p class="mt-1 font-mono text-[11px] text-slate-500">
            Created {{ when(wo.createdAtUtc) }} · updated {{ relative(wo.updatedAtUtc) }}
          </p>

          <!-- State machine -->
          <div class="mt-4 flex flex-wrap items-center gap-1.5">
            @for (step of steps(); track step.label; let last = $last) {
              <span
                class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                [class]="
                  step.state === 'current'
                    ? 'border-amber-400/60 bg-amber-400/10 text-amber-200'
                    : step.state === 'done'
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300/80'
                      : step.state === 'skipped'
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                        : 'border-slate-800 bg-slate-900/40 text-slate-500'
                "
              >
                @if (step.state === 'done') {
                  <svg viewBox="0 0 20 20" fill="currentColor" class="h-3 w-3"><path d="M8.1 13.4 4.7 10l-1.1 1.1 4.5 4.5 9-9-1.1-1.1-7.9 7.9Z" /></svg>
                }
                {{ step.label }}
              </span>
              @if (!last) {
                <span class="text-slate-700">→</span>
              }
            }
          </div>
          }
        }
      </div>

      @if (banner()) {
        <div class="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {{ banner() }}
        </div>
      }

      @if (actionError()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ actionError() }}
        </div>
      }

      @if (loadError()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ loadError() }}
        </div>
      }

      @if (order(); as wo) {
        <div class="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
          <!-- Left -->
          <div class="space-y-5">
            <section class="panel panel-pad">
              <p class="eyebrow">Reported symptom</p>
              <p class="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed text-slate-300">{{ wo.symptom }}</p>
            </section>

            <section class="panel overflow-hidden">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
                <div class="flex items-center gap-2.5">
                  <p class="text-sm font-semibold text-slate-100">Safety steps</p>
                  <span
                    class="rounded-full border px-2 py-0.5 font-mono text-[11px]"
                    [class]="
                      mandatoryPending() === 0
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                    "
                  >
                    {{ completedCount() }}/{{ wo.safetyPrerequisites.length }} done
                  </span>
                </div>
                @if (mandatoryPending() > 0) {
                  <p class="text-[11px] text-amber-200/80">{{ mandatoryPending() }} mandatory still open</p>
                }
              </div>

              <ul class="divide-y divide-slate-800/70">
                @for (item of prerequisites(); track item.id) {
                  <li class="px-5 py-3.5">
                    <div class="flex items-start gap-3">
                      <span
                        class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                        [class]="
                          item.completedAtUtc
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-600 text-slate-600'
                        "
                      >
                        @if (item.completedAtUtc) {
                          <svg viewBox="0 0 20 20" fill="currentColor" class="h-3 w-3"><path d="M8.1 13.4 4.7 10l-1.1 1.1 4.5 4.5 9-9-1.1-1.1-7.9 7.9Z" /></svg>
                        } @else {
                          <span class="h-1.5 w-1.5 rounded-full bg-current"></span>
                        }
                      </span>

                      <div class="min-w-0 flex-1">
                        <p class="text-[13.5px] leading-snug" [class]="item.completedAtUtc ? 'text-slate-400' : 'text-slate-200'">
                          {{ item.description }}
                        </p>
                        <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500">
                          <span
                            class="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide"
                            [class]="item.isMandatory ? 'bg-rose-500/10 text-rose-300' : 'bg-slate-800 text-slate-400'"
                          >
                            {{ item.isMandatory ? 'mandatory' : 'optional' }}
                          </span>
                          @if (item.completedAtUtc) {
                            <span>completed by {{ actor(item.completedBy, item.completedByUsername) }} · {{ when(item.completedAtUtc) }}</span>
                          } @else {
                            <span>step {{ item.sortOrder + 1 }}</span>
                          }
                        </div>
                        @if (item.completionNote) {
                          <p class="mt-1.5 border-l-2 border-slate-700 pl-2.5 text-[12px] italic leading-relaxed text-slate-400">
                            {{ item.completionNote }}
                          </p>
                        }

                        @if (!item.completedAtUtc && canCompletePrerequisites()) {
                          <div class="mt-2 flex flex-wrap items-center gap-2">
                            <input
                              class="input h-8 flex-1 py-1 text-[12px]"
                              placeholder="Note (optional): who verified it, what was measured"
                              [value]="note(item.id)"
                              (input)="setNote(item.id, valueOf($event))"
                            />
                            <button type="button" class="btn-secondary h-8 py-1 text-[12px]" [disabled]="busy() !== null" (click)="complete(item)">
                              Mark complete
                            </button>
                          </div>
                        }
                      </div>
                    </div>
                  </li>
                } @empty {
                  <li class="px-5 py-4 text-[13px] text-slate-500">
                    No safety steps have been added. Add at least one before submitting.
                  </li>
                }
              </ul>

              @if (canEditPrerequisites()) {
                <form class="flex flex-wrap items-end gap-2 border-t border-slate-800/80 bg-slate-950/40 px-5 py-3" (submit)="addPrerequisite($event)">
                  <div class="min-w-[14rem] flex-1">
                    <label class="label" for="prereq">Add a safety step</label>
                    <input
                      id="prereq"
                      class="input h-9 py-1.5 text-[13px]"
                      placeholder="e.g. Apply LOTO-001 and verify zero energy"
                      [value]="newPrerequisite()"
                      (input)="newPrerequisite.set(valueOf($event))"
                    />
                  </div>
                  <label class="flex h-9 items-center gap-2 text-[12px] text-slate-400">
                    <input type="checkbox" [checked]="newPrerequisiteMandatory()" (change)="toggleMandatory($event)" class="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900" />
                    Mandatory
                  </label>
                  <button type="submit" class="btn-secondary h-9 py-1.5 text-[12px]" [disabled]="busy() !== null || newPrerequisite().trim().length === 0">
                    Add
                  </button>
                </form>
              }
            </section>

            <section class="panel panel-pad">
              <div class="flex items-center justify-between">
                <p class="eyebrow">Decision history</p>
                <span class="font-mono text-[11px] text-slate-500">{{ wo.approvalActions.length }} {{ wo.approvalActions.length === 1 ? 'entry' : 'entries' }}</span>
              </div>
              <div class="mt-4">
                <app-audit-timeline [actions]="wo.approvalActions" [currentUserId]="auth.userId()" />
              </div>
            </section>
          </div>

          <!-- Right -->
          <div class="space-y-4">
            <section class="panel panel-pad">
              <div class="flex items-center justify-between">
                <p class="eyebrow">Actions</p>
                <span class="rounded-full border border-slate-700/70 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                  {{ auth.role() }}
                </span>
              </div>

              @if (busy()) {
                <p class="mt-3 flex items-center gap-2 text-[12px] text-amber-200">
                  <span class="h-3 w-3 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-300"></span>
                  {{ busy() }}…
                </p>
              }

              @if (canReview()) {
                <div class="mt-3">
                  <label class="label" for="comment">Decision comment</label>
                  <textarea
                    id="comment"
                    rows="3"
                    class="input resize-y text-[13px] leading-relaxed"
                    placeholder="What you checked before deciding"
                    [value]="comment()"
                    (input)="comment.set(valueOf($event))"
                  ></textarea>
                </div>
              }

              <div class="mt-3 space-y-2">
                @if (canSubmit()) {
                  <button
                    type="button"
                    class="btn-primary w-full"
                    [disabled]="busy() !== null || mandatoryPending() > 0 || prerequisites().length === 0"
                    (click)="submitForApproval()"
                  >
                    Submit for approval
                  </button>
                  @if (prerequisites().length === 0) {
                    <p class="text-[11px] leading-relaxed text-amber-200/80">
                      Add at least one safety step before submitting this work order.
                    </p>
                  } @else if (mandatoryPending() > 0) {
                    <p class="text-[11px] leading-relaxed text-amber-200/80">
                      {{ mandatoryPending() }} required safety step{{ mandatoryPending() === 1 ? '' : 's' }} still
                      {{ mandatoryPending() === 1 ? 'needs' : 'need' }} to be completed.
                    </p>
                  }
                }

                @if (canReview()) {
                  <div class="grid grid-cols-2 gap-2">
                    <button type="button" class="btn-primary" [disabled]="busy() !== null" (click)="approve()">Approve</button>
                    <button type="button" class="btn-danger" [disabled]="busy() !== null" (click)="reject()">Reject</button>
                  </div>
                  <button type="button" class="btn-secondary w-full" [disabled]="busy() !== null" (click)="toggleEditForm()">
                    {{ showEditForm() ? 'Close the edit form' : 'Edit and approve' }}
                  </button>
                }

                @if (canDispatch()) {
                  <button type="button" class="btn-primary w-full" [disabled]="busy() !== null" (click)="dispatch()">
                    Dispatch to the floor
                  </button>
                  <p class="text-[11px] leading-relaxed text-slate-500">
                    The work order is sent to the floor, and its history records who sent it.
                  </p>
                }

                @if (hint(); as text) {
                  <p class="rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
                    {{ text }}
                  </p>
                }
              </div>

              @if (showEditForm() && canReview()) {
                <form class="mt-4 space-y-3 border-t border-slate-800/70 pt-4" (submit)="editAndApprove($event)">
                  <p class="text-[11px] uppercase tracking-wider text-slate-500">Edit before approving</p>
                  <div>
                    <label class="label" for="edit-title">Title</label>
                    <input id="edit-title" class="input h-9 py-1.5 text-[13px]" [value]="editTitle()" (input)="editTitle.set(valueOf($event))" />
                  </div>
                  <div>
                    <label class="label" for="edit-symptom">Symptom</label>
                    <textarea id="edit-symptom" rows="5" class="input min-h-[7rem] resize-y text-[13px] leading-relaxed" [value]="editSymptom()" (input)="editSymptom.set(valueOf($event))"></textarea>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="label" for="edit-equipment">Equipment</label>
                      <input id="edit-equipment" class="input h-9 py-1.5 font-mono text-[13px]" [value]="editEquipment()" (input)="editEquipment.set(valueOf($event))" />
                    </div>
                    <div>
                      <label class="label" for="edit-asset">Asset number</label>
                      <input id="edit-asset" class="input h-9 py-1.5 font-mono text-[13px]" [value]="editAsset()" (input)="editAsset.set(valueOf($event))" />
                    </div>
                    <div>
                      <label class="label" for="edit-revision">Manual revision</label>
                      <input id="edit-revision" class="input h-9 py-1.5 font-mono text-[13px]" [value]="editRevision()" (input)="editRevision.set(valueOf($event))" />
                    </div>
                    <div>
                      <label class="label" for="edit-location">Location</label>
                      <input id="edit-location" class="input h-9 py-1.5 text-[13px]" [value]="editLocation()" (input)="editLocation.set(valueOf($event))" />
                    </div>
                  </div>
                  <button type="submit" class="btn-primary w-full" [disabled]="busy() !== null">Save edits and approve</button>
                </form>
              }
            </section>

            <section class="panel panel-pad">
              <p class="eyebrow">Details</p>
              <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                <div class="kv">
                  <dt class="kv-key">Equipment</dt>
                  <dd class="kv-value font-mono">
                    @if (equipmentLink(); as machineId) {
                      <a
                        [routerLink]="['/machines', machineId]"
                        class="text-amber-300 underline decoration-amber-400/50 underline-offset-2 transition hover:text-amber-200 hover:decoration-amber-300"
                        >{{ wo.equipmentName }}</a
                      >
                    } @else {
                      {{ wo.equipmentName }}
                    }
                  </dd>
                </div>
                <div class="kv">
                  <dt class="kv-key">Asset number</dt>
                  <dd class="kv-value font-mono">{{ wo.equipmentAssetNumber || '—' }}</dd>
                </div>
                <div class="kv">
                  <dt class="kv-key">Manual revision</dt>
                  <dd class="kv-value font-mono">{{ wo.manualRevision || '—' }}</dd>
                </div>
                <div class="kv">
                  <dt class="kv-key">Location</dt>
                  <dd class="kv-value">{{ wo.location || '—' }}</dd>
                </div>
                <div class="kv">
                  <dt class="kv-key">Created by</dt>
                  <dd class="kv-value font-mono text-[12px]">{{ actor(wo.createdBy, wo.createdByUsername) }}</dd>
                </div>
                <div class="kv">
                  <dt class="kv-key">Created</dt>
                  <dd class="kv-value text-[12px]">{{ when(wo.createdAtUtc) }}</dd>
                </div>
              </dl>

              @if (wo.decisionBy) {
                <div class="mt-4 border-t border-slate-800/70 pt-3">
                  <p class="kv-key">Decision</p>
                  <p class="mt-1 text-[12.5px] text-slate-300">
                    {{ decisionLabel(wo) }} by <span class="font-mono">{{ actor(wo.decisionBy, decisionActorName(wo)) }}</span>
                    @if (wo.decisionAtUtc) {
                      <span class="text-slate-500"> · {{ when(wo.decisionAtUtc) }}</span>
                    }
                  </p>
                  @if (wo.decisionComment) {
                    <p class="mt-1.5 border-l-2 border-slate-700 pl-2.5 text-[12px] italic leading-relaxed text-slate-400">
                      {{ wo.decisionComment }}
                    </p>
                  }
                </div>
              }
            </section>
          </div>
        </div>
      }
    </div>
  `
})
export class WorkOrderDetailPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly order = signal<WorkOrder | null>(null);
  /** Machine name (lower-cased) to id, so the work order can link to its machine page. */
  readonly equipmentIds = signal<Record<string, string>>({});
  readonly equipmentLink = computed(() => {
    const name = this.order()?.equipmentName?.trim().toLowerCase();
    return name ? (this.equipmentIds()[name] ?? null) : null;
  });
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly banner = signal<string | null>(null);
  readonly busy = signal<string | null>(null);

  readonly comment = signal('');
  readonly showEditForm = signal(false);

  readonly newPrerequisite = signal('');
  readonly newPrerequisiteMandatory = signal(true);
  private readonly notes = signal<Record<string, string>>({});

  readonly editTitle = signal('');
  readonly editSymptom = signal('');
  readonly editEquipment = signal('');
  readonly editAsset = signal('');
  readonly editRevision = signal('');
  readonly editLocation = signal('');

  private workOrderId = '';

  readonly prerequisites = computed<SafetyPrerequisite[]>(() =>
    [...(this.order()?.safetyPrerequisites ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)
  );

  readonly completedCount = computed(() => this.prerequisites().filter((item) => !!item.completedAtUtc).length);

  readonly mandatoryPending = computed(
    () => this.prerequisites().filter((item) => item.isMandatory && !item.completedAtUtc).length
  );

  readonly canSubmit = computed(() => {
    const status = this.order()?.status;
    return this.auth.canUseAi() && (status === 'Draft' || status === 'Rejected');
  });

  readonly canReview = computed(
    () => this.order()?.status === 'PendingApproval' && this.auth.decidesWorkOrder(this.order())
  );

  readonly canDispatch = computed(() => this.auth.canRunCrew() && this.order()?.status === 'Approved');

  readonly canEditPrerequisites = computed(() => {
    const status = this.order()?.status;
    return !!status && (status === 'Draft' || status === 'Rejected');
  });

  readonly canCompletePrerequisites = computed(() => {
    const status = this.order()?.status;
    return !!status && status !== 'Dispatched' && status !== 'Cancelled';
  });

  readonly steps = computed<Step[]>(() => {
    const order = this.order();
    const sequence: Array<{ key: string; label: string }> = [
      { key: 'Draft', label: 'Draft' },
      { key: 'PendingApproval', label: 'Pending approval' },
      { key: 'Approved', label: 'Approved' },
      { key: 'Dispatched', label: 'Dispatched' }
    ];

    if (!order) {
      return sequence.map((step) => ({ label: step.label, state: 'pending' as const }));
    }

    if (order.status === 'Rejected' || order.status === 'Cancelled') {
      return sequence.map((step, index) => ({
        label: step.label,
        state: index === 0 ? 'done' : index === 1 ? 'skipped' : 'pending'
      }));
    }

    const currentIndex = sequence.findIndex((step) => step.key === order.status);
    return sequence.map((step, index) => ({
      label: step.label,
      state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'pending'
    }));
  });

  /** Explains what the signed-in role can do next, so nobody stares at a disabled button. */
  readonly hint = computed<string | null>(() => {
    const order = this.order();
    if (!order) {
      return null;
    }

    if (order.status === 'Dispatched') {
      return 'Dispatched. The history above shows the work order updates.';
    }

    if (order.status === 'Cancelled') {
      return 'Cancelled. Nothing further can be done with this work order.';
    }

    if (order.status === 'PendingApproval' && !this.auth.decidesWorkOrder(order)) {
      const me = this.auth.userId();
      const mine = !!me && !!order.createdBy && me.toLowerCase() === order.createdBy.toLowerCase();
      if (mine) {
        return 'Waiting on the other approving role: nobody approves their own work order.';
      }
      const role = this.auth.decidingRoleFor(order.createdByRole);
      return `Waiting on ${role === 'Supervisor' ? 'a supervisor' : 'an engineer'}.`;
    }

    if (order.status === 'Approved' && !this.auth.canRunCrew()) {
      return 'Approved. A supervisor dispatches it from this page.';
    }

    if (order.status === 'Draft' && this.auth.isSupervisor()) {
      return 'A technician or an engineer submits the draft. An engineer or a supervisor reviews it.';
    }

    if (order.status === 'Rejected') {
      return 'Rejected. Fix what the comment asks for, then submit it again from this page.';
    }

    return null;
  });

  ngOnInit(): void {
    // Arriving from the diagnose page means a draft was just created: say so, so it is clear the
    // draft exists and which record it opened.
    const arrivedFromDraft = (history.state as { justCreated?: boolean } | null)?.justCreated;
    if (arrivedFromDraft) {
      this.banner.set('Draft created. This is its record; it goes for approval before any work starts.');
    }

    this.workOrderId = this.route.snapshot.paramMap.get('id') ?? '';

    if (this.route.snapshot.queryParamMap.get('created') === '1') {
      this.banner.set('Draft created. Add its safety steps, then submit it for approval.');
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {},
        replaceUrl: true
      });
    }

    this.load();

    // The work order carries the machine name, not its id, so resolve the id for the machine link.
    this.api.equipment().subscribe({
      next: (items: Equipment[]) => {
        const byName: Record<string, string> = {};
        for (const item of items) {
          byName[item.name.trim().toLowerCase()] = item.id;
        }
        this.equipmentIds.set(byName);
      },
      error: () => this.equipmentIds.set({})
    });
  }

  load(): void {
    if (!this.workOrderId) {
      this.loading.set(false);
      this.loadError.set('We could not identify this work order. Return to Work orders and open it again.');
      return;
    }

    this.loading.set(true);
    this.api.workOrder(this.workOrderId).subscribe({
      next: (order) => {
        this.order.set(order);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.loadError.set(describeError(error));
      }
    });
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  note(prerequisiteId: string): string {
    return this.notes()[prerequisiteId] ?? '';
  }

  setNote(prerequisiteId: string, value: string): void {
    this.notes.set({ ...this.notes(), [prerequisiteId]: value });
  }

  toggleMandatory(event: Event): void {
    this.newPrerequisiteMandatory.set((event.target as HTMLInputElement).checked);
  }

  when(iso: string | null | undefined): string {
    return formatDateTime(iso);
  }

  relative(iso: string | null | undefined): string {
    return formatRelative(iso);
  }

  actor(userId: string | null | undefined, username?: string | null): string {
    return actorLabel(userId, this.auth.userId(), username);
  }

  /**
   * The name of whoever decided, taken from the decision entry itself.
   *
   * The order carries the decider as an id and no name; the entry that recorded the decision
   * carries both, so the screen reads the name from there rather than inventing one.
   */
  decisionActorName(order: WorkOrder): string | null {
    const entry = order.approvalActions.find(
      (action) => action.actorUserId?.toLowerCase() === order.decisionBy?.toLowerCase()
    );
    return entry?.actorUsername ?? null;
  }

  decisionLabel(order: WorkOrder): string {
    if (order.status === 'Rejected') return 'Rejected';
    return 'Approved';
  }

  toggleEditForm(): void {
    const order = this.order();
    if (!order) {
      return;
    }

    if (!this.showEditForm()) {
      this.editTitle.set(order.title);
      this.editSymptom.set(order.symptom);
      this.editEquipment.set(order.equipmentName);
      this.editAsset.set(order.equipmentAssetNumber ?? '');
      this.editRevision.set(order.manualRevision ?? '');
      this.editLocation.set(order.location ?? '');
    }

    this.showEditForm.set(!this.showEditForm());
  }

  addPrerequisite(event: Event): void {
    event.preventDefault();
    const description = this.newPrerequisite().trim();
    if (!description || this.busy()) {
      return;
    }

    this.run('Adding safety step', this.api.addSafetyPrerequisite(this.workOrderId, {
      description,
      isMandatory: this.newPrerequisiteMandatory(),
      sortOrder: this.prerequisites().length
    }), () => {
      this.newPrerequisite.set('');
      this.newPrerequisiteMandatory.set(true);
      return 'Safety step added.';
    });
  }

  complete(item: SafetyPrerequisite): void {
    if (this.busy()) {
      return;
    }

    const note = this.note(item.id).trim();
    this.run('Completing safety step', this.api.completeSafetyPrerequisite(this.workOrderId, item.id, note || null), () => {
      this.setNote(item.id, '');
      return 'Safety step marked complete.';
    });
  }

  submitForApproval(): void {
    if (this.busy()) {
      return;
    }

    // The sentence names the role the order is actually waiting on, which depends on who raised it.
    const waitsOn = this.auth.decidingRoleFor(this.auth.role()) === 'Supervisor' ? 'a supervisor' : 'an engineer';
    this.run(
      'Submitting for approval',
      this.api.submitWorkOrder(this.workOrderId),
      () => `Submitted. It is now waiting for ${waitsOn} decision.`
    );
  }

  approve(): void {
    if (this.busy()) {
      return;
    }

    const comment = this.comment().trim();
    this.run('Approving work order', this.api.approveWorkOrder(this.workOrderId, comment || null), () => {
      this.comment.set('');
      return 'Approved. Dispatch it when the crew is ready.';
    });
  }

  reject(): void {
    if (this.busy()) {
      return;
    }

    const comment = this.comment().trim();
    this.run('Returning work order', this.api.rejectWorkOrder(this.workOrderId, comment || null), () => {
      this.comment.set('');
      return 'Rejected. The author can edit and resubmit.';
    });
  }

  dispatch(): void {
    if (this.busy()) {
      return;
    }

    this.run('Sending to the floor', this.api.dispatchWorkOrder(this.workOrderId), () => 'Sent to the floor.');
  }

  editAndApprove(event: Event): void {
    event.preventDefault();
    if (this.busy()) {
      return;
    }

    const comment = this.comment().trim();
    this.run(
      'Saving changes and approving',
      this.api.editAndApproveWorkOrder(this.workOrderId, {
        comment: comment || null,
        title: this.editTitle().trim(),
        symptom: this.editSymptom().trim(),
        equipmentName: this.editEquipment().trim(),
        equipmentAssetNumber: this.optionalText(this.editAsset()),
        manualRevision: this.optionalText(this.editRevision()),
        location: this.optionalText(this.editLocation())
      }),
      () => {
        this.comment.set('');
        this.showEditForm.set(false);
        return 'Edits saved and the work order is approved.';
      }
    );
  }

  private optionalText(value: string): string | null {
    return value.trim() || null;
  }

  private run(label: string, request: Observable<void>, successMessage: () => string): void {
    this.busy.set(label);
    this.actionError.set(null);
    this.banner.set(null);

    request.subscribe({
      next: () => {
        this.busy.set(null);
        this.banner.set(successMessage());
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.actionError.set(describeError(error));
      }
    });
  }
}
