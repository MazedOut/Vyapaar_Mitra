// OWNER: Tirth (apps/web). Custom inline SVG marks, theme motifs & empty-state illustrations (semantic tokens only).

export function KhataBookMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="3" width="18" height="22" rx="3" stroke="currentColor" strokeWidth="1.75" />
      <path d="M9 3v22" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
      <path d="M12.5 9.5h6M12.5 13.5h6M12.5 17.5h3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="22.5" cy="21.5" r="3.5" fill="var(--seal-rim)" stroke="var(--surface-solid)" strokeWidth="1.3" />
    </svg>
  );
}

export function PakkaSealMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="17" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2.2" />
      <circle cx="20" cy="20" r="12.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M14 20.5l4 4 8.5-9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function UndoMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M4.5 7.5H12a4.5 4.5 0 110 9H9" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7.5 4.5l-3 3 3 3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function UpiMark({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M3 12L7.5 4l1.5 3.5L13 4l-4.5 8L7 8.5 3 12z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function CashMark({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="4" width="12" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="8" cy="8" r="1.8" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function CardMark({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="3.5" width="12" height="9" rx="1.6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2 6.5h12" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function UdhaarMark({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path d="M3 3h8.5a1.5 1.5 0 011.5 1.5v8.5H4.5A1.5 1.5 0 013 11.5V3z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 6.5h4.5M6 9h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function IndigoCornerMotif({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      className={`ds-corner-ornament pointer-events-none h-14 w-14 ${className}`}
      aria-hidden="true"
    >
      <path d="M4 4h40c-6 14-14 22-26 26C10 34 6 42 4 48V4z" stroke="var(--motif-color)" strokeWidth="1.3" />
      <path d="M10 10c6 2 10 6 12 12-6-2-10-6-12-12z" fill="var(--motif-color)" />
      <circle cx="28" cy="14" r="2.2" fill="var(--motif-color)" />
      <circle cx="14" cy="28" r="2.2" fill="var(--motif-color)" />
    </svg>
  );
}

export function LeafDividerMotif() {
  return (
    <div className="ds-leaf-divider my-2 items-center gap-2 px-4" aria-hidden="true">
      <span className="h-px flex-1" style={{ background: 'var(--line)' }} />
      <svg viewBox="0 0 28 14" className="h-3.5 w-7" fill="none">
        <path d="M14 2C9 2 4 7 2 7s7 5 12 5c5 0 10-5 12-5s-7-5-12-5z" fill="var(--motif-color)" />
        <path d="M4 7h20" stroke="var(--accent-ink)" strokeWidth="0.9" opacity="0.45" />
      </svg>
      <span className="h-px flex-1" style={{ background: 'var(--line)' }} />
    </div>
  );
}

export function EmptyShelfIllustration({ className = 'h-24 w-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" className={className} aria-hidden="true">
      <rect x="14" y="18" width="92" height="62" rx="10" fill="var(--surface-2)" stroke="var(--line)" strokeWidth="1.5" />
      <path d="M14 40h92M14 60h92" stroke="var(--line)" strokeWidth="1.5" />
      <rect x="24" y="24" width="14" height="16" rx="3" fill="var(--surface-solid)" stroke="var(--accent)" strokeWidth="1.3" />
      <rect x="44" y="27" width="18" height="13" rx="3" fill="var(--surface-solid)" stroke="var(--line)" strokeWidth="1.3" />
      <circle cx="80" cy="31" r="7" fill="var(--seal-soft)" stroke="var(--seal-rim)" strokeWidth="1.3" />
      <rect x="28" y="45" width="22" height="15" rx="3" fill="var(--surface-solid)" stroke="var(--line)" strokeWidth="1.3" />
      <rect x="58" y="44" width="14" height="16" rx="3" fill="var(--received-soft)" stroke="var(--received)" strokeWidth="1.2" />
      <path d="M24 70h40" stroke="var(--ink-muted)" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="3 4" opacity="0.6" />
      <circle cx="90" cy="69" r="5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
    </svg>
  );
}

export function EmptyLedgerIllustration({ className = 'h-24 w-28' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" className={className} aria-hidden="true">
      <rect x="24" y="12" width="66" height="72" rx="8" fill="var(--surface-paper)" stroke="var(--line)" strokeWidth="1.5" />
      <path d="M36 12v72" stroke="var(--margin-line)" strokeWidth="1.6" />
      <path d="M44 28h36M44 40h36M44 52h24M44 64h28" stroke="var(--surface-3)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M74 62l22-22 6 6-22 22-8 2 2-8z" fill="var(--seal-soft)" stroke="var(--seal-rim)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="30" cy="30" r="2.2" fill="var(--accent)" opacity="0.7" />
    </svg>
  );
}
