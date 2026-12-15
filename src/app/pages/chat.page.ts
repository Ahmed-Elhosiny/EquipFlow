import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { describeError, readBudgetRefusal, ApiService } from '../core/api.service';
import { DEMO_QUESTIONS } from '../core/config';
import { formatRelative } from '../core/format';
import {
  BudgetRefusal,
  ChatCitation,
  ConversationDetail,
  ConversationMessage,
  ConversationSummary,
  SearchResult
} from '../core/models';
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

      <section class="panel overflow-hidden">
        <div class="flex flex-wrap gap-2 p-4">
          <button
            type="button"
            class="btn-secondary"
            (click)="recentOpen.set(!recentOpen())"
            [attr.aria-expanded]="recentOpen()"
            [attr.aria-controls]="recentOpen() ? 'recent-conversations' : null"
          >
            Recent conversations
          </button>
          <button type="button" class="btn-secondary" (click)="newConversation()">New conversation</button>
        </div>
        @if (recentOpen()) {
          <div id="recent-conversations" class="border-t border-slate-800/80 px-4 py-3">
            @if (conversationsLoading()) {
              <p class="text-sm text-slate-400" role="status">Loading conversations…</p>
            } @else if (conversationsError()) {
              <p class="text-sm text-rose-300" role="alert">{{ conversationsError() }}</p>
            } @else if (conversations().length === 0) {
              <p class="text-sm text-slate-400">No conversations yet.</p>
            } @else {
              <ul class="divide-y divide-slate-800/70">
                @for (conversation of conversations(); track conversation.id) {
                  <li>
                    <button
                      type="button"
                      class="w-full rounded-lg px-2 py-3 text-left transition hover:bg-slate-900/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
                      (click)="openConversation(conversation.id)"
                    >
                      <span class="block truncate text-sm font-medium text-slate-100">{{ conversation.title }}</span>
                      <span class="mt-1 block text-xs text-slate-500">
                        {{ conversation.messageCount }} {{ conversation.messageCount === 1 ? 'message' : 'messages' }}
                        · Last used {{ lastUsed(conversation.updatedAtUtc) }}
                      </span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        }
      </section>

      @if (loadingConversation()) {
        <section class="panel panel-pad" role="status">Loading conversation…</section>
      }

      @if (turns().length === 0 && !pending() && !loadingConversation()) {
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
            <button
              type="submit"
              class="btn-primary h-[42px] px-5 sm:min-w-[7.5rem]"
              [disabled]="pending() || loadingConversation() || query().trim().length === 0"
            >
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly exampleQuestions = DEMO_QUESTIONS.slice(0, 2);

  readonly query = signal('');
  readonly turns = signal<Turn[]>([]);
  readonly pending = signal(false);
  readonly loadingConversation = signal(false);
  readonly error = signal<string | null>(null);
  readonly refusal = signal<BudgetRefusal | null>(null);
  readonly manualRefusal = signal(false);
  readonly recentOpen = signal(false);
  readonly conversations = signal<ConversationSummary[]>([]);
  readonly conversationsLoading = signal(false);
  readonly conversationsError = signal<string | null>(null);
  private conversationId: string | null = null;

  constructor(private readonly location: Location) {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
        switchMap((id) => {
          if (id && id === this.conversationId && this.turns().length > 0) {
            return of(null);
          }

          this.conversationId = id;
          this.query.set('');
          this.turns.set([]);
          this.error.set(null);
          this.refusal.set(null);
          this.manualRefusal.set(false);

          if (!id) {
            this.loadingConversation.set(false);
            return of(null);
          }

          this.loadingConversation.set(true);
          return this.api.getConversation(id).pipe(
            map((conversation) => ({ id, turns: toTurns(conversation) })),
            catchError((error: unknown) => {
              this.loadingConversation.set(false);
              this.error.set(describeError(error));
              return of(null);
            })
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((result) => {
        if (!result) {
          return;
        }

        this.turns.set(result.turns);
        this.loadingConversation.set(false);
      });

    this.loadConversations();
  }

  lastUsed(updatedAtUtc: string): string {
    return formatRelative(updatedAtUtc) || 'Time unavailable';
  }

  openConversation(id: string): void {
    void this.router.navigate(['/chat', id]);
  }

  newConversation(): void {
    this.conversationId = null;
    this.query.set('');
    this.turns.set([]);
    this.error.set(null);
    this.refusal.set(null);
    this.manualRefusal.set(false);
    this.recentOpen.set(false);
    void this.router.navigateByUrl('/chat');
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

  ask(event?: Event): void {
    event?.preventDefault();
    const question = this.query().trim();
    if (!question || this.pending() || this.loadingConversation()) {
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
          this.manualRefusal.set(true);
          return;
        }
        this.conversationId = answer.conversationId;
        this.loadConversations();
        this.turns.update((turns) => [
          ...turns,
          { role: 'assistant', content: answer.answer, citations: answer.citations.map(toSearchResult) }
        ]);
        if (this.route.snapshot.paramMap.get('id') !== answer.conversationId) {
          this.location.replaceState('/chat/' + answer.conversationId);
        }
      },
      error: (error: unknown) => {
        this.pending.set(false);
        const blocked = readBudgetRefusal(error);
        if (blocked) {
          this.refusal.set(blocked);
          return;
        }
        this.error.set(describeError(error));
      }
    });
  }

  private loadConversations(): void {
    this.conversationsLoading.set(true);
    this.conversationsError.set(null);
    this.api.listConversations().subscribe({
      next: (conversations) => {
        this.conversations.set(conversations);
        this.conversationsLoading.set(false);
      },
      error: (error: unknown) => {
        this.conversationsLoading.set(false);
        this.conversationsError.set(describeError(error));
      }
    });
  }
}

function toTurns(conversation: ConversationDetail): Turn[] {
  return [...conversation.messages]
    .sort((left, right) => Date.parse(left.createdAtUtc) - Date.parse(right.createdAtUtc))
    .reduce<Turn[]>((turns, message) => {
      const role = message.role.toLowerCase();
      if (role === 'user') {
        turns.push({ role, content: message.content, citations: [] });
      } else if (role === 'assistant') {
        turns.push({ role, content: message.content, citations: storedCitations(message) });
      }
      return turns;
    }, []);
}

function storedCitations(message: ConversationMessage): SearchResult[] {
  if (!message.metadata) {
    return [];
  }

  let metadata: unknown;
  try {
    metadata = JSON.parse(message.metadata);
  } catch {
    return [];
  }

  if (!isRecord(metadata) || !Array.isArray(metadata['citations'])) {
    return [];
  }

  return metadata['citations'].flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item['documentTitle'] !== 'string') {
      return [];
    }

    return [
      toSearchResult({
        documentTitle: item['documentTitle'],
        section: typeof item['section'] === 'string' ? item['section'] : null,
        page: typeof item['page'] === 'number' ? item['page'] : null
      })
    ];
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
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
