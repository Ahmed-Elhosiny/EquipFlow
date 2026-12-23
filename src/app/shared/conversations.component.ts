import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ApiService, describeError } from '../core/api.service';
import { Conversation, ConversationSummary } from '../core/models';

/**
 * The conversations this person has already had, and the thread behind each one. The answer page
 * shows one answer at a time; this is how the one before it stays reachable.
 */
@Component({
  selector: 'app-conversations',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel overflow-hidden">
      <div class="flex items-center justify-between border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
        <div>
          <p class="eyebrow">Earlier conversations</p>
          <p class="text-[11px] text-slate-500">The questions asked before this one, newest first.</p>
        </div>
        @if (open()) {
          <button type="button" class="text-[11px] text-slate-400 transition hover:text-slate-200" (click)="close()">
            Back to the list
          </button>
        }
      </div>

      @if (loading()) {
        <p class="px-5 py-4 text-[12.5px] text-slate-500">Loading the earlier conversations…</p>
      } @else if (error()) {
        <p class="px-5 py-4 text-[12.5px] text-slate-500">{{ error() }}</p>
      } @else if (open(); as thread) {
        <div class="space-y-4 px-5 py-4">
          <p class="font-mono text-[12px] text-slate-400">{{ thread.title }}</p>
          @for (message of thread.messages; track message.id) {
            <div class="rounded-lg border border-slate-800/70 bg-slate-950/40 px-4 py-3">
              <p class="text-[10px] uppercase tracking-[0.14em] text-slate-500">
                {{ message.role === 'User' || message.role === 'user' ? 'Question' : 'Answer' }}
              </p>
              <p class="mt-1 whitespace-pre-line text-[12.5px] leading-relaxed text-slate-300">{{ message.content }}</p>
            </div>
          }
        </div>
      } @else if (items().length === 0) {
        <p class="px-5 py-4 text-[12.5px] text-slate-500">
          No earlier conversations yet. The first question you ask appears here.
        </p>
      } @else {
        <ul class="divide-y divide-slate-800/70">
          @for (item of items(); track item.id) {
            <li>
              <button
                type="button"
                class="flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-slate-900/60"
                (click)="openThread(item)"
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[12.5px] text-slate-200">{{ item.title }}</span>
                  <span class="mt-0.5 block text-[11px] text-slate-500">
                    {{ item.messageCount }} {{ item.messageCount === 1 ? 'message' : 'messages' }} ·
                    {{ when(item.updatedAtUtc) }}
                  </span>
                </span>
                <span class="text-[11px] text-slate-500" aria-hidden="true">→</span>
              </button>
            </li>
          }
        </ul>
      }
    </section>
  `
})
export class ConversationsComponent implements OnInit {
  private readonly api = inject(ApiService);

  readonly items = signal<ConversationSummary[]>([]);
  readonly open = signal<Conversation | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  /**
   * Re-reads the list. Called when a question is answered, so the question just asked appears
   * without a page reload; the current list stays on screen while the read is in flight, because
   * replacing it with "Loading…" would make the list look emptier than it is.
   */
  reload(): void {
    this.api.conversations().subscribe({
      next: (items) => {
        this.loading.set(false);
        this.error.set(null);
        this.items.set(items ?? []);
      },
      error: (failure: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(failure));
      }
    });
  }

  openThread(summary: ConversationSummary): void {
    this.api.conversation(summary.id).subscribe({
      next: (thread) => this.open.set(thread),
      error: (failure: unknown) => this.error.set(describeError(failure))
    });
  }

  close(): void {
    this.open.set(null);
  }

  when(value: string): string {
    const when = new Date(value);
    return Number.isNaN(when.getTime()) ? '' : when.toLocaleString();
  }
}
