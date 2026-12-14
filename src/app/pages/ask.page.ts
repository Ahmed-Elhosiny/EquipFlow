import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { describeError, ApiService } from '../core/api.service';
import { DEMO_QUESTIONS } from '../core/config';
import { DocumentSummary, SearchResponse, SearchResult } from '../core/models';
import { CitationPanelComponent } from '../shared/citation-panel.component';
import { RichTextComponent } from '../shared/rich-text.component';

@Component({
  selector: 'app-ask-page',
  standalone: true,
  imports: [RichTextComponent, CitationPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Manual search</p>
          <h1 class="page-title mt-1">Ask the plant documentation</h1>
          <p class="page-sub max-w-2xl">
            Ask a question about a machine. The answer is quoted word for word from the plant documentation, with the
            page it came from, so it can be checked against the manual.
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
      </section>

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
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
          <section class="panel overflow-hidden">
            <div class="flex items-center gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
              <span class="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-300">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
                  <path d="M12 8v5M12 16.5v.5" stroke-linecap="round" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              </span>
              <div>
                <p class="text-sm font-semibold text-slate-100">No matching passage found</p>
                <p class="text-[11px] uppercase tracking-wider text-slate-500">Try another search</p>
              </div>
            </div>
            <div class="panel-pad">
              <p class="mt-3 text-[13px] leading-relaxed text-slate-500">
                Try a machine name, fault code or section title. Check any instructions against the plant manual before
                acting.
              </p>
            </div>
          </section>
        } @else if (topResult(); as top) {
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
              </div>

              <div class="panel-pad">
                <p class="mb-4 border-l-2 border-slate-700 pl-3 text-[13px] italic text-slate-500">
                  "{{ askedQuestion() }}"
                </p>
                <app-rich-text [text]="top.content" />
              </div>

              <div class="flex flex-wrap items-start gap-2 border-t border-slate-800/80 bg-slate-950/40 px-5 py-3">
                <span class="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-slate-800 text-[9px] text-slate-400">i</span>
                <p class="max-w-2xl text-[11px] leading-relaxed text-slate-500">
                  This is the exact wording from the manual, not a summary. The page reference is there so you can check
                  it before you act on it.
                </p>
              </div>
            </section>

            <!-- Source + trace -->
            <div class="space-y-4">
              <app-citation-panel [result]="top" />

              <section class="panel panel-pad">
                <p class="text-[13px] leading-relaxed text-slate-400">
                  Found by searching the manuals for this question.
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

      @if (!loading() && !response() && !error()) {
        <div class="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section class="panel panel-pad">
            <p class="eyebrow">Search the plant documentation</p>
            <p class="mt-4 text-[13px] leading-relaxed text-slate-400">
              Search by machine, fault code or procedure. Open a passage to read more, then check its page in the manual.
            </p>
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
                @for (document of documents(); track document.id) {
                  <li class="leading-tight">
                    <p class="text-[13px] font-medium text-slate-200">{{ document.title }}</p>
                    <p class="mt-0.5 text-[11px] text-slate-500">
                      {{ documentTypeLabel(document.type) }} · v{{ document.version }} · {{ document.format }}
                    </p>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </div>
  `
})
export class AskPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  readonly questions = DEMO_QUESTIONS;

  readonly query = signal('');
  readonly askedQuestion = signal('');
  readonly loading = signal(false);
  readonly response = signal<SearchResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly documents = signal<DocumentSummary[]>([]);
  private readonly openChunks = signal<ReadonlySet<string>>(new Set());

  readonly topResult = computed<SearchResult | null>(() => {
    const result = this.response();
    return result && !result.isRefusal && result.results.length > 0 ? result.results[0] : null;
  });

  readonly otherResults = computed<SearchResult[]>(() => {
    const result = this.response();
    return result && !result.isRefusal ? result.results.slice(1) : [];
  });

  ngOnInit(): void {
    const question = this.route.snapshot.queryParamMap.get('question') ?? '';
    this.query.set(question);
    this.api.documents().subscribe({
      next: (documents) => this.documents.set(documents),
      error: () => this.documents.set([])
    });
    if (question.trim()) {
      this.ask();
    }
  }

  valueOf(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
  }

  documentTypeLabel(type: string): string {
    switch (type) {
      case 'EquipmentManual':
        return 'Equipment manual';
      case 'SOP':
        return 'SOP';
      case 'SafetyProcedure':
        return 'Safety procedure';
      case 'TroubleshootingGuide':
        return 'Troubleshooting guide';
      case 'MaintenanceGuide':
        return 'Maintenance guide';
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
    this.response.set(null);
    this.askedQuestion.set(question);
    this.openChunks.set(new Set());
    this.api.search(question, 8).subscribe({
      next: (result) => {
        this.response.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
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
}
