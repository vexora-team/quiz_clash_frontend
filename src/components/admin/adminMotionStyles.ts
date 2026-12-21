import type React from 'react';

export interface PopMotionOptions {
  baseMs?: number;
  stepMs?: number;
}

/**
 * Generates CSS custom properties for a one-time staggered soft top-down drop-in entrance.
 */
export function adminPopStyle(
  index: number,
  options: PopMotionOptions = {}
): React.CSSProperties {
  const baseMs = options.baseMs ?? 45;
  const stepMs = options.stepMs ?? 85;
  const delayMs = baseMs + index * stepMs;

  return {
    '--admin-delay': `${delayMs}ms`
  } as React.CSSProperties;
}
