import React, { useEffect, useState } from 'react';

const REEL_DIGITS = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9'
];

export interface RollingNumberProps {
  /** Formatted string or number to animate vertically (e.g. "15,700", "$6,222", "96.0%", 48). */
  value: string | number;
  /** Optional delay in milliseconds before the vertical digit roll begins. */
  delayMs?: number;
  /** Base transition duration in milliseconds (default 950ms). */
  durationMs?: number;
  className?: string;
}

/**
 * Vertical-scrolling odometer digit reel.
 * Alternating columns scroll downward and upward before smoothly landing on each target digit,
 * giving KPI figures a lively slot-scroll reveal on page transition and value updates.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  delayMs = 120,
  durationMs = 980,
  className = ''
}) => {
  const [settled, setSettled] = useState<boolean>(false);

  useEffect(() => {
    let rafId = 0;
    const timer = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(() => {
        setSettled(true);
      });
    }, Math.max(16, delayMs));

    return () => {
      window.clearTimeout(timer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [delayMs]);

  const text = typeof value === 'number' ? value.toLocaleString() : String(value);
  const chars = Array.from(text);

  return (
    <span
      className={`inline-flex items-baseline tabular-nums leading-none ${className}`}
      aria-label={text}
    >
      {chars.map((char, idx) => {
        const isDigit = char >= '0' && char <= '9';
        if (!isDigit) {
          return (
            <span key={`sep-${idx}-${char}`} aria-hidden="true" className="inline-block leading-none">
              {char === ' ' ? '\u00A0' : char}
            </span>
          );
        }

        const digit = Number(char);
        const scrollDown = idx % 2 === 0;
        // Start at top (0) or bottom (19) of the 20-item reel, then scroll into target digit
        const startSlot = scrollDown ? 0 : 19;
        const targetSlot = scrollDown ? 10 + digit : digit;
        const activeSlot = settled ? targetSlot : startSlot;
        const digitDuration = durationMs + (idx % 5) * 95;

        return (
          <span
            key={`digit-${idx}`}
            aria-hidden="true"
            className="relative inline-block h-[1.12em] overflow-hidden align-baseline"
          >
            <span
              className="flex flex-col leading-[1.12em] will-change-transform"
              style={{
                transform: `translate3d(0, -${(activeSlot / REEL_DIGITS.length) * 100}%, 0)`,
                transition: `transform ${digitDuration}ms cubic-bezier(0.16, 1, 0.3, 1)`
              }}
            >
              {REEL_DIGITS.map((d, slotIdx) => (
                <span
                  key={slotIdx}
                  className="block h-[1.12em] text-center leading-[1.12em]"
                >
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
};
