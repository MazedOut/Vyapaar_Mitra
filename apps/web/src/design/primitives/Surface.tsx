// OWNER: Tirth (apps/web). Surface primitive (frost, solid, paper, elevated) — semantic tokens only.
import type { HTMLAttributes, ReactNode } from 'react';

export type SurfaceVariant = 'frost' | 'solid' | 'paper' | 'elevated';

interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
  radius?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
}

const radiusVar = {
  sm: 'var(--radius-sm)',
  md: 'var(--radius-md)',
  lg: 'var(--radius-lg)',
  xl: 'var(--radius-xl)',
} as const;

export function Surface({
  variant = 'frost',
  radius = 'lg',
  className = '',
  style,
  children,
  ...rest
}: SurfaceProps) {
  return (
    <div
      className={`ds-surface-${variant} ${className}`}
      style={{ borderRadius: radiusVar[radius], ...style }}
      {...rest}
    >
      {children}
    </div>
  );
}
