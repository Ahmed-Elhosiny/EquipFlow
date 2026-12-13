import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { describeError, ApiService } from '../core/api.service';
import { DEMO_QUESTIONS } from '../core/config';
import { formatScore, shortId } from '../core/format';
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
          <p class="eyebrow">Grounded retrieval</p>
          <h1 class="page-title mt-1">Ask the plant documentation</h1>
          <p class="page-sub max-w-2xl">
            The question is embedded and searched two ways: vector similarity over the chunk index and PostgreSQL full
            text. The two ranked lists are fused, the weak matches are dropped, and the top chunk comes back with its
            citation. No model writes the answer.
          </p>
        </div>
        <div class="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2">
          <span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
          <span class="text-[11px] text-slate-400">
            @if (documents().length > 0) {
              {{ documents().length }} documents indexed
            } @else {
              Corpus connected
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
            Embedding the question, searching both indexes, fusing the rankings…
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
                <p class="text-sm font-semibold text-slate-100">No grounded answer</p>
                <p class="text-[11px] uppercase tracking-wider text-slate-500">Structured refusal, not a guess</p>
              </div>
            </div>
            <div class="panel-pad">
              <p class="text-sm leading-relaxed text-slate-300">{{ result.refusalReason }}</p>
              <p class="mt-3 text-[13px] leading-relaxed text-slate-500">
                Nothing in the corpus cleared the relevance threshold for this question, so the API returned a refusal
                with no results. That is the designed behaviour: the assistant stays silent rather than inventing a
                procedure. Try naming the equipment tag or the section you expect.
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
                <div class="flex items-center gap-2">
                  <span class="rounded-full border border-slate-700/70 bg-slate-950/50 px-2.5 py-1 font-mono text-[11px] text-slate-400">
                    rank #{{ top.rank }}
                  </span>
                  <span class="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] text-amber-200">
                    score {{ score(top.score) }}
                  </span>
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
                  This text is the retrieved chunk, quoted word for word. No language model wrote or summarised it, which
                  is why the answer can be checked against the page it came from. The score is the fused rank of this
                  chunk for this question.
                </p>
              </div>
            </section>

            <!-- Source + trace -->
            <div class="space-y-4">
              <app-citation-panel [result]="top" />

              <section class="panel panel-pad">
                <p class="eyebrow">Retrieval trace</p>
                <ol class="mt-3 space-y-2.5">
                  @for (step of traceSteps(); track step.label) {
                    <li class="flex items-start gap-2.5">
                      <span class="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/70"></span>
                      <div>
                        <p class="text-[13px] font-medium text-slate-200">{{ step.label }}</p>
                        <p class="text-[11px] leading-relaxed text-slate-500">{{ step.detail }}</p>
                      </div>
                    </li>
                  }
                </ol>
                <p class="mt-3 border-t border-slate-800/70 pt-2 font-mono text-[11px] text-slate-500">
                  {{ result.results.length }} chunk(s) returned · {{ elapsed() }} ms round trip
                </p>
              </section>
            </div>
          </div>

          @if (otherResults().length > 0) {
            <section class="panel overflow-hidden">
              <div class="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
                <p class="text-sm font-semibold text-slate-100">Other passages retrieved</p>
                <p class="text-[11px] text-slate-500">{{ otherResults().length }} more above the threshold</p>
              </div>
              <ul class="divide-y divide-slate-800/70">
                @for (item of otherResults(); track item.chunkId) {
                  <li>
                    <button
                      type="button"
                      class="flex w-full items-start gap-3 px-5 py-3 text-left transition hover:bg-slate-900/50"
                      (click)="toggle(item.chunkId)"
                    >
                      <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 font-mono text-[11px] text-slate-400">
                        {{ item.rank }}
                      </span>
                      <span class="min-w-0 flex-1">
                        <span class="block truncate text-[13px] font-medium text-slate-200">{{ item.citation.documentTitle }}</span>
                        <span class="mt-0.5 block text-[11px] text-slate-500">
                          {{ item.citation.section || 'General' }} · page {{ item.citation.page ?? '—' }} · chunk
                          <span class="font-mono">{{ chunkId(item.chunkId) }}</span>
                        </span>
                      </span>
                      <span class="shrink-0 rounded-full border border-slate-700/70 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                        {{ score(item.score) }}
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
            <p class="eyebrow">What happens when you ask</p>
            <ol class="mt-4 space-y-4">
              <li class="flex gap-3">
                <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-[11px] text-amber-200">1</span>
                <p class="text-[13px] leading-relaxed text-slate-400">
                  The question is embedded with the same model that embedded the corpus, so the two live in one vector
                  space.
                </p>
              </li>
              <li class="flex gap-3">
                <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-[11px] text-amber-200">2</span>
                <p class="text-[13px] leading-relaxed text-slate-400">
                  pgvector returns the nearest chunks; PostgreSQL full text returns the chunks that share the question's
                  words. Fusing both catches paraphrases and part numbers.
                </p>
              </li>
              <li class="flex gap-3">
                <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 font-mono text-[11px] text-amber-200">3</span>
                <p class="text-[13px] leading-relaxed text-slate-400">
                  Reciprocal rank fusion merges the lists, the low scorers are dropped, and the survivors come back in
                  order with their document, section and page.
                </p>
              </li>
            </ol>
          </section>

          <section class="panel panel-pad">
            <div class="flex items-center justify-between">
              <p class="eyebrow">Corpus</p>
              @if (documents().length > 0) {
                <span class="font-mono text-[11px] text-slate-500">{{ documents().length }} docs</span>
              }
            </div>
            @if (documents().length === 0) {
              <p class="mt-3 text-[13px] leading-relaxed text-slate-500">
                The document list could not be loaded. Search still works if the API is up.
              </p>
            } @else {
              <ul class="mt-3 space-y-2.5">
                @for (document of documents(); track document.id) {
                  <li class="leading-tight">
                    <p class="text-[13px] font-medium text-slate-200">{{ document.title }}</p>
                    <p class="mt-0.5 text-[11px] text-slate-500">
                      {{ document.type }} · v{{ document.version }} · {{ document.format }}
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

  readonly questions = DEMO_QUESTIONS;

  readonly query = signal('');
  readonly askedQuestion = signal('');
  readonly loading = signal(false);
  readonly response = signal<SearchResponse | null>(null);
  readonly error = signal<string | null>(null);
  readonly elapsed = signal(0);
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

  readonly traceSteps = computed(() => {
    const result = this.response();
    const count = result?.results.length ?? 0;
    const top = result?.results[0]?.score;

    return [
      { label: 'Question embedded', detail: 'One vector for the query text, 1024 dimensions.' },
      { label: 'Two searches, one query', detail: 'Cosine similarity over chunk embeddings, plus keyword search in PostgreSQL.' },
      { label: 'Reciprocal rank fusion', detail: 'Both ranked lists merged into one ordering, then filtered by the relevance threshold.' },
      {
        label: `${count} chunk(s) cleared the threshold`,
        detail: top === undefined ? 'No chunk passed.' : `Best fused score ${formatScore(top)}. The rest are listed below.`
      }
    ];
  });

  ngOnInit(): void {
    this.api.documents().subscribe({
      next: (documents) => this.documents.set(documents),
      error: () => this.documents.set([])
    });
  }

  valueOf(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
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
    const startedAt = performance.now();

    this.api.search(question, 8).subscribe({
      next: (result) => {
        this.elapsed.set(Math.round(performance.now() - startedAt));
        this.response.set(result);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  score(value: number): string {
    return formatScore(value);
  }

  chunkId(id: string): string {
    return shortId(id, 8);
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
