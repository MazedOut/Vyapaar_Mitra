// OWNER: Tirth (apps/web). Initials Avatar primitive with optional dues-vs-credit-limit ring.

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || name.slice(0, 2).toUpperCase();
}

export function Avatar({
  name,
  tone = 'neutral',
  ringRatio,
  size = 44,
}: {
  name: string;
  tone?: 'due' | 'received' | 'neutral';
  ringRatio?: number; // 0..1
  size?: number;
}) {
  const r = size / 2 - 4;
  const circ = 2 * Math.PI * r;
  const ratio = typeof ringRatio === 'number' ? Math.max(0, Math.min(1, ringRatio)) : 0;
  const strokeColor = tone === 'due' ? 'var(--due)' : tone === 'received' ? 'var(--received)' : 'var(--accent)';
  const bg = tone === 'due' ? 'var(--due-soft)' : tone === 'received' ? 'var(--received-soft)' : 'var(--surface-2)';
  const fg = tone === 'due' ? 'var(--due)' : tone === 'received' ? 'var(--received)' : 'var(--ink-muted)';

  return (
    <div className="character relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={size / 2 - 1} fill="none" stroke="var(--ring, var(--accent))" strokeWidth="2" />
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeDasharray={circ}
            strokeDashoffset={circ * (1 - ratio)}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div
        className="absolute inset-[5px] flex items-center justify-center rounded-full text-xs font-semibold"
        style={{ background: bg, color: fg }}
      >
        {initialsOf(name)}
      </div>
    </div>
  );
}
