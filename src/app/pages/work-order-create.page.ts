import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { Equipment } from '../core/models';

@Component({
  selector: 'app-work-order-create-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div>
        <a routerLink="/work-orders" class="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-slate-300">
          <span aria-hidden="true">←</span> Work orders
        </a>
        <h1 class="page-title mt-2">New work order</h1>
        <p class="page-sub max-w-2xl">
          A new work order is a draft. Add its safety steps and complete the required ones before it can be
          submitted for approval.
        </p>
      </div>

      <div class="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <form class="panel panel-pad space-y-4" (submit)="submit($event)">
          <div>
            <label class="label" for="title">Title <span class="text-rose-300">*</span></label>
            <input
              id="title"
              class="input"
              placeholder="e.g. P-101 bearing housing overheating"
              [value]="title()"
              (input)="title.set(valueOf($event))"
            />
          </div>

          <div>
            <label class="label" for="symptom">Reported symptom <span class="text-rose-300">*</span></label>
            <textarea
              id="symptom"
              rows="4"
              class="input resize-y leading-relaxed"
              placeholder="What was observed, when, and under what conditions. Include readings."
              [value]="symptom()"
              (input)="symptom.set(valueOf($event))"
            ></textarea>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label" for="equipment">Equipment <span class="text-rose-300">*</span></label>
              <input
                id="equipment"
                class="input font-mono"
                list="equipment-options"
                placeholder="P-101"
                [value]="equipmentName()"
                (input)="equipmentName.set(valueOf($event))"
              />
              <datalist id="equipment-options">
                @for (item of equipment(); track item.id) {
                  <option [value]="item.name">{{ item.line ?? '' }}</option>
                }
              </datalist>
            </div>
            <div>
              <label class="label" for="asset">Asset number</label>
              <input
                id="asset"
                class="input font-mono"
                placeholder="SN-P-101-001"
                [value]="assetNumber()"
                (input)="assetNumber.set(valueOf($event))"
              />
            </div>
            <div>
              <label class="label" for="revision">Manual revision</label>
              <input
                id="revision"
                class="input font-mono"
                placeholder="2.0"
                [value]="manualRevision()"
                (input)="manualRevision.set(valueOf($event))"
              />
            </div>
            <div>
              <label class="label" for="location">Location</label>
              <input
                id="location"
                class="input"
                placeholder="Line-1, pump house"
                [value]="location()"
                (input)="location.set(valueOf($event))"
              />
            </div>
          </div>

          @if (error()) {
            <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[13px] leading-relaxed text-rose-200">
              {{ error() }}
            </p>
          }

          <div class="flex items-center gap-2 border-t border-slate-800/70 pt-4">
            <button type="submit" class="btn-primary" [disabled]="saving() || !valid()">
              @if (saving()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Creating…
              } @else {
                Create draft
              }
            </button>
            <a routerLink="/work-orders" class="btn-ghost">Cancel</a>
          </div>
        </form>

        <aside class="space-y-4">
          <section class="panel panel-pad">
            <p class="eyebrow">What happens next</p>
            <ol class="mt-3 space-y-3 text-[13px] leading-relaxed text-slate-400">
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">1</span>
                <span>The draft is created. Add the safety steps required by the procedure.</span>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">2</span>
                <span>Complete every required safety step before submitting the work order.</span>
              </li>
              <li class="flex gap-2.5">
                <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[10px] text-amber-200">3</span>
                <span>Submit for approval. An engineer or a supervisor approves or rejects it, then it is dispatched.</span>
              </li>
            </ol>
          </section>

          <section class="panel panel-pad">
            <p class="eyebrow">Shortcut</p>
            <p class="mt-2 text-[13px] leading-relaxed text-slate-400">
              Start a diagnosis to identify likely causes, plan the checks and draft a work order with safety steps.
            </p>
            <a routerLink="/diagnose" class="btn-secondary mt-3 w-full">Start diagnosis</a>
          </section>
        </aside>
      </div>
    </div>
  `
})
export class WorkOrderCreatePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly title = signal('');
  readonly symptom = signal('');
  readonly equipmentName = signal('');
  readonly assetNumber = signal('');
  readonly manualRevision = signal('');
  readonly location = signal('');

  readonly equipment = signal<Equipment[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.equipmentName.set(this.route.snapshot.queryParamMap.get('equipment') ?? '');
    this.assetNumber.set(this.route.snapshot.queryParamMap.get('assetNumber') ?? '');
    this.api.equipment().subscribe({
      next: (items) => this.equipment.set(items),
      error: () => this.equipment.set([])
    });
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  valid(): boolean {
    return this.title().trim().length > 0 && this.symptom().trim().length > 0 && this.equipmentName().trim().length > 0;
  }

  submit(event: Event): void {
    event.preventDefault();
    if (!this.valid() || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);

    this.api
      .createWorkOrder({
        title: this.title().trim(),
        symptom: this.symptom().trim(),
        equipmentName: this.equipmentName().trim(),
        equipmentAssetNumber: blankToNull(this.assetNumber()),
        manualRevision: blankToNull(this.manualRevision()),
        location: blankToNull(this.location())
      })
      .subscribe({
        next: (body) => {
          this.saving.set(false);
          const id = parseGuidBody(body);
          if (!id) {
            this.error.set('Work order created, but its details could not be opened. Find it in Work orders.');
            return;
          }
          void this.router.navigate(['/work-orders', id], { queryParams: { created: '1' } });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(describeError(error));
        }
      });
  }
}

function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** The endpoint returns the new id as a bare JSON string. */
function parseGuidBody(body: string): string | null {
  const trimmed = (body ?? '').trim().replace(/^"|"$/g, '');
  return trimmed.length > 0 ? trimmed : null;
}
