import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatScore, shortId } from '../core/format';
import { SearchResult } from '../core/models';

/**
 * The source of one retrieved chunk: document, section, page, rank and score.
 * The synthetic-corpus label appears here once per answer, small and muted.
 */
@Component({
  selector: 'app-citation-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div class="flex items-start justify-between gap-3">
        <p class="eyebrow">Source document</p>
        <span class="rounded-full border border-slate-700/80 px-2 py-0.5 font-mono text-[11px] text-slate-400">
          rank #{{ result().rank }}
        </span>
      </div>

      <p class="mt-2 text-sm font-medium leading-snug text-slate-100">{{ result().citation.documentTitle }}</p>

      <dl class="mt-3 space-y-3">
        <div class="kv">
          <dt class="kv-key">Section</dt>
          <dd class="kv-value leading-snug">{{ result().citation.section || 'General' }}</dd>
        </div>
        <div class="grid grid-cols-3 gap-x-4">
          <div class="kv">
            <dt class="kv-key">Page</dt>
            <dd class="kv-value font-mono">{{ page() }}</dd>
          </div>
          <div class="kv">
            <dt class="kv-key">Score</dt>
            <dd class="kv-value font-mono text-amber-200">{{ score() }}</dd>
          </div>
          <div class="kv">
            <dt class="kv-key">Chunk</dt>
            <dd class="kv-value truncate font-mono text-xs text-slate-400" [title]="result().chunkId">{{ chunk() }}</dd>
          </div>
        </div>
      </dl>

      @if (showSampleLabel()) {
        <p class="mt-3 border-t border-slate-800/70 pt-2 text-[11px] leading-relaxed text-slate-500">
          Sample corpus: synthetic documents written for this assessment, modelled on real equipment. Not OEM
          documentation and not for use on live equipment.
        </p>
      }
    </div>
  `
})
export class CitationPanelComponent {
  readonly result = input.required<SearchResult>();
  readonly showSampleLabel = input(true);

  readonly page = computed(() => {
    const page = this.result().citation.page;
    return page === null || page === undefined ? '—' : String(page);
  });

  readonly score = computed(() => formatScore(this.result().score));

  readonly chunk = computed(() => shortId(this.result().chunkId, 10));
}
