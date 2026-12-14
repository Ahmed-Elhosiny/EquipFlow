import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { describeError, readBudgetRefusal, ApiService } from '../core/api.service';
import { DEMO_QUESTIONS } from '../core/config';
import { BudgetRefusal, ChatCitation, SearchResult } from '../core/models';
import { BudgetRefusalCardComponent } from '../shared/budget-refusal-card.component';
import { CitationPanelComponent } from '../shared/citation-panel.component';
import { RichTextComponent } from '../shared/rich-text.component';

interface Turn {
  role: 'user' | 'assistant';
  content: string;
  citations: SearchResult[];
}

@Component({
  selector: 'app-chat-page',
  standalone: true,
  imports: [RichTextComponent, CitationPanelComponent, BudgetRefusalCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header>
        <p class="eyebrow">Ask about the manuals</p>
        <h1 class="page-title mt-1">Chat with the plant documentation</h1>
        <p class="page-sub max-w-2xl">
          Ask anything about the plant manuals. Follow-up questions use the same conversation, so the answer keeps the
          context of what you already asked.
        </p>
      </header>

      @if (turns().length === 0 && !pending()) {
        <section class="panel panel-pad">
          <p class="text-sm text-slate-400">Ask about anything in the plant manuals.</p>
          <div class="mt-4 flex flex-wrap gap-2">
            @for (question of exampleQuestions; track question) {
              <button type="button" class="chip" (click)="query.set(question)">{{ question }}</button>
            }
          </div>
        </section>
      }

      @if (turns().length > 0) {
        <section class="panel overflow-hidden">
          <ul class="divide-y divide-slate-800/70">
            @for (turn of turns(); track $index) {
              <li class="px-5 py-4">
                @if (turn.role === 'user') {
                  <div class="flex justify-end">
                    <p class="max-w-[85%] rounded-2xl rounded-br-md bg-amber-400/15 px-4 py-2.5 text-sm leading-relaxed text-amber-100">
                      {{ turn.content }}
                    </p>
                  </div>
                } @else {
                  <app-rich-text [text]="turn.content" />
                  @if (turn.citations.length > 0) {
                    <div class="mt-4 grid gap-3 sm:grid-cols-2">
                      @for (citation of turn.citations; track $index) {
                        <app-citation-panel [result]="citation" [showMatch]="false" />
                      }
                    </div>
                  }
                }
              </li>
            }
            @if (pending()) {
              <li class="px-5 py-4">
                <div class="flex items-center gap-2 text-xs text-slate-500">
                  <span class="h-2 w-2 animate-pulseSoft rounded-full bg-amber-400"></span>
                  Reading the manuals…
                </div>
              </li>
            }
          </ul>
        </section>
      }

      @if (manualRefusal()) {
        <section class="panel overflow-hidden">
          <div class="flex items-center gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-300">!</span>
            <div>
              <p class="text-sm font-semibold text-slate-100">No matching passage found</p>
              <p class="text-[11px] uppercase tracking-wider text-slate-500">Try another search</p>
            </div>
          </div>
          <div class="panel-pad">
            <p class="text-[13px] leading-relaxed text-slate-500">
              Try a machine name, fault code or section title. Check any instructions against the plant manual before acting.
            </p>
          </div>
        </section>
      }

      @if (refusal(); as blocked) {
        <app-budget-refusal-card [refusal]="blocked" />
      }

      @if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      }

      <section class="panel panel-pad">
        <form (submit)="ask($event)">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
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
            <button type="submit" class="btn-primary h-[42px] px-5 sm:min-w-[7.5rem]" [disabled]="pending() || query().trim().length === 0">
              @if (pending()) {
                <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                Asking
              } @else {
                Ask
              }
            </button>
          </div>
        </form>
      </section>
    </div>
  `
})
export class ChatPage {
  private readonly api = inject(ApiService);

  readonly exampleQuestions = DEMO_QUESTIONS.slice(0, 2);

  readonly query = signal('');
  readonly turns = signal<Turn[]>([]);
  readonly pending = signal(false);
  readonly error = signal<string | null>(null);
  readonly refusal = signal<BudgetRefusal | null>(null);
  readonly manualRefusal = signal(false);
  private conversationId: string | null = null;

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

  ask(event?: Event): void {
    event?.preventDefault();
    const question = this.query().trim();
    if (!question || this.pending()) {
      return;
    }

    this.pending.set(true);
    this.error.set(null);
    this.refusal.set(null);
    this.manualRefusal.set(false);
    this.query.set('');
    this.turns.update((turns) => [...turns, { role: 'user', content: question, citations: [] }]);

    this.api.askManualQuestion(question, this.conversationId ?? undefined).subscribe({
      next: (answer) => {
        this.pending.set(false);
        if (answer.isRefusal) {
          this.turns.update((turns) => turns.slice(0, -1));
          this.manualRefusal.set(true);
          return;
        }
        this.conversationId = answer.conversationId;
        this.turns.update((turns) => [
          ...turns,
          { role: 'assistant', content: answer.answer, citations: answer.citations.map(toSearchResult) }
        ]);
      },
      error: (error: unknown) => {
        this.pending.set(false);
        this.turns.update((turns) => turns.slice(0, -1));
        const blocked = readBudgetRefusal(error);
        if (blocked) {
          this.refusal.set(blocked);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }
}

function toSearchResult(citation: ChatCitation): SearchResult {
  return {
    chunkId: '',
    documentId: '',
    content: '',
    score: 1,
    rank: 0,
    citation: {
      documentId: '',
      documentTitle: citation.documentTitle,
      page: citation.page,
      section: citation.section
    }
  };
}
