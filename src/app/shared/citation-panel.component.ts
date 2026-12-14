import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SearchResult } from '../core/models';

/**
 * The manual reference shown alongside an answer.
 */
@Component({
  selector: 'app-citation-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <div class="flex items-center justify-between gap-2">
        <p class="eyebrow">Source document</p>
        @if (showMatch()) {
          <span class="rounded-full border px-2 py-0.5 text-[10px] font-medium" [class]="matchClass()">
            {{ matchLabel() }}
          </span>
        }
      </div>

      <p class="mt-2 text-sm font-medium leading-snug text-slate-100">{{ result().citation.documentTitle }}</p>

      <dl class="mt-3 space-y-3">
        <div class="kv">
          <dt class="kv-key">Section</dt>
          <dd class="kv-value leading-snug">{{ result().citation.section || 'General' }}</dd>
        </div>
        <div class="kv">
          <dt class="kv-key">Page</dt>
          <dd class="kv-value font-mono">{{ page() }}</dd>
        </div>
      </dl>

      @if (showSampleLabel()) {
        <p class="mt-3 border-t border-slate-800/70 pt-2 text-[11px] leading-relaxed text-slate-500">
          Sample documents written for this demo. Not approved plant documentation.
        </p>
      }
    </div>
  `
})
export class CitationPanelComponent {
  readonly result = input.required<SearchResult>();
  readonly showSampleLabel = input(true);
  readonly showMatch = input(true);

  readonly page = computed(() => {
    const page = this.result().citation.page;
    return page === null || page === undefined ? '—' : String(page);
  });

  readonly matchLabel = computed(() => {
    const score = this.result().score;
    return score >= 0.8 ? 'Strong match' : score >= 0.6 ? 'Good match' : 'Possible match';
  });

  readonly matchClass = computed(() => {
    const score = this.result().score;
    if (score >= 0.8) {
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
    }
    return score >= 0.6
      ? 'border-amber-400/30 bg-amber-400/10 text-amber-200'
      : 'border-slate-700 bg-slate-800/60 text-slate-300';
  });
}
