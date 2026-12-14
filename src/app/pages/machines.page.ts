import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { Equipment } from '../core/models';

@Component({
  selector: 'app-machines-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <header>
        <p class="eyebrow">Plant equipment</p>
        <h1 class="page-title mt-1">Machines</h1>
        <p class="page-sub max-w-2xl">Find a machine to see its maintenance history and open work.</p>
      </header>

      <section class="panel panel-pad">
        <label class="label" for="machine-search">Search machines</label>
        <input
          id="machine-search"
          type="search"
          class="input"
          placeholder="Search by name or asset number"
          [value]="search()"
          (input)="search.set(valueOf($event))"
        />
      </section>

      @if (loading()) {
        <div class="space-y-3" role="status" aria-busy="true" aria-label="Loading machines">
          @for (placeholder of [1, 2, 3]; track placeholder) {
            <div class="panel panel-pad">
              <div class="skeleton h-4 w-1/3"></div>
              <div class="skeleton mt-3 h-3 w-2/3"></div>
            </div>
          }
        </div>
      } @else if (error()) {
        <div class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {{ error() }}
        </div>
      } @else if (machines().length === 0) {
        <div class="panel flex flex-col items-center justify-center px-6 py-16 text-center" role="status">
          <p class="text-sm font-medium text-slate-200">No machines listed yet</p>
          <p class="mt-1 max-w-md text-[13px] leading-relaxed text-slate-500">
            No machines listed yet. Machines appear here once they are added to the plant list.
          </p>
        </div>
      } @else if (filteredMachines().length === 0) {
        <div class="panel px-5 py-8 text-center text-[13px] text-slate-500" role="status">
          No machines match your search.
        </div>
      } @else {
        <ul class="space-y-3">
          @for (machine of filteredMachines(); track machine.id) {
            <li>
              <a
                [routerLink]="['/machines', machine.id]"
                class="panel group block px-5 py-4 transition hover:border-slate-700 hover:bg-slate-900/70"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="truncate text-[15px] font-medium text-slate-100">{{ machine.name }}</p>
                    <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span class="font-mono">{{ machine.serialNumber || 'Asset number not listed' }}</span>
                      <span>{{ machine.line || 'Line not listed' }}</span>
                    </div>
                  </div>
                  <span class="text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true">→</span>
                </div>
              </a>
            </li>
          }
        </ul>
      }
    </div>
  `
})
export class MachinesPage implements OnInit {
  private readonly api = inject(ApiService);

  readonly machines = signal<Equipment[]>([]);
  readonly search = signal('');
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly filteredMachines = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    if (!query) {
      return this.machines();
    }

    return this.machines().filter((machine) =>
      `${machine.name} ${machine.serialNumber ?? ''}`.toLocaleLowerCase().includes(query)
    );
  });

  ngOnInit(): void {
    this.api.equipment().subscribe({
      next: (machines) => {
        this.machines.set(machines);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(describeError(error));
      }
    });
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
