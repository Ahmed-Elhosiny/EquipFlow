import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { AccountRole, CreatedUser, CrewMember, Role } from '../core/models';

interface CreatedRow extends CreatedUser {
  createdBy: string;
  createdAt: string;
}

interface ProblemDetail {
  detail: string | null;
  fieldErrors: Record<string, string>;
  status: number;
}

/**
 * Logins: creating one, taking it out of service and putting it back, and deleting one that has
 * no history behind it. The manager alone: the API refuses everyone else, and the route guard
 * keeps the screen out of their way. Setting allowances is not here; that belongs on the page
 * that shows what everyone has.
 */
@Component({
  selector: 'app-accounts-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header>
        <p class="eyebrow">Accounts</p>
        <h1 class="page-title mt-1">Create a login</h1>
        <p class="page-sub max-w-2xl">
          A new account gets the role you give it, a supervisor included. Accounts belong to the manager.
        </p>
      </header>

      <div class="grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
        <section class="panel overflow-hidden">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <p class="text-sm font-semibold text-slate-100">New account</p>
            <p class="text-[11px] text-slate-500">The password is set here and never shown again.</p>
          </div>

          <form class="panel-pad space-y-4" (submit)="create($event)">
            <div>
              <label class="label" for="new-username">Username</label>
              <input
                id="new-username"
                class="input font-mono"
                type="text"
                autocomplete="off"
                spellcheck="false"
                [value]="username()"
                (input)="username.set(valueOf($event)); clearField('username')"
              />
              @if (fieldErrors()['username']) {
                <p class="mt-1 text-[11px] text-rose-300" role="alert">{{ fieldErrors()['username'] }}</p>
              }
            </div>

            <div>
              <label class="label" for="new-password">Password</label>
              <input
                id="new-password"
                class="input font-mono"
                type="password"
                autocomplete="new-password"
                [value]="password()"
                (input)="password.set(valueOf($event)); clearField('password')"
              />
              @if (fieldErrors()['password']) {
                <p class="mt-1 text-[11px] text-rose-300" role="alert">{{ fieldErrors()['password'] }}</p>
              } @else {
                <p class="mt-1 text-[11px] text-slate-500">
                  At least 8 characters, at most 128, and not the same as the username.
                </p>
              }
            </div>

            <div>
              <label class="label" for="new-role">Role</label>
              <select id="new-role" class="input" [value]="role()" (change)="setRole(valueOf($event))">
                @for (option of roleOptions(); track option) {
                  <option [value]="option">{{ option }}</option>
                }
              </select>
              @if (fieldErrors()['role']) {
                <p class="mt-1 text-[11px] text-rose-300" role="alert">{{ fieldErrors()['role'] }}</p>
              } @else {
                <p class="mt-1 text-[11px] text-slate-500">Accounts belong to the manager.</p>
              }
            </div>

            @if (formError()) {
              <p class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[12.5px] leading-relaxed text-rose-200" role="alert">
                {{ formError() }}
              </p>
            }

            @if (created()) {
              <p class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12.5px] text-emerald-100" role="status">
                {{ created() }}
              </p>
            }

            <div class="flex flex-wrap items-center gap-3">
              <button type="submit" class="btn-primary" [disabled]="saving() || !canSubmit()">
                @if (saving()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Creating
                } @else {
                  Create the account
                }
              </button>
              <p class="text-[11px] text-slate-500">Signed in as {{ auth.username() }} · {{ auth.role() }}</p>
            </div>
          </form>
        </section>

        <section class="panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">{{ crewAvailable() ? 'The crew' : 'Created in this session' }}</p>
              <p class="text-[11px] text-slate-500">
                @if (crewAvailable()) {
                  Everyone with a login, ordered by username. The manager can deactivate or delete any login
                  but their own.
                } @else {
                  The API has no list endpoint yet, so this is what this browser created.
                }
              </p>
            </div>
            <span class="font-mono text-[11px] text-slate-500">
              @if (crewAvailable()) {
                {{ crew().length }} {{ crew().length === 1 ? 'account' : 'accounts' }}
              } @else {
                {{ rows().length }} {{ rows().length === 1 ? 'account' : 'accounts' }}
              }
            </span>
          </div>

          @if (crewAvailable()) {
            @if (crew().length === 0) {
              <p class="px-5 py-8 text-[13px] text-slate-500">No accounts exist yet.</p>
            } @else {
              @if (removed(); as done) {
                <p
                  class="border-b border-slate-800/70 bg-emerald-500/10 px-5 py-2 text-[12px] text-emerald-100"
                  role="status"
                >
                  {{ done }}
                </p>
              }
              <ul class="divide-y divide-slate-800/70">
                @for (member of crew(); track member.id) {
                  <li class="px-5 py-3">
                    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p class="font-mono text-[13px] text-slate-100">{{ member.username }}</p>
                      <span
                        class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2 py-0.5 text-[10px] font-medium text-slate-300"
                        >{{ member.role }}</span
                      >
                      @if (member.username === auth.username()) {
                        <span class="text-[11px] text-slate-500">you</span>
                      }
                      <div class="ml-auto flex items-center gap-2">
                        <span
                          class="text-[11px]"
                          [class]="member.isActive ? 'text-emerald-300/80' : 'text-slate-500'"
                          >{{ member.isActive ? 'Active' : 'Inactive' }}</span
                        >
                        @if (canRemove(member)) {
                          @if (member.isActive) {
                            <button
                              type="button"
                              class="btn-secondary h-7 px-2 py-0 text-[11px]"
                              [attr.aria-label]="'Take ' + member.username + ' out of service'"
                              [disabled]="busyId() === member.id"
                              (click)="deactivate(member)"
                            >
                              Deactivate
                            </button>
                          } @else {
                            <button
                              type="button"
                              class="btn-secondary h-7 px-2 py-0 text-[11px]"
                              [attr.aria-label]="'Put ' + member.username + ' back into service'"
                              [disabled]="busyId() === member.id"
                              (click)="reactivate(member)"
                            >
                              Reactivate
                            </button>
                          }
                          <button
                            type="button"
                            class="btn-secondary h-7 px-2 py-0 text-[11px] text-rose-200"
                            [attr.aria-label]="'Delete the login for ' + member.username"
                            [disabled]="removingId() === member.id || !member.canBeDeleted"
                            [attr.title]="member.canBeDeleted ? null : whyNotDeletable(member)"
                            (click)="armRemove(member)"
                          >
                            Delete
                          </button>
                        }
                      </div>
                    </div>

                    @if (!member.canBeDeleted) {
                      <p class="mt-1 text-[11px] text-slate-500">
                        {{ whyNotDeletable(member) }}
                      </p>
                    }

                    @if (armedId() === member.id) {
                      <div class="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2.5">
                        <p class="text-[12.5px] leading-relaxed text-rose-100">
                          Delete the login for <span class="font-mono">{{ member.username }}</span>? This only
                          works when nothing is attached to the account. If they have raised or decided work
                          orders, acted on an approval, run the AI, spent anything or created other logins, the
                          API refuses and tells you the count; deactivate them instead, which is reversible.
                        </p>
                        @if (removeError(); as failure) {
                          @if (failure.id === member.id) {
                            <p class="mt-1.5 text-[11.5px] text-rose-200" role="alert">{{ failure.message }}</p>
                          }
                        }
                        <div class="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            class="btn-secondary h-8 py-1 text-xs text-rose-100"
                            [disabled]="removingId() === member.id"
                            (click)="removeMember(member)"
                          >
                            @if (removingId() === member.id) {
                              Deleting
                            } @else {
                              Delete the login
                            }
                          </button>
                          <button
                            type="button"
                            class="btn-secondary h-8 py-1 text-xs"
                            [disabled]="removingId() === member.id"
                            (click)="cancelRemove()"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    }
                  </li>
                }
              </ul>
            }
          } @else if (rows().length === 0) {
            <p class="px-5 py-8 text-[13px] leading-relaxed text-slate-500">
              No accounts created yet. Each one appears here with the account that created it.
            </p>
          } @else {
            <ul class="divide-y divide-slate-800/70">
              @for (row of rows(); track row.id) {
                <li class="px-5 py-3">
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p class="font-mono text-[13px] text-slate-100">{{ row.username }}</p>
                    <span class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                      {{ row.role }}
                    </span>
                    <span class="ml-auto text-[11px] text-slate-500">{{ row.createdAt }}</span>
                  </div>
                  <p class="mt-1 text-[11px] text-slate-500">Created by {{ row.createdBy }}</p>
                </li>
              }
            </ul>
          }
        </section>
      </div>


    </div>
  `
})
export class AccountsPage {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly username = signal('');
  readonly password = signal('');
  readonly role = signal<AccountRole>('Technician');
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly created = signal<string | null>(null);
  readonly rows = signal<CreatedRow[]>([]);
  readonly crew = signal<CrewMember[]>([]);
  readonly crewAvailable = signal(false);
  readonly armedId = signal<string | null>(null);
  readonly removingId = signal<string | null>(null);
  /** The account a deactivate or reactivate is in flight for. */
  readonly busyId = signal<string | null>(null);
  readonly removeError = signal<{ id: string; message: string } | null>(null);
  readonly removed = signal<string | null>(null);

  readonly isManager = computed(() => this.auth.role() === 'Manager');

  constructor() {
    this.loadCrew();
  }

  /** The crew list is a newer endpoint; until it is deployed this falls back to the session list. */
  loadCrew(): void {
    this.api.users().subscribe({
      next: (members) => {
        this.crew.set(members);
        this.crewAvailable.set(true);
      },
      error: () => {
        this.crew.set([]);
        this.crewAvailable.set(false);
      }
    });
  }

  /**
   * Who may delete a login: the manager anyone but themselves, and nobody their own row. Accounts
   * belong to the manager now, so no other role reaches this page. The API enforces the same rule.
   */
  canRemove(member: CrewMember): boolean {
    if (member.username === this.auth.username()) {
      return false;
    }
    return this.isManager();
  }

  /**
   * Why the delete button is closed for this account. The count comes from the crew list itself,
   * so it is known before the click; the 409 the API would answer stays as the fallback.
   */
  whyNotDeletable(member: CrewMember): string {
    const count = member.attachedCount;
    const things = count === 1 ? '1 thing is' : `${count} things are`;
    return `${things} attached to this login, so it cannot be deleted. Deactivate instead.`;
  }

  armRemove(member: CrewMember): void {
    this.removeError.set(null);
    this.removed.set(null);
    this.armedId.set(member.id);
  }

  cancelRemove(): void {
    this.armedId.set(null);
  }

  removeMember(member: CrewMember): void {
    if (this.removingId()) {
      return;
    }
    this.removingId.set(member.id);
    this.removeError.set(null);
    this.api.removeUser(member.id).subscribe({
      next: () => {
        this.removingId.set(null);
        this.armedId.set(null);
        this.removed.set(`${member.username}'s login deleted.`);
        // Ask the API for the list again rather than guessing what the row became.
        this.loadCrew();
      },
      error: (error: unknown) => {
        this.removingId.set(null);
        const problem = readProblem(error);
        this.removeError.set({ id: member.id, message: problem.detail ?? describeError(error) });
      }
    });
  }

  /** Taking a login out of service. Always available, and reversible. */
  deactivate(member: CrewMember): void {
    if (this.busyId()) {
      return;
    }
    this.busyId.set(member.id);
    this.removeError.set(null);
    this.removed.set(null);
    this.api.deactivateUser(member.id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.removed.set(`${member.username} is out of service. Their history is untouched.`);
        this.loadCrew();
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        const problem = readProblem(error);
        this.removeError.set({ id: member.id, message: problem.detail ?? describeError(error) });
      }
    });
  }

  /** Putting them back. The same call the other way round. */
  reactivate(member: CrewMember): void {
    if (this.busyId()) {
      return;
    }
    this.busyId.set(member.id);
    this.removeError.set(null);
    this.removed.set(null);
    this.api.reactivateUser(member.id).subscribe({
      next: () => {
        this.busyId.set(null);
        this.removed.set(`${member.username} is back in service.`);
        this.loadCrew();
      },
      error: (error: unknown) => {
        this.busyId.set(null);
        const problem = readProblem(error);
        this.removeError.set({ id: member.id, message: problem.detail ?? describeError(error) });
      }
    });
  }

  /** The manager hands out every role, a supervisor account included; the API agrees. */
  readonly roleOptions = computed<AccountRole[]>(() => [
    'Technician',
    'Engineer',
    'Manager',
    'Supervisor'
  ]);

  /** Same rule the API enforces: 8 to 128 characters, and not the username. */
  readonly canSubmit = computed(() => {
    const username = this.username().trim();
    const password = this.password();
    return (
      username.length > 0 &&
      password.length >= 8 &&
      password.length <= 128 &&
      password !== username
    );
  });

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setRole(value: string): void {
    this.role.set(value as AccountRole);
    this.clearField('role');
  }

  clearField(field: string): void {
    const current = this.fieldErrors();
    if (current[field]) {
      const next = { ...current };
      delete next[field];
      this.fieldErrors.set(next);
    }
    this.formError.set(null);
    this.created.set(null);
  }

  create(event: Event): void {
    event.preventDefault();
    if (this.saving()) {
      return;
    }

    const username = this.username().trim();
    const password = this.password();
    this.formError.set(null);
    this.fieldErrors.set({});
    this.created.set(null);

    const local = this.localErrors(username, password);
    if (Object.keys(local).length > 0) {
      this.fieldErrors.set(local);
      return;
    }

    this.saving.set(true);
    this.api.createUser({ username, password, role: this.role() }).subscribe({
      next: (user) => {
        this.saving.set(false);
        this.created.set(`${user.username} created as ${user.role}.`);
        this.rows.update((rows) => [
          {
            ...user,
            createdBy: this.auth.username() || 'you',
            createdAt: new Date().toLocaleTimeString()
          },
          ...rows
        ]);
        this.username.set('');
        this.password.set('');
        // The crew list is the thing the manager checks next, so it must already have the row.
        this.loadCrew();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const problem = readProblem(error);
        if (problem.fieldErrors && Object.keys(problem.fieldErrors).length > 0) {
          this.fieldErrors.set(problem.fieldErrors);
          return;
        }
        if (problem.detail) {
          this.formError.set(problem.detail);
          return;
        }
        this.formError.set(describeError(error));
      }
    });
  }

  private localErrors(username: string, password: string): Record<string, string> {
    const errors: Record<string, string> = {};
    if (username.length === 0) {
      errors['username'] = 'Enter a username.';
    }
    if (password.length < 8 || password.length > 128) {
      errors['password'] = 'Use between 8 and 128 characters.';
    } else if (password === username) {
      errors['password'] = 'The password cannot be the username.';
    }
    return errors;
  }
}

/**
 * Reads the API's problem document: 403 and 409 carry a sentence in `detail`,
 * 400 carries field-level errors keyed by field name.
 */
function readProblem(error: unknown): ProblemDetail {
  if (!(error instanceof HttpErrorResponse)) {
    return { detail: null, fieldErrors: {}, status: 0 };
  }

  const body = error.error as Record<string, unknown> | null;
  const detail = body && typeof body === 'object' && typeof body['detail'] === 'string' ? (body['detail'] as string) : null;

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

  return { detail, fieldErrors, status: error.status };
}
