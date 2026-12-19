// OWNER: Tirth (apps/web). Reusable Khata Journal editorial devices (HighlightPhrase, TickProgress, FigCaption, DiagramCard, TypewriterLine, PaintedBand, InsetIllustratedCard).
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../../app/Providers';
import { ProceduralFlowerBand } from '../art/ProceduralScene';
import { useReducedMotion } from '../motion/useReducedMotion';

export function HighlightPhrase({ children }: { children: ReactNode }) {
  return <span className="kj-highlight">{children}</span>;
}

export function TickProgress({ count = 4, progress = 0 }: { count?: number; progress?: number }) {
  const activeIdx = Math.min(count - 1, Math.floor(Math.max(0, Math.min(0.999, progress)) * count));
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="block h-1 transition-[width,background-color] duration-300"
          style={{
            width: i === activeIdx ? 22 : 8,
            borderRadius: 999,
            background: i <= activeIdx ? 'var(--text)' : 'var(--hairline)',
          }}
        />
      ))}
    </div>
  );
}

export function FigCaption({ num, text }: { num: number; text: string }) {
  return (
    <figcaption
      className="mt-2.5 flex items-baseline gap-2.5 text-xs"
      style={{ color: 'var(--text-muted)' }}
    >
      <span className="font-mono font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
        Fig. {num}
      </span>
      <span>{text}</span>
    </figcaption>
  );
}

export function DiagramCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative rounded-[var(--radius-lg)] border p-5 ${className}`}
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--hairline)',
        boxShadow: 'var(--shadow-diagram)',
      }}
    >
      {/* Subtle print-journal corner registration marks */}
      <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 h-2 w-2 border-l border-t opacity-45" style={{ borderColor: 'var(--outline-strong)' }} />
      <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 h-2 w-2 border-r border-t opacity-45" style={{ borderColor: 'var(--outline-strong)' }} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-2 w-2 border-b border-l opacity-45" style={{ borderColor: 'var(--outline-strong)' }} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-2 w-2 border-b border-r opacity-45" style={{ borderColor: 'var(--outline-strong)' }} />
      {children}
    </div>
  );
}

export function TypewriterLine({ phrases }: { phrases: string[] }) {
  const reduced = useReducedMotion();
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const current = phrases[idx % Math.max(1, phrases.length)] ?? '';

  useEffect(() => {
    if (reduced || !current) return;
    let timer = 0;
    const step = () => {
      if (document.hidden) {
        timer = window.setTimeout(step, 500);
        return;
      }
      if (!deleting && shown < current.length) {
        setShown((n) => n + 1);
      } else if (!deleting && shown >= current.length) {
        timer = window.setTimeout(() => setDeleting(true), 1650);
        return;
      } else if (deleting && shown > 0) {
        setShown((n) => n - 1);
      } else {
        setDeleting(false);
        setIdx((i) => (i + 1) % phrases.length);
      }
    };
    timer = window.setTimeout(step, deleting ? 28 : 56);
    return () => window.clearTimeout(timer);
  }, [shown, deleting, current, phrases.length, reduced]);

  const text = reduced ? current : current.slice(0, shown);
  return (
    <p className="kj-serif min-h-[1.8em] text-lg lg:text-2xl" style={{ color: 'var(--vivid-ink)' }}>
      <span>{text}</span>
      {!reduced && <span className="kj-caret" aria-hidden="true" />}
    </p>
  );
}

export function PaintedBand({ className = '' }: { className?: string }) {
  const { litePerf, theme } = useApp();
  const [imgFailed, setImgFailed] = useState(false);
  if (litePerf) return null;

  // Use procedural transparent stems in Night mode so no opaque cream strip ever appears on dark ink.
  const usePhoto = !imgFailed && theme === 'parchment';
  const mask =
    'linear-gradient(to bottom, transparent 0%, black 42%, black 92%, transparent 100%)';

  return (
    <div
      className={`pointer-events-none relative h-24 w-full shrink-0 overflow-hidden sm:h-28 ${className}`}
      aria-hidden="true"
    >
      {usePhoto ? (
        <img
          src="/art/band-flowers.jpg"
          alt=""
          loading="lazy"
          decoding="async"
          width={1600}
          height={240}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-bottom opacity-90 mix-blend-multiply"
          style={{
            maskImage: mask,
            WebkitMaskImage: mask,
          }}
        />
      ) : (
        <div
          className="h-full w-full opacity-75"
          style={{ maskImage: mask, WebkitMaskImage: mask }}
        >
          <ProceduralFlowerBand />
        </div>
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to right, var(--canvas) 0%, transparent 10%, transparent 90%, var(--canvas) 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to bottom, transparent 52%, var(--canvas) 100%)',
        }}
      />
    </div>
  );
}

export function InsetIllustratedCard({
  progress,
  children,
  className = '',
}: {
  progress: number;
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const p = reduced ? 1 : Math.max(0, Math.min(1, progress * 1.4));
  const topBottom = ((1 - p) * 8).toFixed(2);
  const leftRight = ((1 - p) * 4).toFixed(2);
  const rad = (24 + (1 - p) * 8).toFixed(1);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{
        clipPath: `inset(${topBottom}% ${leftRight}% round ${rad}px)`,
        borderRadius: `${rad}px`,
        background: 'var(--vivid-surface)',
      }}
    >
      {children}
    </div>
  );
}
