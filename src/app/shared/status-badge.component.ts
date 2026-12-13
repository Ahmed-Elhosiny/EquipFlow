import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { statusStyle } from '../core/format';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span
      class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium"
      [class]="style().badge"
    >
      <span class="h-1.5 w-1.5 rounded-full" [class]="style().dot"></span>
      {{ style().label }}
    </span>
  `
})
export class StatusBadgeComponent {
  readonly status = input.required<string>();

  readonly style = computed(() => statusStyle(this.status()));
}
