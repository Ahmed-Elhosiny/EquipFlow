import { ApprovalActionType, WorkOrderStatus } from './models';

export function shortId(id: string | null | undefined, length = 8): string {
  if (!id) {
    return '—';
  }

  return id.replace(/-/g, '').slice(0, length);
}

/**
 * The name to print for the account behind an action.
 *
 * The API sends the username with the row, because the id on its own says nothing to a reader.
 * "Plant team member" used to stand in for anyone who was not the reader, which reads as a real
 * person's name and hides that the screen does not know who acted. When the API sends no name the
 * account no longer resolves, and the label says that instead of inventing somebody.
 */
export function actorLabel(
  userId: string | null | undefined,
  currentUserId?: string,
  username?: string | null
): string {
  if (!userId) {
    return '—';
  }

  if (currentUserId && currentUserId.toLowerCase() === userId.toLowerCase()) {
    return 'you';
  }

  const name = username?.trim();
  return name && name.length > 0 ? name : 'a former account';
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(date);
}

export function formatRelative(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }

  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) {
    return '';
  }

  const seconds = Math.round((then - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
    ['year', Number.POSITIVE_INFINITY]
  ];

  let value = seconds;
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  for (const [unit, size] of units) {
    if (Math.abs(value) < size) {
      return formatter.format(Math.round(value), unit);
    }
    value = value / size;
  }

  return formatter.format(Math.round(value), 'year');
}

/**
 * Reads an amount the way a person types one.
 *
 * A number input silently drops "0,01", which is how a comma decimal is typed on an Arabic
 * or European keyboard, and the field then submits nothing. The comma is read as the decimal
 * separator it is.
 */
export function parseAmountInput(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : Number.NaN;
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }

  // A real run costs a fraction of a cent, and the ledger records it. Rounding it to a phrase
  // ("less than $0.01") hid the number and made the governor look decorative, so anything
  // under a dollar keeps four decimals.
  // A whole number of cents keeps two decimals; anything with a sub-cent remainder keeps
  // four, so $4.9991 left does not print as $5.00.
  const cents = value * 100;
  const digits = Math.abs(cents - Math.round(cents)) < 1e-6 ? 2 : 4;

  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '—';
  }

  return value.toFixed(3);
}

export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${Math.round(ms)} ms`;
  }

  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)} s`;
  }

  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export interface StatusStyle {
  label: string;
  badge: string;
  dot: string;
}

export function statusStyle(status: WorkOrderStatus | string | null | undefined): StatusStyle {
  switch (status) {
    case 'Draft':
      return { label: 'Draft', badge: 'border-slate-600/60 bg-slate-800/60 text-slate-300', dot: 'bg-slate-400' };
    case 'PendingApproval':
      return { label: 'Pending approval', badge: 'border-sky-500/40 bg-sky-500/10 text-sky-200', dot: 'bg-sky-400' };
    case 'Pending':
      return { label: 'Waiting for approval', badge: 'border-sky-500/40 bg-sky-500/10 text-sky-200', dot: 'bg-sky-400' };
    case 'Approved':
      return { label: 'Approved', badge: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200', dot: 'bg-emerald-400' };
    case 'Rejected':
      return { label: 'Rejected', badge: 'border-rose-500/40 bg-rose-500/10 text-rose-200', dot: 'bg-rose-400' };
    case 'Dispatched':
      return { label: 'Dispatched', badge: 'border-amber-400/40 bg-amber-400/10 text-amber-200', dot: 'bg-amber-400' };
    case 'Cancelled':
      return { label: 'Cancelled', badge: 'border-slate-600/60 bg-slate-800/60 text-slate-400', dot: 'bg-slate-500' };
    default:
      return { label: 'Needs review', badge: 'border-slate-600/60 bg-slate-800/60 text-slate-300', dot: 'bg-slate-400' };
  }
}

export function actionLabel(action: ApprovalActionType | string): string {
  switch (action) {
    case 'Submitted':
      return 'Submitted for approval';
    case 'Approved':
      return 'Approved';
    case 'Rejected':
      return 'Rejected';
    case 'EditedAndApproved':
      return 'Edited and approved';
    case 'Dispatched':
      return 'Dispatched to the floor';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return 'Work updated';
  }
}

export function actionAccent(action: ApprovalActionType | string): string {
  switch (action) {
    case 'Approved':
    case 'EditedAndApproved':
      return 'bg-emerald-400';
    case 'Rejected':
      return 'bg-rose-400';
    case 'Dispatched':
      return 'bg-amber-400';
    case 'Submitted':
      return 'bg-sky-400';
    default:
      return 'bg-slate-500';
  }
}

export function priorityStyle(priority: string | null | undefined): string {
  switch ((priority ?? '').toLowerCase()) {
    case 'critical':
    case 'high':
    case 'urgent':
      return 'border-rose-500/40 bg-rose-500/10 text-rose-200';
    case 'medium':
    case 'normal':
      return 'border-amber-400/40 bg-amber-400/10 text-amber-200';
    case 'low':
      return 'border-slate-600/60 bg-slate-800/60 text-slate-300';
    default:
      return 'border-slate-600/60 bg-slate-800/60 text-slate-300';
  }
}
