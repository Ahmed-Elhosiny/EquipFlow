import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Block, Segment, parseDocument } from '../core/markdown';

/**
 * Renders a retrieved corpus chunk (markdown-ish plant documentation) as readable
 * blocks. Nothing is injected as HTML: every segment is a plain text node.
 */
@Component({
  selector: 'app-rich-text',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-3 text-sm leading-relaxed text-slate-300">
      @for (block of blocks(); track $index) {
        @switch (block.kind) {
          @case ('heading') {
            @if ((block.level ?? 1) <= 1) {
              <h3 class="pt-1 text-base font-semibold tracking-tight text-slate-100">
                <ng-container *ngTemplateOutlet="segs; context: { $implicit: segmentsOf(block) }" />
              </h3>
            } @else if ((block.level ?? 2) === 2) {
              <h4 class="border-l-2 border-amber-400/60 pl-3 pt-1 text-sm font-semibold text-amber-200/90">
                <ng-container *ngTemplateOutlet="segs; context: { $implicit: segmentsOf(block) }" />
              </h4>
            } @else {
              <h5 class="pt-1 text-[13px] font-semibold uppercase tracking-wide text-slate-400">
                <ng-container *ngTemplateOutlet="segs; context: { $implicit: segmentsOf(block) }" />
              </h5>
            }
          }
          @case ('paragraph') {
            <p>
              <ng-container *ngTemplateOutlet="segs; context: { $implicit: segmentsOf(block) }" />
            </p>
          }
          @case ('bullets') {
            <ul class="space-y-1.5 pl-1">
              @for (item of itemsOf(block); track $index) {
                <li class="flex gap-2.5">
                  <span class="mt-2 h-1 w-1 shrink-0 rounded-full bg-amber-400/70"></span>
                  <span><ng-container *ngTemplateOutlet="segs; context: { $implicit: item }" /></span>
                </li>
              }
            </ul>
          }
          @case ('ordered') {
            <ol class="space-y-1.5">
              @for (item of itemsOf(block); track $index) {
                <li class="flex gap-2.5">
                  <span class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono text-[11px] text-slate-400">
                    {{ $index + 1 }}
                  </span>
                  <span><ng-container *ngTemplateOutlet="segs; context: { $implicit: item }" /></span>
                </li>
              }
            </ol>
          }
          @case ('table') {
            <div class="-mx-1 overflow-x-auto rounded-lg border border-slate-800">
              <table class="w-full min-w-[32rem] border-collapse text-left text-[13px]">
                <thead class="bg-slate-900/80">
                  <tr>
                    @for (cell of headerOf(block); track $index) {
                      <th class="whitespace-nowrap px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        <ng-container *ngTemplateOutlet="segs; context: { $implicit: cell }" />
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of rowsOf(block); track $index) {
                    <tr class="border-t border-slate-800/80 align-top">
                      @for (cell of row; track $index) {
                        <td class="px-3 py-2 text-slate-300">
                          <ng-container *ngTemplateOutlet="segs; context: { $implicit: cell }" />
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @case ('code') {
            <pre class="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs text-slate-300">{{ block.code }}</pre>
          }
        }
      }
    </div>

    <ng-template #segs let-items>
      @for (segment of items; track $index) {
        @if (segment.bold) {
          <strong class="font-semibold text-slate-100">{{ segment.text }}</strong>
        } @else if (segment.code) {
          <code class="rounded bg-slate-800 px-1 py-0.5 font-mono text-[0.85em] text-amber-200">{{ segment.text }}</code>
        } @else if (segment.italic) {
          <em class="italic text-slate-400">{{ segment.text }}</em>
        } @else {
          {{ segment.text }}
        }
      }
    </ng-template>
  `
})
export class RichTextComponent {
  readonly text = input.required<string>();

  readonly blocks = computed<Block[]>(() => parseDocument(this.text()));

  segmentsOf(block: Block): Segment[] {
    return block.segments ?? [];
  }

  itemsOf(block: Block): Segment[][] {
    return block.items ?? [];
  }

  headerOf(block: Block): Segment[][] {
    return block.header ?? [];
  }

  rowsOf(block: Block): Segment[][][] {
    return block.rows ?? [];
  }
}
