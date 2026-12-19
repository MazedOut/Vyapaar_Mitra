// OWNER: Tirth (apps/web). Frosted GlassCard overlay (24px radius, 32px desktop padding, solid fallback).
import type { HTMLAttributes, ReactNode } from 'react';

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  compact?: boolean;
}

export function GlassCard({ children, compact = false, className = '', style, ...rest }: GlassCardProps) {
  return (
    <div
      className={`kj-glass-card ${compact ? 'p-5' : 'p-5 lg:p-8'} ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </div>
  );
}
