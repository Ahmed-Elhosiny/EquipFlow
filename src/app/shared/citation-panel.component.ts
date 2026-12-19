import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { SearchResult } from '../core/models';
import { matchBadgeClass as badgeClassFor, matchLabel as labelFor, matchTier } from './match-tier';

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

  private readonly tier = computed(() => matchTier(this.result().score));

  readonly matchLabel = computed(() => labelFor(this.tier()));

  readonly matchClass = computed(() => badgeClassFor(this.tier()));
}
