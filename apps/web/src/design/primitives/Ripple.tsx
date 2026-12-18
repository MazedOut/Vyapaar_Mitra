// OWNER: Tirth (apps/web). Press Ripple primitive (GPU transform/opacity).
import { useState, type ReactNode } from 'react';

export function Ripple({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const [burst, setBurst] = useState<{ x: number; y: number; k: number } | null>(null);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      onPointerDown={(ev) => {
        const rect = ev.currentTarget.getBoundingClientRect();
        setBurst({ x: ev.clientX - rect.left, y: ev.clientY - rect.top, k: Date.now() });
      }}
    >
      {children}
      {burst && (
        <span
          key={burst.k}
          aria-hidden="true"
          className="pointer-events-none absolute h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: burst.x,
            top: burst.y,
            background: 'var(--accent)',
            animation: 'ds-ripple 480ms var(--ease-out) forwards',
          }}
        />
      )}
    </div>
  );
}
