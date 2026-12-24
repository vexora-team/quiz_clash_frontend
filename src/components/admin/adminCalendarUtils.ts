import type { ApiAdminDailyMetric } from '../../types/quiz';

export interface AdminDateSelection {
  start: Date;
  end: Date;
  preset: 'today' | '7d' | '14d' | 'month' | 'custom';
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatAdminDateLabel(sel: AdminDateSelection): string {
  const fmtShort = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fmtFull = (d: Date) =>
    d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  if (isSameDay(sel.start, sel.end)) {
    return fmtFull(sel.start);
  }
  if (sel.start.getFullYear() === sel.end.getFullYear()) {
    return `${fmtShort(sel.start)} – ${fmtFull(sel.end)}`;
  }
  return `${fmtFull(sel.start)} – ${fmtFull(sel.end)}`;
}

/**
 * Map backend daily_series labels like "23 Dec" (last 14 days ending today)
 * to concrete YYYY-MM-DD keys so the calendar can show live activity dots & summaries.
 */
export function buildDailyMetricLookup(
  dailySeries: ApiAdminDailyMetric[] | undefined
): Map<string, ApiAdminDailyMetric> {
  const map = new Map<string, ApiAdminDailyMetric>();
  if (!dailySeries || dailySeries.length === 0) return map;

  const today = startOfDay(new Date());
  const total = dailySeries.length;
  dailySeries.forEach((item, idx) => {
    const offsetDays = total - 1 - idx;
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offsetDays);
    map.set(dateKey(d), item);
  });
  return map;
}
