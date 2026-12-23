import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService, describeError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { formatDateTime } from '../core/format';
import { DocumentSummary, DocumentType, Equipment } from '../core/models';
import { DocumentReaderComponent } from '../shared/document-reader.component';

/**
 * The corpus the AI answers from: what is in it, what kind of document each one is,
 * and which machine it belongs to.
 *
 * A manager can add to it from here, because this is the screen where the gap shows:
 * the upload form used to live only on Ask the manuals, with nothing on this list
 * pointing at it.
 *
 * equipmentId and productionLine are optional because the API does not send them yet;
 * when they are missing the columns say so rather than inventing a machine.
 */
@Component({
  selector: 'app-documents-page',
  standalone: true,
  imports: [DocumentReaderComponent],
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

        <div class="flex items-center gap-2">
          @if (canUpload()) {
            <button type="button" class="btn-primary" (click)="toggleUpload()" [attr.aria-expanded]="uploadOpen()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4">
                <path d="M12 5v14M5 12h14" stroke-linecap="round" />
              </svg>
              {{ uploadOpen() ? 'Close the form' : 'Upload document' }}
            </button>
          }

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
        </div>
      </header>

      @if (canUpload() && uploadOpen()) {
        <section class="panel overflow-hidden">
          <div class="border-b border-slate-800/80 bg-slate-900/60 px-5 py-3">
            <p class="text-sm font-semibold text-slate-100">Upload a document</p>
            <p class="mt-0.5 text-[11px] text-slate-500">
              A PDF or DOCX is chunked and embedded, then it can be cited. The list below reloads once the API has taken
              it.
            </p>
          </div>

          <form class="px-5 py-4" (submit)="upload($event)">
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="sm:col-span-2">
                <label class="label" for="document-file">File</label>
                <input
                  id="document-file"
                  type="file"
                  accept=".pdf,.docx"
                  class="input file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-[12px] file:text-slate-200"
                  (change)="pickFile($event)"
                />
              </div>
              <div>
                <label class="label" for="document-type">Document type</label>
                <select
                  id="document-type"
                  class="input"
                  [value]="uploadType()"
                  (change)="setType(valueOf($event))"
                >
                  @for (type of documentTypes; track type) {
                    <option [value]="type">{{ typeLabel(type) }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="document-source">Source library</label>
                <input
                  id="document-source"
                  class="input"
                  type="text"
                  placeholder="Plant documentation library"
                  [value]="uploadSource()"
                  (input)="uploadSource.set(valueOf($event))"
                />
              </div>
              <div>
                <label class="label" for="document-version">Revision</label>
                <input
                  id="document-version"
                  class="input"
                  type="text"
                  placeholder="3.2"
                  [value]="uploadVersion()"
                  (input)="uploadVersion.set(valueOf($event))"
                />
              </div>
              <div>
                <label class="label" for="document-section">Section</label>
                <input
                  id="document-section"
                  class="input"
                  type="text"
                  placeholder="Maintenance"
                  [value]="uploadSection()"
                  (input)="uploadSection.set(valueOf($event))"
                />
              </div>
              <div>
                <label class="label" for="document-equipment">Machine</label>
                <select
                  id="document-equipment"
                  class="input"
                  [value]="uploadEquipmentId()"
                  (change)="setUploadEquipment(valueOf($event))"
                >
                  <option value="">Not about one machine</option>
                  @for (item of equipment(); track item.id) {
                    <option [value]="item.id">{{ item.name }}{{ item.line ? ' · ' + item.line : '' }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="label" for="document-line">Production line</label>
                <input
                  id="document-line"
                  class="input"
                  type="text"
                  placeholder="Line-1"
                  [value]="uploadProductionLine()"
                  (input)="uploadProductionLine.set(valueOf($event))"
                />
              </div>
            </div>

            <div class="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" class="btn-primary" [disabled]="uploading() || !file()">
                @if (uploading()) {
                  <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-900/40 border-t-slate-900"></span>
                  Uploading and indexing
                } @else {
                  Upload and index
                }
              </button>
              <p class="text-[11px] leading-relaxed text-slate-500">Manager only. PDF and DOCX, text-based files.</p>
            </div>

            @if (uploadError()) {
              <p class="mt-3 text-[12px] text-rose-300" role="alert">{{ uploadError() }}</p>
            }
            @if (uploaded()) {
              <p
                class="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200"
                role="status"
              >
                {{ uploaded() }}
              </p>
            }
          </form>
        </section>
      }

      @if (notice()) {
        <p class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-[13px] text-emerald-200" role="status">
          {{ notice() }}
        </p>
      }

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
                The corpus is empty. A manager uploads the first document from this screen.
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
                    <tr
                      class="cursor-pointer transition hover:bg-slate-900/40"
                      [class]="document.id === addedId() ? 'bg-emerald-500/5' : ''"
                      [class.ring-1]="document.id === openId()"
                      (click)="openDocument(document, $event)"
                      tabindex="0"
                      (keydown.enter)="openDocument(document, $event)"
                    >
                      <td class="px-5 py-3">
                        <p class="font-medium text-slate-200">
                          {{ document.title }}
                          @if (document.id === addedId()) {
                            <span
                              class="ml-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-emerald-200"
                              >just added</span
                            >
                          }
                        </p>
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
          Machine and line come from the document's own metadata, as the API returns it. Where a document carries none,
          both cells read — rather than a guess from the title.
        </p>
      }
    </div>

    <!--
      The reader opens over the list rather than inside it. A long document expanded in a row
      pushed every row below it out of place, so the list stopped being a list. Over the top it
      stays where it was, the row it came from stays marked, and closing puts the cursor back on
      that row.
    -->
    @if (openRow(); as opened) {
      <div
        class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/75 px-4 py-8 backdrop-blur-sm"
        data-document-dialog
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="'Opened document: ' + opened.title"
        (keydown)="onDialogKeydown($event)"
        (click)="closeDetail()"
      >
        <div class="w-full max-w-4xl" (click)="$event.stopPropagation()">
          <div class="mb-2 flex items-center justify-between gap-3">
            <p class="text-[11px] uppercase tracking-wider text-slate-400">The plant documents</p>
            <button type="button" data-dialog-close class="btn-secondary h-8 py-1 text-xs" (click)="closeDetail()">
              Close<span class="ml-1.5 font-mono text-[10px] text-slate-500">Esc</span>
            </button>
          </div>
          <app-document-reader [documentId]="opened.id" (closed)="closeDetail()" (deleted)="onDeleted($event)" />
        </div>
      </div>
    }
  `
})
export class DocumentsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  /** The DOM document, injected because the page's own `document` variables shadow the global. */
  private readonly dom = inject(DOCUMENT);
  private readonly auth = inject(AuthService);

  readonly documents = signal<DocumentSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filter = signal('');

  // The upload form, for a manager: the same fields the API's ingest endpoint takes.
  readonly equipment = signal<Equipment[]>([]);
  readonly uploadOpen = signal(false);
  readonly file = signal<File | null>(null);
  readonly uploadType = signal<DocumentType>('EquipmentManual');
  readonly uploadSource = signal('');
  readonly uploadSection = signal('');
  readonly uploadVersion = signal('');
  readonly uploadEquipmentId = signal('');
  readonly uploadProductionLine = signal('');
  readonly uploading = signal(false);
  readonly uploadError = signal<string | null>(null);
  readonly uploaded = signal<string | null>(null);
  readonly addedId = signal<string | null>(null);

  /** The document a click opens. The reader under the row owns the read itself. */
  readonly openId = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly documentTypes: DocumentType[] = [
    'EquipmentManual',
    'MaintenanceGuide',
    'TroubleshootingGuide',
    'SafetyProcedure',
    'SOP',
    'MaintenanceReport'
  ];

  readonly canUpload = computed(() => this.auth.role() === 'Supervisor');


  readonly rows = computed(() => {
    const needle = this.filter().trim().toLowerCase();
    const sorted = [...this.documents()].sort(
      (first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt)
    );
    if (!needle) {
      return sorted;
    }
    return sorted.filter((document) =>
      [
        document.title,
        document.source,
        document.type,
        document.equipment,
        document.productionLine
      ]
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
    if (this.canUpload()) {
      this.loadEquipment();
    }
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

  private loadEquipment(): void {
    this.api.equipment().subscribe({
      next: (items) => {
        this.equipment.set(items);
        this.applyRequestedMachine(items);
      },
      error: () => this.equipment.set([])
    });
  }

  /**
   * Arriving from the Machines page with ?machine=<tag> opens the upload form with that machine
   * already chosen, so nobody has to pick it a second time.
   */
  private applyRequestedMachine(items: Equipment[]): void {
    const tag = (this.route.snapshot.queryParamMap.get('machine') ?? '').trim().toLowerCase();
    if (!tag || !this.canUpload()) {
      return;
    }
    const match = items.find((item) => item.name.trim().toLowerCase() === tag);
    if (!match) {
      return;
    }
    this.uploadOpen.set(true);
    this.setUploadEquipment(match.id);
    // The options render with the form, so point the select at the machine once they exist.
    setTimeout(() => {
      const select = document.getElementById('document-equipment') as HTMLSelectElement | null;
      if (select) {
        select.value = match.id;
      }
    });
  }

  toggleUpload(): void {
    this.uploadOpen.set(!this.uploadOpen());
    this.uploadError.set(null);
  }

  pickFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files && input.files.length > 0 ? input.files[0] : null);
    this.uploadError.set(null);
    this.uploaded.set(null);
  }

  setType(value: string): void {
    this.uploadType.set(value as DocumentType);
  }

  /** Choosing a machine also fills its line, which the API wants as its own field. */
  setUploadEquipment(id: string): void {
    this.uploadEquipmentId.set(id);
    const machine = this.equipment().find((item) => item.id === id);
    if (machine?.line) {
      this.uploadProductionLine.set(machine.line);
    }
  }

  upload(event: Event): void {
    event.preventDefault();
    const file = this.file();
    if (!file || this.uploading()) {
      this.uploadError.set('Choose a PDF or DOCX file first.');
      return;
    }

    const body = new FormData();
    body.append('file', file, file.name);
    body.append('type', this.uploadType());
    body.append('source', this.uploadSource() || 'Plant documentation library');
    body.append('section', this.uploadSection());
    body.append('version', this.uploadVersion());
    body.append('format', file.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'DOCX');
    if (this.uploadEquipmentId()) {
      body.append('equipmentId', this.uploadEquipmentId());
    }
    if (this.uploadProductionLine().trim()) {
      body.append('productionLine', this.uploadProductionLine().trim());
    }

    this.uploading.set(true);
    this.uploadError.set(null);
    this.uploaded.set(null);
    this.addedId.set(null);

    this.api.ingestDocument(body).subscribe({
      next: (result) => {
        this.uploading.set(false);
        this.addedId.set(result.id);
        this.uploaded.set(`${file.name} is in the corpus. It is marked in the list below.`);
        this.file.set(null);
        this.uploadSource.set('');
        this.uploadSection.set('');
        this.uploadVersion.set('');
        this.uploadEquipmentId.set('');
        this.uploadProductionLine.set('');
        // The list is the proof: reload it rather than trusting the form's own notice.
        this.load();
      },
      error: (error: unknown) => {
        this.uploading.set(false);
        this.uploadError.set(describeError(error));
      }
    });
  }

  /** The document behind the open row, so the dialog can show its title before the read lands. */
  readonly openRow = computed(() => this.rows().find((document) => document.id === this.openId()) ?? null);

  /** Where focus goes when the dialog closes: the row it was opened from. */
  private returnFocusTo: HTMLElement | null = null;

  /** The page's own overflow, put back when the dialog closes. */
  private overflowBeforeOpen = '';

  openDocument(document: DocumentSummary, event?: Event): void {
    this.returnFocusTo = (event?.currentTarget as HTMLElement | null) ?? null;
    this.openId.set(document.id);
    this.notice.set(null);
    // The list must not scroll underneath the dialog, so the page holds still while it is open
    // and is exactly where it was when it closes.
    this.overflowBeforeOpen = this.dom.body.style.overflow;
    this.dom.body.style.overflow = 'hidden';
    // The close control takes focus once the dialog is on screen, which is what makes Escape and
    // Tab behave: the dialog has focus before the first key is pressed.
    setTimeout(() => {
      this.dom.querySelector<HTMLElement>('[data-dialog-close]')?.focus();
    });
  }

  /** Closes the dialog and puts the cursor back on the row it came from. */
  closeDetail(): void {
    if (this.openId() === null) {
      return;
    }

    this.openId.set(null);
    this.dom.body.style.overflow = this.overflowBeforeOpen;
    const back = this.returnFocusTo;
    this.returnFocusTo = null;
    if (back && back.isConnected) {
      setTimeout(() => back.focus());
    }
  }

  /**
   * Escape closes, and Tab stays inside.
   *
   * The dialog holds the reader, its delete confirmation and its Close, so there is no fixed set
   * of controls to trap: the list is read from the dialog each time the key is pressed.
   */
  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeDetail();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const dialog = event.currentTarget as HTMLElement;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => element.offsetParent !== null);

    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.dom.activeElement as HTMLElement | null;

    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /** After a delete the row is gone, so the page closes the dialog and says what happened. */
  onDeleted(document: DocumentSummary): void {
    // The row it came from no longer exists, so nothing is waiting for focus back.
    this.returnFocusTo = null;
    this.closeDetail();
    this.notice.set(`Deleted \u201c${document.title}\u201d. It can no longer be cited.`);
    this.load();
  }

  /** The machine the document is filed under. Null when it is plant-wide, and the cell says so. */
  machineOf(document: DocumentSummary): string {
    return document.equipment || '—';
  }

  typeLabel(type: DocumentType | string): string {
    switch (type) {
      case 'EquipmentManual':
        return 'Equipment manual';
      case 'MaintenanceGuide':
        return 'Maintenance guide';
      case 'TroubleshootingGuide':
        return 'Troubleshooting guide';
      case 'SafetyProcedure':
        return 'Safety procedure';
      case 'SOP':
        return 'SOP';
      case 'MaintenanceReport':
        return 'Maintenance report';
      default:
        return String(type);
    }
  }

  when(iso: string): string {
    return formatDateTime(iso);
  }

  valueOf(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
