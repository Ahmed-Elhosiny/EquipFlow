import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime } from '../core/format';
import { DocumentChunk, DocumentSummary } from '../core/models';

/**
 * One document, opened from the list.
 *
 * The page puts it in a dialog over the list rather than inside it: the reader is long, and a long
 * row pushed every row below it out of place. The dialog is the page's business, not this
 * component's, which is why the reader only says when it wants to close or when a document is gone.
 *
 * It owns its own read and its own delete, so the page keeps one piece of state about it: which
 * document is open.
 */
@Component({
  selector: 'app-document-reader',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="panel overflow-hidden" role="region" aria-label="The opened document">
      @if (loading()) {
        <div class="panel-pad space-y-2" role="status" aria-busy="true">
          <div class="flex items-start justify-between gap-3">
            <div class="skeleton h-4 w-1/3"></div>
            <button
              type="button"
              data-reader-close
              class="btn-secondary h-8 py-1 text-xs"
              (click)="closed.emit()"
            >
              Close<span class="ml-1.5 font-mono text-[10px] text-slate-500">Esc</span>
            </button>
          </div>
          <div class="skeleton h-3 w-1/2"></div>
        </div>
      } @else if (error()) {
        <div class="flex items-start justify-between gap-3 px-5 py-4">
          <p class="text-[13px] text-rose-200">{{ error() }}</p>
          <button
            type="button"
            data-reader-close
            class="btn-secondary h-8 py-1 text-xs"
            (click)="closed.emit()"
          >
            Close<span class="ml-1.5 font-mono text-[10px] text-slate-500">Esc</span>
          </button>
        </div>
      } @else if (document(); as opened) {
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
          <div class="min-w-0">
            <p class="eyebrow">Opened document</p>
            <p class="mt-1 text-sm font-semibold text-slate-100">{{ opened.title }}</p>
            <p class="mt-0.5 text-[11px] text-slate-500">
              {{ opened.type || 'Unclassified' }} · {{ opened.status || 'No status' }}
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            @if (canDelete()) {
              <button type="button" class="btn-secondary h-8 py-1 text-xs text-rose-200" (click)="armDelete()">
                Delete
              </button>
            }
            <button
              type="button"
              data-reader-close
              class="btn-secondary h-8 py-1 text-xs"
              (click)="closed.emit()"
            >
              Close<span class="ml-1.5 font-mono text-[10px] text-slate-500">Esc</span>
            </button>
          </div>
        </div>

        @if (deleteArmed()) {
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/30 bg-rose-500/10 px-5 py-3">
            <p class="text-[12.5px] text-rose-100">
              Delete &ldquo;{{ opened.title }}&rdquo; and its passages? The AI will no longer be able to cite it.
            </p>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="btn-primary h-8 py-1 text-xs"
                [disabled]="deleting()"
                (click)="deleteDocument(opened)"
              >
                @if (deleting()) {
                  Deleting
                } @else {
                  Delete for good
                }
              </button>
              <button
                type="button"
                class="btn-secondary h-8 py-1 text-xs"
                [disabled]="deleting()"
                (click)="cancelDelete()"
              >
                Keep it
              </button>
            </div>
          </div>
        }

        <dl class="grid gap-px bg-slate-800/60 sm:grid-cols-2 lg:grid-cols-4">
          @for (field of fields(opened); track field.label) {
            <div class="bg-slate-900/40 px-5 py-3">
              <dt class="text-[11px] uppercase tracking-[0.14em] text-slate-500">{{ field.label }}</dt>
              <dd class="mt-1 font-mono text-[12.5px] text-slate-200">{{ field.value }}</dd>
            </div>
          }
        </dl>

        <div class="border-t border-slate-800/80">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <div>
              <p class="text-sm font-semibold text-slate-100">What this document says</p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                The passages the AI can quote, in the order the API reads them. A citation's section and page point at
                one of these.
              </p>
            </div>
            @if (chunks().length > 0) {
              <p class="font-mono text-[11px] text-slate-500">{{ chunks().length }} passages</p>
            }
          </div>

          @if (chunksLoading()) {
            <div class="space-y-2 px-5 py-4" role="status" aria-busy="true" aria-label="Loading the passages">
              <div class="skeleton h-3 w-1/4"></div>
              <div class="skeleton h-3 w-2/3"></div>
              <div class="skeleton h-3 w-1/2"></div>
            </div>
          } @else if (chunksError()) {
            <p class="px-5 py-4 text-[13px] text-rose-200">{{ chunksError() }}</p>
          } @else if (chunks().length === 0) {
            <p class="px-5 py-5 text-[13px] leading-relaxed text-slate-500">
              No passages yet. A document that is still being processed has none, and it can be opened again once it is
              indexed.
            </p>
          } @else {
            <ol class="max-h-[28rem] divide-y divide-slate-800/70 overflow-y-auto">
              @for (chunk of chunks(); track chunk.id) {
                <li class="px-5 py-4">
                  <div class="flex flex-wrap items-baseline gap-2.5">
                    <p class="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                      {{ chunk.section || 'No section recorded' }}
                    </p>
                    <p class="rounded border border-slate-800 bg-slate-950/60 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-500">
                      {{ pageLabel(chunk) }}
                    </p>
                  </div>
                  <p class="mt-2 max-w-3xl whitespace-pre-line text-[13px] leading-7 text-slate-300">
                    {{ chunk.content }}
                  </p>
                </li>
              }
            </ol>
          }
        </div>
      }
    </section>
  `
})
export class DocumentReaderComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly documentId = input.required<string>();
  readonly closed = output<void>();
  readonly deleted = output<DocumentSummary>();

  readonly document = signal<DocumentSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly chunks = signal<DocumentChunk[]>([]);
  readonly chunksLoading = signal(false);
  readonly chunksError = signal<string | null>(null);
  readonly deleting = signal(false);
  readonly deleteArmed = signal(false);

  /** The API deletes documents for a supervisor only. */
  readonly canDelete = () => this.auth.role() === 'Supervisor';

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    const id = this.documentId();
    this.loading.set(true);
    this.error.set(null);

    this.api.document(id).subscribe({
      next: (loaded) => {
        this.document.set(loaded);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });

    // The passages come from their own read, in the API's order. No sort here: page then section is
    // the reading order, and sorting on the client would undo it.
    this.chunks.set([]);
    this.chunksError.set(null);
    this.chunksLoading.set(true);
    this.api.documentChunks(id).subscribe({
      next: (chunks) => {
        this.chunks.set(chunks);
        this.chunksLoading.set(false);
      },
      error: (error: unknown) => {
        this.chunksLoading.set(false);
        this.chunksError.set(describeError(error));
      }
    });
  }

  /** A DOCX has no pagination, so page is null there; say that rather than leave the slot empty. */
  pageLabel(chunk: DocumentChunk): string {
    return chunk.page === null || chunk.page === undefined ? 'no page' : `page ${chunk.page}`;
  }

  fields(document: DocumentSummary): Array<{ label: string; value: string }> {
    return [
      { label: 'Machine', value: document.equipment || '—' },
      { label: 'Line', value: document.productionLine || '—' },
      { label: 'Section', value: document.section || '—' },
      { label: 'Revision', value: document.version || '—' },
      { label: 'Source', value: document.source || '—' },
      { label: 'Format', value: document.format || '—' },
      { label: 'Added', value: formatDateTime(document.createdAt) },
      { label: 'Document id', value: document.id }
    ];
  }

  armDelete(): void {
    this.deleteArmed.set(true);
  }

  cancelDelete(): void {
    this.deleteArmed.set(false);
  }

  deleteDocument(document: DocumentSummary): void {
    if (this.deleting()) {
      return;
    }

    this.deleting.set(true);
    this.api.deleteDocument(document.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.deleteArmed.set(false);
        this.deleted.emit(document);
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        this.error.set(describeError(error));
      }
    });
  }
}
