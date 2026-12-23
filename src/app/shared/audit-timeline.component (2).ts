import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { actionAccent, actionLabel, actorLabel, formatDateTime, formatRelative } from '../core/format';
import { ApprovalAction } from '../core/models';

/** The approval audit trail, oldest first, as a vertical timeline. */
@Component({
  selector: 'app-audit-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="relative space-y-5">
      @for (entry of entries(); track entry.action.id) {
        <li class="relative pl-7">
          <span class="absolute left-0 top-1.5 flex h-3 w-3 items-center justify-center">
            <span class="h-2.5 w-2.5 rounded-full ring-4 ring-slate-900/80" [class]="entry.accent"></span>
          </span>
          @if (!$last) {
            <span class="absolute left-[5px] top-5 h-[calc(100%+0.5rem)] w-px bg-slate-800"></span>
          }
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <p class="text-sm font-medium text-slate-100">{{ entry.label }}</p>
            <span class="text-xs text-slate-500">Recorded by</span>
            <span class="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-300">{{ entry.actor }}</span>
          </div>
          <p class="mt-1 text-xs text-slate-500" [title]="entry.iso">{{ entry.when }} · {{ entry.relative }}</p>
          @if (entry.action.comment) {
            <p class="mt-2 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 text-[13px] leading-relaxed text-slate-300">
              {{ entry.action.comment }}
            </p>
          }
        </li>
      } @empty {
        <li class="text-sm text-slate-500">No work order updates yet. Submit this work order to begin its history.</li>
      }
    </ol>
  `
})
export class AuditTimelineComponent {
  readonly actions = input.required<ApprovalAction[]>();
  readonly currentUserId = input<string>('');

  readonly entries = computed(() =>
    [...this.actions()]
      .sort((a, b) => new Date(a.occurredAtUtc).getTime() - new Date(b.occurredAtUtc).getTime())
      .map((action) => ({
        action,
        label: actionLabel(action.actionType),
        accent: actionAccent(action.actionType),
        actor: actorLabel(action.actorUserId, this.currentUserId(), action.actorUsername),
        when: formatDateTime(action.occurredAtUtc),
        relative: formatRelative(action.occurredAtUtc),
        iso: action.occurredAtUtc
      }))
  );
}
