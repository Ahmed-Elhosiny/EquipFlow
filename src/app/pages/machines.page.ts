import { ChangeDetectionStrategy, Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Machine } from '../core/models';

/**
 * Every machine the plant knows about, and the form that adds one. The registry is what lets the
 * answer screen tell "we know this machine, its manual is not in yet" apart from "nobody here has
 * ever heard of that tag".
 */
@Component({
  selector: 'app-machines-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header>
        <p class="eyebrow">Machines</p>
        <h1 class="page-title mt-1">The plant's machines</h1>
        <p class="page-sub max-w-2xl">
          Every machine the plant knows about. A machine with no manual can be named in an answer, but there is nothing
          to quote for it yet.
        </p>
      </header>

      @if (error()) {
        <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12.5px] text-rose-200" role="alert">
          {{ error() }}
        </p>
      }

      <div class="grid items-start gap-5" [class.lg:grid-cols-[1.6fr_1fr]]="canRegister()">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">Machines</p>
              <p class="text-[11px] text-slate-500">Ordered by tag.</p>
            </div>
            <span class="font-mono text-[11px] text-slate-500">
              {{ machines().length }} {{ machines().length === 1 ? 'machine' : 'machines' }}
            </span>
          </div>

          @if (loading()) {
            <p class="px-5 py-8 text-[13px] text-slate-500">Loading the machines…</p>
          } @else if (machines().length === 0) {
            <p class="px-5 py-8 text-[13px] text-slate-500">No machines are registered yet.</p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (machine of machines(); track machine.tag) {
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
                  <p class="font-mono text-[13px] text-slate-100">{{ machine.tag }}</p>
                  @if (showName(machine)) {
                    <p class="text-[13px] text-slate-300">{{ machine.name }}</p>
                  }
                  @if (details(machine); as line) {
                    <p class="text-[11px] text-slate-500">{{ line }}</p>
                  }
                  <span class="ml-auto flex items-center gap-2">
                    @if (waitingForManual(machine)) {
                      <span class="text-[11px] text-amber-300/90">Waiting for its manual</span>
                      <a
                        class="btn-secondary h-7 px-2 py-0 text-[11px] text-amber-100"
                        [routerLink]="['/documents']"
                        [queryParams]="{ machine: machine.tag }"
                        >Add manual</a
                      >
                    } @else {
                      <span class="font-mono text-[11px] text-slate-500">
                        {{ machine.documentCount }} {{ machine.documentCount === 1 ? 'document' : 'documents' }}
                      </span>
                    }
                  </span>
                </li>
              }
            </ul>
          }
        </section>

        @if (canRegister()) {
          <section class="panel overflow-hidden">
            <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <p class="text-sm font-semibold text-slate-100">Add a machine</p>
              <p class="text-[11px] text-slate-500">
                Use the tag people say out loud, the one a question would name.
              </p>
            </div>

            <form class="panel-pad space-y-4" (submit)="register($event)">
              <div>
                <label class="label" for="machine-tag">Tag</label>
                <input
                  #tagInput
                  id="machine-tag"
                  class="input font-mono"
                  type="text"
                  placeholder="e.g. P-102"
                  spellcheck="false"
                  [value]="tag()"
                  (input)="tag.set(valueOf($event)); clearField('tag')"
                />
                @if (fieldErrors()['tag']) {
                  <p class="mt-1 text-[11px] text-rose-300" role="alert">{{ fieldErrors()['tag'] }}</p>
                } @else {
                  <p class="mt-1 text-[11px] text-slate-500">Letters, digits and dashes, as it appears on the machine.</p>
                }
              </div>

              <div>
                <label class="label" for="machine-name">Name</label>
                <input
                  id="machine-name"
                  class="input"
                  type="text"
                  placeholder="e.g. Centrifugal pump"
                  [value]="name()"
                  (input)="name.set(valueOf($event)); clearField('name')"
                />
              </div>

              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="label" for="machine-line">Line</label>
                  <input
                    id="machine-line"
                    class="input"
                    type="text"
                    placeholder="e.g. Line-2"
                    [value]="line()"
                    (input)="line.set(valueOf($event))"
                  />
                </div>
                <div>
                  <label class="label" for="machine-type">Type</label>
                  <input
                    id="machine-type"
                    class="input"
                    type="text"
                    placeholder="e.g. Pump"
                    [value]="type()"
                    (input)="type.set(valueOf($event))"
                  />
                </div>
              </div>

              @if (formError()) {
                <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12.5px] leading-relaxed text-rose-200" role="alert">
                  {{ formError() }}
                </p>
              }

              @if (added()) {
                <p class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-100" role="status">
                  {{ added() }}
                </p>
              }

              <button type="submit" class="btn-primary w-full" [disabled]="saving() || tag().trim().length === 0">
                @if (saving()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Adding
                } @else {
                  Add the machine
                }
              </button>
            </form>
          </section>
        }
      </div>
    </div>
  `
})
export class MachinesPage implements OnInit {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly machines = signal<Machine[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly tag = signal('');
  readonly name = signal('');
  readonly line = signal('');
  readonly type = signal('');
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly added = signal<string | null>(null);

  /** Where the cursor goes after a machine is added, so the next one starts at the tag. */
  private readonly tagInput = viewChild<ElementRef<HTMLInputElement>>('tagInput');

  /** Adding a machine is a manager or supervisor action; the API enforces it too. */
  readonly canRegister = computed(() => this.auth.role() === 'Manager' || this.auth.isSupervisor());

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.machines().subscribe({
      next: (machines) => {
        this.loading.set(false);
        this.machines.set(machines ?? []);
      },
      error: (failure: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(failure));
      }
    });
  }

  /** The tag identifies the machine; the name appears only when it says something the tag does not. */
  showName(machine: Machine): boolean {
    return machine.name.trim() !== machine.tag.trim();
  }

  /** Line and type, when they are known, on the same line as the tag. */
  details(machine: Machine): string {
    return [machine.line, machine.type]
      .map((part) => (part ?? '').trim())
      .filter((part) => part.length > 0)
      .join(' · ');
  }

  /** A registered machine with no documents is waiting for its manual, not missing. */
  waitingForManual(machine: Machine): boolean {
    return machine.source === 'registered' && machine.documentCount === 0;
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  clearField(field: string): void {
    const current = this.fieldErrors();
    if (current[field]) {
      const next = { ...current };
      delete next[field];
      this.fieldErrors.set(next);
    }
    this.formError.set(null);
    this.added.set(null);
  }

  register(event: Event): void {
    event.preventDefault();
    if (this.saving() || this.tag().trim().length === 0) {
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.fieldErrors.set({});
    this.added.set(null);

    const body = {
      tag: this.tag().trim(),
      name: this.name().trim() || null,
      line: this.line().trim() || null,
      type: this.type().trim() || null
    };

    this.api.registerMachine(body).subscribe({
      next: (machine) => {
        this.saving.set(false);
        this.added.set(`${machine.tag} added. Add its manual so questions about it can be answered.`);
        this.tag.set('');
        this.name.set('');
        this.line.set('');
        this.type.set('');
        this.tagInput()?.nativeElement.focus();
        this.load();
      },
      error: (failure: unknown) => {
        this.saving.set(false);
        const problem = readProblem(failure);
        if (Object.keys(problem.fieldErrors).length > 0) {
          this.fieldErrors.set(problem.fieldErrors);
          return;
        }
        this.formError.set(problem.detail ?? describeError(failure));
      }
    });
  }
}

interface ProblemDetail {
  detail: string | null;
  fieldErrors: Record<string, string>;
}

/** Reads the API's problem document: a 400 carries field errors, 403 and 409 carry a sentence. */
function readProblem(error: unknown): ProblemDetail {
  if (!(error instanceof HttpErrorResponse)) {
    return { detail: null, fieldErrors: {} };
  }

  const body = error.error as Record<string, unknown> | null;
  const detail = body && typeof body === 'object' && typeof body['detail'] === 'string' ? (body['detail'] as string) : null;
  const title = body && typeof body === 'object' && typeof body['title'] === 'string' ? (body['title'] as string) : null;

  const fieldErrors: Record<string, string> = {};
  const errors = body && typeof body === 'object' ? body['errors'] : null;
  if (errors && typeof errors === 'object') {
    for (const [key, value] of Object.entries(errors as Record<string, unknown>)) {
      const message = Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
      if (message) {
        fieldErrors[key.toLowerCase()] = message;
      }
    }
  }

  return { detail: detail ?? title, fieldErrors };
}
