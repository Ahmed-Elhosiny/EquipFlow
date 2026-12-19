import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ApiService, describeError } from '../core/api.service';
import { formatDateTime } from '../core/format';
import { DocumentSummary } from '../core/models';

/**
 * The corpus the AI answers from: what is in it, what kind of document each one is,
 * and which machine it belongs to.
 *
 * equipmentId and productionLine are optional because the API does not send them yet;
 * when they are missing the columns say so rather than inventing a machine.
 */
@Component({
  selector: 'app-documents-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p class="eyebrow">Corpus</p>
          <h1 class="page-title mt-1">The plant documents</h1>
          <p class="page-sub max-w-2xl">
            Everything the AI is allowed to answer from. A document that is not here cannot be cited, and a question
            the corpus does not cover is refused rather than guessed.
          </p>
        </div>

        <button type="button" class="btn-secondary" (click)="load()" [disabled]="loading()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
            <path
              d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          Refresh
        </button>
      </header>

      @if (loading()) {
        <section class="panel panel-pad space-y-3" role="status" aria-busy="true" aria-label="Loading the documents">
          <div class="skeleton h-4 w-1/2"></div>
          <div class="skeleton h-3 w-1/3"></div>
          <div class="skeleton h-3 w-2/3"></div>
        </section>
      } @else if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      } @else {
        <section class="panel overflow-hidden">
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-900/60 px-5 py-3"
          >
            <div>
              <p class="text-sm font-semibold text-slate-100">{{ documents().length }} documents</p>
              <p class="mt-0.5 text-[11px] text-slate-500">
                {{ byType() }}. Newest first.
              </p>
            </div>
            <input
              class="input h-9 w-64 text-[13px]"
              type="search"
              placeholder="Filter by title, source or machine"
              [value]="filter()"
              (input)="filter.set(valueOf($event))"
            />
          </div>

          @if (rows().length === 0) {
            <p class="px-5 py-6 text-[13px] text-slate-500">
              @if (documents().length === 0) {
                The corpus is empty. A manager adds a manual from Ask the manuals.
              } @else {
                No document matches that filter.
              }
            </p>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[13px]">
                <thead class="text-[11px] uppercase tracking-[0.12em] text-slate-500">
                  <tr class="border-b border-slate-800/70">
                    <th class="px-5 py-2.5 font-semibold">Document</th>
                    <th class="px-3 py-2.5 font-semibold">Type</th>
                    <th class="px-3 py-2.5 font-semibold">Machine</th>
                    <th class="px-3 py-2.5 font-semibold">Line</th>
                    <th class="px-3 py-2.5 font-semibold">Section</th>
                    <th class="px-3 py-2.5 font-semibold">Revision</th>
                    <th class="px-5 py-2.5 font-semibold">Added</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800/70">
                  @for (document of rows(); track document.id) {
                    <tr class="transition hover:bg-slate-900/40">
                      <td class="px-5 py-3">
                        <p class="font-medium text-slate-200">{{ document.title }}</p>
                        <p class="mt-0.5 text-[11px] text-slate-500">
                          {{ document.source || 'No source recorded' }}
                          @if (document.format) {
                            <span class="text-slate-600"> · {{ document.format }}</span>
                          }
                        </p>
                      </td>
                      <td class="px-3 py-3 text-slate-400">{{ document.type || '—' }}</td>
                      <td class="px-3 py-3 font-mono text-[12px] text-slate-300">{{ machineOf(document) }}</td>
                      <td class="px-3 py-3 text-slate-400">{{ document.productionLine || '—' }}</td>
                      <td class="px-3 py-3 text-slate-400">{{ document.section || '—' }}</td>
                      <td class="px-3 py-3 font-mono text-[12px] text-slate-400">{{ document.version || '—' }}</td>
                      <td class="px-5 py-3 text-slate-400">{{ when(document.createdAt) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        <p class="text-[11.5px] leading-relaxed text-slate-500">
          Machine and line come from the document's own metadata. Until the API stores them for a document, both cells
          read — rather than a guess from the title.
        </p>
      }
    </div>
  `
})
export class DocumentsPage implements OnInit {
  private readonly api = inject(ApiService);

  readonly documents = signal<DocumentSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filter = signal('');

  readonly rows = computed(() => {
    const needle = this.filter().trim().toLowerCase();
    const sorted = [...this.documents()].sort(
      (first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt)
    );
    if (!needle) {
      return sorted;
    }
    return sorted.filter((document) =>
      [document.title, document.source, document.type, document.equipmentName, document.productionLine]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle))
    );
  });

  readonly byType = computed(() => {
    const counts = new Map<string, number>();
    for (const document of this.documents()) {
      const key = document.type || 'Unclassified';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((first, second) => second[1] - first[1])
      .map(([type, count]) => `${count} ${type.toLowerCase()}${count === 1 ? '' : 's'}`)
      .join(' · ');
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.documents().subscribe({
      next: (documents) => {
        this.documents.set(documents);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  machineOf(document: DocumentSummary): string {
    return document.equipmentName || document.equipmentId || '—';
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
