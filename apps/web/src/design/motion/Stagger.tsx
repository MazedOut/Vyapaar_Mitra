// OWNER: Tirth (apps/web). Lightweight stagger wrapper for list entrances.
import type { ReactNode } from 'react';

export function Stagger({
  index,
  stepMs = 28,
  maxDelayMs = 140,
  className = '',
  children,
}: {
  index: number;
  stepMs?: number;
  maxDelayMs?: number;
  className?: string;
  children: ReactNode;
}) {
  const delay = Math.min(maxDelayMs, index * stepMs);
  return (
    <div className={`ds-reveal ${className}`} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
