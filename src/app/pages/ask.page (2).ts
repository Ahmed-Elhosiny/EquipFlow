import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService, describeError, readBudgetRefusal } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { PageState } from '../core/page-state';
import { DEMO_QUESTIONS } from '../core/config';
import { BudgetRefusal, DocumentSummary, DocumentType, Equipment, SearchResponse, SearchResult } from '../core/models';
import { BudgetRefusalCardComponent } from '../shared/budget-refusal-card.component';
import { CitationPanelComponent } from '../shared/citation-panel.component';
import { ConversationsComponent } from '../shared/conversations.component';
import {
  NOT_VERBATIM_LABEL,
  QUOTED_LABEL,
  isVerbatimQuote,
  quoteBadgeClass
} from '../shared/quote-provenance';
import { RichTextComponent } from '../shared/rich-text.component';
import { RunDrawerComponent, SearchTrace } from '../shared/run-drawer.component';

/** What the answer page keeps between visits: the question, the answer and how it was produced. */
interface SavedAnswer {
  question: string;
  response: SearchResponse | null;
  trace: SearchTrace | null;
  cost: number | null;
  refusal: BudgetRefusal | null;
}

const SAVED_ANSWER = 'ask.answer';

@Component({
  selector: 'app-ask-page',
  standalone: true,
  imports: [RichTextComponent, CitationPanelComponent, BudgetRefusalCardComponent, RunDrawerComponent, ConversationsComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Ask the manuals</p>
          <h1 class="page-title mt-1">Ask the plant documentation</h1>
          <p class="page-sub max-w-2xl">
            The answer is quoted word for word from the plant documentation, with the page it came from, so it can be
            checked against the manual. When the manuals do not cover the question, it says so instead of guessing.
          </p>
        </div>
        <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
          <span class="text-[11px] text-slate-400">
            @if (documents().length > 0) {
              {{ documents().length }} documents available
            } @else {
              Plant documentation
            }
          </span>
        </div>
      </header>

      <!-- Composer -->
      <section class="panel panel-pad">
        <form (submit)="ask($event)">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div class="relative flex-1">
              <textarea
                rows="2"
                class="input resize-none pr-10 text-[15px] leading-relaxed"
                placeholder="Ask about a symptom, a procedure, a torque value, a safety step…"
                [value]="query()"
                (input)="query.set(valueOf($event))"
                (keydown.enter)="onEnter($event)"
                spellcheck="false"
              ></textarea>
              <span class="pointer-events-none absolute bottom-2.5 right-3 font-mono text-[10px] text-slate-600">⏎</span>
            </div>
            <button type="submit" class="btn-primary h-[42px] px-5 sm:min-w-[7.5rem]" [disabled]="loading() || query().trim().length === 0">
              @if (loading()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Searching
              } @else {
                Search
              }
            </button>
          </div>
        </form>

        <div class="mt-4 flex flex-wrap items-center gap-2">
          <span class="text-[11px] uppercase tracking-wider text-slate-600">Try</span>
          @for (question of questions; track question) {
            <button type="button" class="chip" (click)="askChip(question)">{{ question }}</button>
          }
        </div>
        <!-- <p class="mt-2 text-[11px] leading-relaxed text-slate-600">
          The last question is deliberately outside the corpus: no K-501 exists in this plant, so the answer should be a
          refusal.
        </p> -->
      </section>

      <!-- Add a manual -->
      @if (canAddManuals()) {
        <details class="panel overflow-hidden">
          <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-3 transition hover:bg-slate-900/60">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-amber-200">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5">
                <path d="M12 5v14M5 12h14" stroke-linecap="round" />
              </svg>
            </span>
            <span class="min-w-0">
              <span class="block text-[13px] font-medium text-slate-200">Add a manual</span>
              <span class="block text-[11px] text-slate-500">A PDF or DOCX is chunked and embedded, then it can be cited</span>
            </span>
            <span class="ml-auto shrink-0 text-slate-600">▾</span>
          </summary>

          <form class="border-t border-slate-800/80 px-5 py-4" (submit)="upload($event)">
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="label" for="manual-file">File</label>
                <input
                  id="manual-file"
                  type="file"
                  accept=".pdf,.docx"
                  class="input file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-[12px] file:text-slate-200"
                  (change)="pickFile($event)"
                />
              </div>
              <div>
                <label class="label" for="manual-type">Document type</label>
                <select id="manual-type" class="input" [value]="uploadType()" (change)="setType(valueOf($event))">
                  @for (type of documentTypes; track type) {
                    <option [value]="type">{{ typeLabel(type) }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="manual-source">Source library</label>
                <input id="manual-source" class="input" type="text" placeholder="Plant documentation library"
                  [value]="uploadSource()" (input)="uploadSource.set(valueOf($event))" />
              </div>
              <div>
                <label class="label" for="manual-version">Revision</label>
                <input id="manual-version" class="input" type="text" placeholder="3.2"
                  [value]="uploadVersion()" (input)="uploadVersion.set(valueOf($event))" />
              </div>
              <div>
                <label class="label" for="manual-section">Section</label>
                <input id="manual-section" class="input" type="text" placeholder="Maintenance"
                  [value]="uploadSection()" (input)="uploadSection.set(valueOf($event))" />
              </div>
              <div>
                <label class="label" for="manual-equipment">Machine</label>
                <select
                  id="manual-equipment"
                  class="input"
                  [value]="uploadEquipmentId()"
                  (change)="setUploadEquipment(valueOf($event))"
                >
                  <option value="">Not about one machine</option>
                  @for (item of equipment(); track item.id) {
                    <option [value]="item.id">{{ item.name }}{{ item.line ? ' · ' + item.line : '' }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="manual-line">Production line</label>
                <input id="manual-line" class="input" type="text" placeholder="Line-1"
                  [value]="uploadProductionLine()" (input)="uploadProductionLine.set(valueOf($event))" />
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" class="btn-primary" [disabled]="uploading() || !file()">
                @if (uploading()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Uploading and indexing
                } @else {
                  Upload and index
                }
              </button>
              <p class="text-[11px] leading-relaxed text-slate-500">Manager only. PDF and DOCX, text-based files.</p>
            </div>

            @if (uploadError()) {
              <p class="mt-3 text-[12px] text-rose-300" role="alert">{{ uploadError() }}</p>
            }
            @if (uploaded()) {
              <p class="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200" role="status">
                {{ uploaded() }}
              </p>
            }
          </form>
        </details>
      }

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      }

      @if (refusal(); as blocked) {
        <app-budget-refusal-card [refusal]="blocked" />
      }

      @if (loading()) {
        <section class="panel panel-pad space-y-4">
          <div class="flex items-center gap-2 text-xs text-slate-500">
            <span class="h-2 w-2 animate-pulseSoft rounded-full bg-amber-400"></span>
            Searching the manuals…
          </div>
          <div class="skeleton h-4 w-2/3"></div>
          <div class="skeleton h-4 w-full"></div>
          <div class="skeleton h-4 w-5/6"></div>
          <div class="skeleton h-4 w-1/2"></div>
        </section>
      }

      @if (!loading() && response(); as result) {
        @if (result.isRefusal) {
          <!-- A refusal is a result, not an error -->
          <section class="panel overflow-hidden">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <div class="flex items-center gap-2.5">
                <span class="flex h-6 w-6 items-center justify-center rounded-md bg-amber-400/15 text-amber-300">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5">
                    <path d="M12 8v5M12 16.5v.5" stroke-linecap="round" />
                    <circle cx="12" cy="12" r="9" />
                  </svg>
                </span>
                <div>
                  <p class="text-sm font-semibold text-slate-100">The manuals do not cover that</p>
                  <p class="text-[11px] text-slate-500">No answer was written</p>
                </div>
              </div>
              <span class="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[10px] font-medium text-amber-200">
                Refused, not guessed
              </span>
            </div>

            <div class="panel-pad space-y-3">
              <p class="border-l-2 border-slate-700 pl-3 text-[13px] italic text-slate-500">"{{ askedQuestion() }}"</p>
              <p class="text-[13px] leading-relaxed text-slate-300">
                Searched {{ documents().length || 'the' }} plant documents and found no passage that answers this.
              </p>
              @if (result.refusalReason) {
                <p class="text-[12px] leading-relaxed text-slate-500">{{ result.refusalReason }}</p>
              }
              <div class="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2.5">
                <p class="text-[11px] uppercase tracking-wider text-slate-500">What to try</p>
                <p class="mt-1 text-[12px] leading-relaxed text-slate-400">
                  Name the machine (P-101, C-101, LOTO-001), a fault code, or the section title. If the machine really is
                  not in the corpus, add its manual above or ask the plant's maintenance engineer.
                </p>
              </div>
              <p class="text-[11px] leading-relaxed text-slate-500">
                The API answers only from the retrieved passages. It has no fallback to general knowledge, so a question
                outside the documentation ends here rather than in an invented torque value.
              </p>
            </div>
          </section>
        } @else if (topResult(); as top) {
          <!-- A short answer, when the API wrote one. Separate from the quote on purpose. -->
          @if (summary(); as short) {
            <section class="panel overflow-hidden">
              <div class="flex items-center gap-2.5 border-b border-slate-800/80 bg-sky-500/5 px-5 py-3">
                <span class="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/15 text-sky-300">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5">
                    <path d="M4 6h16M4 11h12M4 16h8" stroke-linecap="round" />
                  </svg>
                </span>
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-slate-100">In short</p>
                  <p class="mt-0.5 text-[11px] text-slate-500">
                    A summary of the passage below, not the passage itself. The quote and its page are the evidence.
                  </p>
                </div>
              </div>
              <p class="px-5 py-4 text-[13.5px] leading-relaxed text-slate-200">{{ short }}</p>
            </section>
          }

          <div class="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
            <!-- Answer -->
            <section class="panel overflow-hidden">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
                <div class="flex items-center gap-2.5">
                  <span class="flex h-6 w-6 items-center justify-center rounded-md bg-amber-400/15 text-amber-300">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5">
                      <path d="M5 4h9l5 5v11H5V4Z" stroke-linejoin="round" />
                      <path d="M14 4v5h5" stroke-linejoin="round" />
                    </svg>
                  </span>
                  <p class="text-sm font-semibold text-slate-100">Answer</p>
                </div>
                <span class="rounded-full border px-2.5 py-1 text-[10px] font-medium" [class]="answerBadgeClass()">
                  {{ answerBadgeLabel() }}
                </span>
              </div>

              <div class="panel-pad">
                <p class="mb-4 border-l-2 border-slate-700 pl-3 text-[13px] italic text-slate-500">
                  "{{ askedQuestion() }}"
                </p>
                <app-rich-text [text]="top.content" />
              </div>

              <div class="flex flex-wrap items-start gap-2 border-t border-slate-800/80 bg-slate-950/40 px-5 py-3">
                <span class="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-800 text-[9px] text-slate-400">i</span>
                @if (answerIsVerbatim()) {
                  <p class="max-w-2xl text-[11px] leading-relaxed text-slate-500">
                    This is the exact wording from the manual, not a summary. The page reference is there so you can check
                    it before you act on it.
                  </p>
                } @else {
                  <p class="max-w-2xl text-[11px] leading-relaxed text-slate-500">
                    This is the passage the search found, but what is on screen is not word for word the passage text, so
                    read the page before you act on it.
                  </p>
                }
              </div>
            </section>

            <!-- Source -->
            <div class="space-y-4">
              <app-citation-panel [result]="top" />

              <section class="panel panel-pad">
                <p class="text-[13px] leading-relaxed text-slate-400">
                  Found by searching the manuals for this question. The answer is the passage above, quoted unchanged.
                </p>
              </section>
            </div>
          </div>

          @if (otherResults().length > 0) {
            <section class="panel overflow-hidden">
              <div class="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
                <p class="text-sm font-semibold text-slate-100">Other relevant passages</p>
                <p class="text-[11px] text-slate-500">{{ otherResults().length }} more found</p>
              </div>
              <ul class="divide-y divide-slate-800/70">
                @for (item of otherResults(); track item.chunkId) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-slate-900/50"
                      (click)="toggle(item.chunkId)"
                    >
                      <span class="min-w-0 flex-1">
                        <span class="block truncate text-[13px] font-medium text-slate-200">{{ item.citation.documentTitle }}</span>
                        <span class="mt-0.5 block text-[11px] text-slate-500">
                          {{ item.citation.section || 'General' }} · page {{ item.citation.page ?? '—' }}
                        </span>
                      </span>
                      <span class="mt-1 shrink-0 text-slate-500" [class.rotate-180]="isOpen(item.chunkId)">▾</span>
                    </button>
                    @if (isOpen(item.chunkId)) {
                      <div class="border-t border-slate-800/70 bg-slate-950/40 px-5 py-4">
                        <app-rich-text [text]="item.content" />
                      </div>
                    }
                  </li>
                }
              </ul>
            </section>
          }
        }
      }

      <app-conversations />

      @if (!loading() && !response() && !error() && !refusal()) {
        <div class="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section class="panel panel-pad">
            <p class="eyebrow">Search the plant documentation</p>
            <p class="mt-4 text-[13px] leading-relaxed text-slate-400">
              Search by machine, fault code or procedure. Open a passage to read more, then check its page in the manual.
            </p>
            <p class="mt-3 text-[13px] leading-relaxed text-slate-400">
              Ask something the manuals do not cover and the answer is a refusal, not a guess.
            </p>
            <a routerLink="/diagnose" class="btn-secondary mt-4">Diagnose a fault instead</a>
          </section>

          <section class="panel panel-pad">
            <div class="flex items-center justify-between">
              <p class="eyebrow">Plant documentation</p>
              @if (documents().length > 0) {
                <span class="font-mono text-[11px] text-slate-500">{{ documents().length }} documents</span>
              }
            </div>
            @if (documents().length === 0) {
              <p class="mt-3 text-[13px] leading-relaxed text-slate-500">
                Plant documentation is not available right now. Try again shortly.
              </p>
            } @else {
              <ul class="mt-3 space-y-2.5">
                @for (document of documents().slice(0, 8); track document.id) {
                  <li class="leading-tight">
                    <p class="text-[13px] font-medium text-slate-200">{{ document.title }}</p>
                    <p class="mt-0.5 text-[11px] text-slate-500">
                      {{ documentTypeLabel(document.type) }} · v{{ document.version }} · {{ document.format }}
                    </p>
                  </li>
                }
              </ul>
              @if (documents().length > 8) {
                <p class="mt-3 text-[11px] text-slate-500">and {{ documents().length - 8 }} more in the corpus</p>
              }
            }
          </section>
        </div>
      }

      @if (trace()) {
        <app-run-drawer mode="search" [search]="trace()" [answerCost]="answerCost()" />
      }
    </div>
  `
})
export class AskPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly pageState = inject(PageState);

  readonly questions = DEMO_QUESTIONS;
  readonly documentTypes: DocumentType[] = [
    'EquipmentManual',
    'MaintenanceGuide',
    'TroubleshootingGuide',
    'SafetyProcedure',
    'SOP',
    'MaintenanceReport'
  ];

  constructor() {
    // The last answer stays on the page when someone switches tabs and comes back, and it is the
    // same answer after a reload of this tab. A new run replaces it.
    effect(() => {
      const response = this.response();
      const refusal = this.refusal();
      if (!response && !refusal) {
        this.pageState.clear(SAVED_ANSWER);
        return;
      }
      const saved: SavedAnswer = {
        question: this.askedQuestion(),
        response,
        trace: this.trace(),
        cost: this.answerCost(),
        refusal
      };
      this.pageState.write(SAVED_ANSWER, saved);
    });
  }

  /** The list under the answer. Kept as a query so a new question can refresh it in place. */
  private readonly conversations = viewChild(ConversationsComponent);

  readonly query = signal('');
  readonly askedQuestion = signal('');
  readonly loading = signal(false);
  readonly response = signal<SearchResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly refusal = signal<BudgetRefusal | null>(null);
  readonly documents = signal<DocumentSummary[]>([]);
  readonly trace = signal<SearchTrace | null>(null);
  readonly answerCost = signal<number | null>(null);
  private readonly openChunks = signal<ReadonlySet<string>>(new Set());

  // Add a manual
  readonly file = signal<File | null>(null);
  readonly uploadEquipmentId = signal('');
  readonly uploadProductionLine = signal('');
  readonly equipment = signal<Equipment[]>([]);
  readonly uploadType = signal<DocumentType>('EquipmentManual');
  readonly uploadSource = signal('');
  readonly uploadSection = signal('');
  readonly uploadVersion = signal('');
  readonly uploading = signal(false);
  readonly uploadError = signal<string | null>(null);
  readonly uploaded = signal<string | null>(null);

  readonly canAddManuals = computed(() => this.auth.role() === 'Supervisor');

  /** The API's short answer, or null when it wrote none. Never a placeholder. */
  readonly summary = computed(() => {
    const short = this.response()?.summary?.trim();
    return short && short.length > 0 ? short : null;
  });

  readonly topResult = computed<SearchResult | null>(() => {
    const result = this.response();
    return result && !result.isRefusal && result.results.length > 0 ? result.results[0] : null;
  });

  readonly otherResults = computed<SearchResult[]>(() => {
    const result = this.response();
    return result && !result.isRefusal ? result.results.slice(1) : [];
  });

  /**
   * The badge claims provenance, not relevance: the words on screen are the passage's words. That
   * is checkable, and it is checked. Whether a passage answers the question is not measurable from
   * the retrieval score, so the panel does not claim it either way.
   */
  readonly answerIsVerbatim = computed(() => isVerbatimQuote(this.topResult()?.content));

  readonly answerBadgeLabel = computed(() =>
    this.answerIsVerbatim() ? QUOTED_LABEL : NOT_VERBATIM_LABEL
  );

  readonly answerBadgeClass = computed(() => quoteBadgeClass(this.answerIsVerbatim()));

  ngOnInit(): void {
    const saved = this.pageState.read<SavedAnswer>(SAVED_ANSWER);
    if (saved) {
      this.askedQuestion.set(saved.question);
      this.response.set(saved.response);
      this.trace.set(saved.trace);
      this.answerCost.set(saved.cost);
      this.refusal.set(saved.refusal);
      this.query.set(saved.question);
    }

    this.api.equipment().subscribe({
      next: (items) => this.equipment.set(items),
      error: () => this.equipment.set([])
    });

    const question = this.route.snapshot.queryParamMap.get('question') ?? '';
    this.query.set(question);
    this.loadDocuments();
    if (question.trim()) {
      this.ask();
    }
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setType(value: string): void {
    this.uploadType.set(value as DocumentType);
  }

  documentTypeLabel(type: string): string {
    return this.typeLabel(type as DocumentType);
  }

  typeLabel(type: DocumentType | string): string {
    switch (type) {
      case 'EquipmentManual':
        return 'Equipment manual';
      case 'MaintenanceGuide':
        return 'Maintenance guide';
      case 'TroubleshootingGuide':
        return 'Troubleshooting guide';
      case 'SafetyProcedure':
        return 'Safety procedure';
      case 'SOP':
        return 'SOP';
      case 'MaintenanceReport':
        return 'Maintenance report';
      default:
        return type;
    }
  }

  onEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (keyboard.shiftKey) {
      return;
    }

    event.preventDefault();
    this.ask(event);
  }

  askChip(question: string): void {
    this.query.set(question);
    this.ask();
  }

  ask(event?: Event): void {
    event?.preventDefault();
    const question = this.query().trim();
    if (!question || this.loading()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.refusal.set(null);
    this.response.set(null);
    this.trace.set(null);
    this.answerCost.set(null);
    this.askedQuestion.set(question);
    this.openChunks.set(new Set());

    // The allowance is charged for the answer; the difference before and after is what it cost.
    let before: number | null = null;
    this.api.myBudget().subscribe({
      next: (summary) => (before = summary.consumed + summary.reserved),
      error: () => (before = null)
    });

    // recordHistory: a question asked here is a conversation, so the list underneath shows it.
    this.api.search(question, 8, true).subscribe({
      next: (result) => {
        this.response.set(result);
        this.loading.set(false);
        this.conversations()?.reload();
        this.trace.set({
          query: question,
          documents: this.documents().length,
          passages: result.results.length,
          refused: result.isRefusal,
          top: result.results.slice(0, 3).map((item) => ({
            title: item.citation.documentTitle,
            section: item.citation.section,
            page: item.citation.page
          }))
        });
        this.measureCost(before);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        const blocked = readBudgetRefusal(error);
        if (blocked) {
          this.refusal.set(blocked);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }

  isOpen(chunkId: string): boolean {
    return this.openChunks().has(chunkId);
  }

  toggle(chunkId: string): void {
    const next = new Set(this.openChunks());
    if (next.has(chunkId)) {
      next.delete(chunkId);
    } else {
      next.add(chunkId);
    }
    this.openChunks.set(next);
  }

  pickFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files && input.files.length > 0 ? input.files[0] : null);
    this.uploadError.set(null);
    this.uploaded.set(null);
  }

  /** Choosing a machine also fills its line, which the API wants as its own field. */
  setUploadEquipment(id: string): void {
    this.uploadEquipmentId.set(id);
    const machine = this.equipment().find((item) => item.id === id);
    if (machine?.line) {
      this.uploadProductionLine.set(machine.line);
    }
  }

  upload(event: Event): void {
    event.preventDefault();
    const file = this.file();
    if (!file || this.uploading()) {
      this.uploadError.set('Choose a PDF or DOCX file first.');
      return;
    }

    const body = new FormData();
    body.append('file', file, file.name);
    body.append('type', this.uploadType());
    body.append('source', this.uploadSource() || 'Plant documentation library');
    body.append('section', this.uploadSection());
    body.append('version', this.uploadVersion());
    body.append('format', file.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'DOCX');
    // equipmentId and productionLine are what filtered retrieval matches on. The API ignores
    // them until the ingest change lands, so they are sent as the names it will accept.
    if (this.uploadEquipmentId()) {
      body.append('equipmentId', this.uploadEquipmentId());
    }
    if (this.uploadProductionLine().trim()) {
      body.append('productionLine', this.uploadProductionLine().trim());
    }

    this.uploading.set(true);
    this.uploadError.set(null);
    this.uploaded.set(null);
    this.api.ingestDocument(body).subscribe({
      next: (result) => {
        this.uploading.set(false);
        this.uploaded.set(`${file.name} is in the corpus (${result.id.slice(0, 8)}). Ask about it now.`);
        this.file.set(null);
        this.loadDocuments();
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.uploadError.set(describeError(error));
      }
    });
  }

  private measureCost(before: number | null): void {
    if (before === null) {
      return;
    }
    this.api.myBudget().subscribe({
      next: (summary) => {
        const after = summary.consumed + summary.reserved;
        this.answerCost.set(Math.max(0, after - before));
      },
      error: () => this.answerCost.set(null)
    });
  }

  private loadDocuments(): void {
    this.api.documents().subscribe({
      next: (documents) => this.documents.set(documents),
      error: () => this.documents.set([])
    });
  }
}
