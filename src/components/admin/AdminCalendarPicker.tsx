import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { ApiAdminDailyMetric } from '../../types/quiz';
import {
  type AdminDateSelection,
  buildDailyMetricLookup,
  dateKey,
  formatAdminDateLabel,
  isSameDay,
  startOfDay
} from './adminCalendarUtils';

interface AdminCalendarPickerProps {
  value: AdminDateSelection;
  onChange: (next: AdminDateSelection) => void;
  isDark: boolean;
  dailySeries?: ApiAdminDailyMetric[];
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export const AdminCalendarPicker: React.FC<AdminCalendarPickerProps> = ({
  value,
  onChange,
  isDark,
  dailySeries
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState<boolean>(false);
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(value.end.getFullYear(), value.end.getMonth(), 1)
  );
  const [rangeAnchor, setRangeAnchor] = useState<Date | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 120,
    left: 24,
    width: 332
  });

  const today = useMemo(() => startOfDay(new Date()), []);
  const metricLookup = useMemo(() => buildDailyMetricLookup(dailySeries), [dailySeries]);

  const updatePopoverPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = Math.min(344, window.innerWidth - 24);
    const popHeight = 440;
    const openUpward = rect.bottom + popHeight + 12 > window.innerHeight && rect.top > popHeight;
    const top = openUpward
      ? Math.max(12, rect.top - popHeight - 8)
      : Math.min(rect.bottom + 8, Math.max(12, window.innerHeight - popHeight - 12));
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - popWidth - 12));
    setCoords({ top, left, width: popWidth });
  };

  const handleToggleOpen = () => {
    if (!open) {
      setViewMonth(new Date(value.end.getFullYear(), value.end.getMonth(), 1));
      setRangeAnchor(null);
      updatePopoverPosition();
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onViewportChange = () => updatePopoverPosition();

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const cells: { date: Date; inCurrentMonth: boolean }[] = [];
    for (let i = firstWeekday - 1; i >= 0; i--) {
      cells.push({
        date: new Date(year, month - 1, daysInPrevMonth - i),
        inCurrentMonth: false
      });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        date: new Date(year, month, day),
        inCurrentMonth: true
      });
    }
    while (cells.length < 42) {
      const nextDay = cells.length - (firstWeekday + daysInMonth) + 1;
      cells.push({
        date: new Date(year, month + 1, nextDay),
        inCurrentMonth: false
      });
    }
    return cells;
  }, [viewMonth]);

  const applyPreset = (preset: 'today' | '7d' | '14d' | 'month') => {
    const end = startOfDay(new Date());
    let start = end;
    if (preset === '7d') {
      start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
    } else if (preset === '14d') {
      start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 13);
    } else if (preset === 'month') {
      start = new Date(end.getFullYear(), end.getMonth(), 1);
    }
    setRangeAnchor(null);
    setViewMonth(new Date(end.getFullYear(), end.getMonth(), 1));
    onChange({ start, end, preset });
  };

  const handleDayClick = (clickedDate: Date) => {
    const clean = startOfDay(clickedDate);
    if (!rangeAnchor) {
      setRangeAnchor(clean);
      onChange({ start: clean, end: clean, preset: 'custom' });
      return;
    }
    if (isSameDay(rangeAnchor, clean)) {
      setRangeAnchor(null);
      onChange({ start: clean, end: clean, preset: 'custom' });
      return;
    }
    const [start, end] =
      clean.getTime() < rangeAnchor.getTime() ? [clean, rangeAnchor] : [rangeAnchor, clean];
    setRangeAnchor(null);
    onChange({ start, end, preset: 'custom' });
  };

  const selectedSummary = useMemo(() => {
    let revenue = 0;
    let quizzes = 0;
    let users = 0;
    let matchedDays = 0;

    const cursor = new Date(value.start.getTime());
    let guard = 0;
    while (cursor.getTime() <= value.end.getTime() && guard < 62) {
      const item = metricLookup.get(dateKey(cursor));
      if (item) {
        matchedDays += 1;
        revenue += item.revenue_mmk || 0;
        quizzes += item.quizzes_created || 0;
        users += item.users_joined || 0;
      }
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }
    return { revenue, quizzes, users, matchedDays };
  }, [value, metricLookup]);

  const monthTitle = viewMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const startMs = startOfDay(value.start).getTime();
  const endMs = startOfDay(value.end).getTime();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggleOpen}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-all ${
          open
            ? 'border-[#8370F7] bg-[#8370F7]/12 text-[#8370F7] ring-2 ring-[#8370F7]/20'
            : isDark
            ? 'border-[#2A2C3E] bg-[#181A26] text-[#E6E8F4] hover:border-[#8370F7]/70'
            : 'border-[#E6E7F2] bg-white text-[#272A3F] hover:border-[#8370F7]/70'
        }`}
      >
        <CalendarDays size={15} className="shrink-0 text-[#8370F7]" aria-hidden="true" />
        <span className="whitespace-nowrap">{formatAdminDateLabel(value)}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''} ${
            isDark ? 'text-[#969AB3]' : 'text-[#7C8098]'
          }`}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Analytics date calendar"
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`
            }}
            className={`z-[9999] overflow-hidden rounded-3xl border p-4 shadow-[0_24px_60px_rgba(8,10,24,0.42)] backdrop-blur-xl ${
              isDark
                ? 'border-[#31344D] bg-[#171926]/98 text-[#F2F3FA]'
                : 'border-[#E4E5F3] bg-white/98 text-[#1C1E2E]'
            }`}
          >
            {/* Quick Presets */}
            <div className="mb-3.5 grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7d' },
                  { id: '14d', label: '14 days' },
                  { id: 'month', label: 'Month' }
                ] as const
              ).map((item) => {
                const active = value.preset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applyPreset(item.id)}
                    className={`rounded-xl py-1.5 text-[11.5px] font-semibold transition-all ${
                      active
                        ? 'bg-[#8370F7] text-white shadow-[0_4px_12px_rgba(131,112,247,0.36)]'
                        : isDark
                        ? 'bg-[#212436] text-[#B4B7CE] hover:bg-[#2A2E45] hover:text-white'
                        : 'bg-[#F4F3FD] text-[#525670] hover:bg-[#E9E6FC] hover:text-[#1C1E2E]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Month Navigation Header */}
            <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                  )
                }
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? 'border-[#2C2F46] bg-[#1E2132] text-[#C5C8DF] hover:border-[#8370F7] hover:text-white'
                    : 'border-[#E6E7F3] bg-[#FAF9FF] text-[#4E526B] hover:border-[#8370F7] hover:text-[#1C1E2E]'
                }`}
              >
                <ChevronLeft size={15} />
              </button>

              <div className="text-[14px] font-bold tracking-tight">{monthTitle}</div>

              <button
                type="button"
                aria-label="Next month"
                onClick={() =>
                  setViewMonth(
                    (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                  )
                }
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  isDark
                    ? 'border-[#2C2F46] bg-[#1E2132] text-[#C5C8DF] hover:border-[#8370F7] hover:text-white'
                    : 'border-[#E6E7F3] bg-[#FAF9FF] text-[#4E526B] hover:border-[#8370F7] hover:text-[#1C1E2E]'
                }`}
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {/* Weekday Labels */}
            <div className="mb-1.5 grid grid-cols-7 text-center">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className={`py-1 text-[11px] font-semibold uppercase tracking-wider ${
                    isDark ? 'text-[#7F84A1]' : 'text-[#8D91A8]'
                  }`}
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className="grid grid-cols-7 gap-y-1">
              {calendarCells.map(({ date, inCurrentMonth }) => {
                const ms = date.getTime();
                const isStart = ms === startMs;
                const isEnd = ms === endMs;
                const isSelectedEdge = isStart || isEnd;
                const isInRange = ms > startMs && ms < endMs;
                const isToday = isSameDay(date, today);
                const metric = metricLookup.get(dateKey(date));
                const hasActivity = Boolean(
                  metric &&
                    (metric.revenue_mmk > 0 ||
                      metric.quizzes_created > 0 ||
                      metric.users_joined > 0)
                );

                return (
                  <button
                    key={dateKey(date)}
                    type="button"
                    onClick={() => handleDayClick(date)}
                    className={`relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-xl text-[12.5px] transition-all ${
                      isSelectedEdge
                        ? 'bg-gradient-to-br from-[#8E7CFF] to-[#6B58E8] font-bold text-white shadow-[0_5px_14px_rgba(131,112,247,0.42)]'
                        : isInRange
                        ? isDark
                          ? 'bg-[#8370F7]/22 font-semibold text-[#DDD6FE]'
                          : 'bg-[#8370F7]/14 font-semibold text-[#4C3CC7]'
                        : isToday
                        ? isDark
                          ? 'bg-[#23263B] font-bold text-white ring-1 ring-[#8370F7]'
                          : 'bg-[#F2EFFF] font-bold text-[#5E4BD8] ring-1 ring-[#8370F7]'
                        : inCurrentMonth
                        ? isDark
                          ? 'text-[#E3E5F2] hover:bg-[#23263B]'
                          : 'text-[#24273A] hover:bg-[#F3F2FC]'
                        : isDark
                        ? 'text-[#4E526B] hover:bg-[#1E2030]'
                        : 'text-[#C2C5D6] hover:bg-[#F7F7FC]'
                    }`}
                  >
                    <span className="leading-none">{date.getDate()}</span>
                    {hasActivity && (
                      <span
                        aria-hidden="true"
                        className={`mt-1 h-1 w-1 rounded-full ${
                          isSelectedEdge ? 'bg-white' : 'bg-[#22C55E]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Footer: Real DB Activity Summary + Controls */}
            <div
              className={`mt-3.5 rounded-2xl border p-3 ${
                isDark
                  ? 'border-[#272A3F] bg-[#121420]'
                  : 'border-[#ECECF6] bg-[#F8F8FE]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className={isDark ? 'text-[#969AB3]' : 'text-[#6E728A]'}>
                  {rangeAnchor ? 'Pick end date or click Done' : formatAdminDateLabel(value)}
                </span>
                {selectedSummary.matchedDays > 0 && (
                  <span className="font-bold text-[#8370F7]">
                    {selectedSummary.revenue.toLocaleString()} MMK
                  </span>
                )}
              </div>

              {selectedSummary.matchedDays > 0 && (
                <div
                  className={`mt-1 flex items-center gap-3 text-[11px] ${
                    isDark ? 'text-[#A2A6BF]' : 'text-[#6A6E86]'
                  }`}
                >
                  <span>{selectedSummary.quizzes} quizzes</span>
                  <span>·</span>
                  <span>{selectedSummary.users} new users</span>
                </div>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => applyPreset('14d')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    isDark
                      ? 'text-[#A2A6BF] hover:bg-[#22253A] hover:text-white'
                      : 'text-[#646882] hover:bg-[#EAE8FA] hover:text-[#1C1E2E]'
                  }`}
                >
                  <RotateCcw size={11} />
                  <span>Reset 14d</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-[#8370F7] px-4 py-1 text-[11.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#715CEB]"
                >
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default AdminCalendarPicker;
