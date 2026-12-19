// OWNER: Tirth (apps/web). /welcome S4: sticky serif statement + HighlightPhrase + 4-stage morphing SVG DiagramCard.
import { useMemo, useRef } from 'react';
import { useApp } from '../../app/Providers';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { DiagramCard, FigCaption, HighlightPhrase, TickProgress } from '../../design/primitives/Editorial';
import { useScrollProgress } from './useScrollProgress';

interface Pt {
  x: number;
  y: number;
  r: number;
}

const NODE_COUNT = 14;

function makeLayouts(): Pt[][] {
  // Fig 1: 14 well-spaced scattered notebooks, clear of center Mitra circle (180, 120)
  const fig1: Pt[] = [
    { x: 46, y: 44, r: 0 },
    { x: 112, y: 36, r: 0 },
    { x: 190, y: 34, r: 0 },
    { x: 268, y: 42, r: 0 },
    { x: 320, y: 74, r: 0 },
    { x: 52, y: 108, r: 0 },
    { x: 104, y: 92, r: 0 },
    { x: 262, y: 106, r: 0 },
    { x: 42, y: 176, r: 0 },
    { x: 106, y: 158, r: 0 },
    { x: 156, y: 196, r: 0 },
    { x: 222, y: 192, r: 0 },
    { x: 282, y: 164, r: 0 },
    { x: 324, y: 142, r: 0 },
  ];
  // Fig 2: Pulled into an elliptical orbit ring around center circle
  const fig2: Pt[] = Array.from({ length: NODE_COUNT }, (_, i) => {
    const angle = (i / NODE_COUNT) * Math.PI * 2 - Math.PI / 2;
    return { x: 180 + Math.cos(angle) * 102, y: 120 + Math.sin(angle) * 78, r: 0 };
  });
  // Fig 3: Symmetrical labeled columns framing the center Mitra circle (3+3+2+3+3 = 14)
  const fig3: Pt[] = [
    // Col 0 (customer)
    { x: 54, y: 60, r: 2 },
    { x: 54, y: 110, r: 2 },
    { x: 54, y: 160, r: 2 },
    // Col 1 (supplier)
    { x: 118, y: 60, r: 2 },
    { x: 118, y: 110, r: 2 },
    { x: 118, y: 160, r: 2 },
    // Center top & bottom
    { x: 180, y: 46, r: 2 },
    { x: 180, y: 194, r: 2 },
    // Col 2 (UPI)
    { x: 242, y: 60, r: 2 },
    { x: 242, y: 110, r: 2 },
    { x: 242, y: 160, r: 2 },
    // Col 3 (stock)
    { x: 306, y: 60, r: 2 },
    { x: 306, y: 110, r: 2 },
    { x: 306, y: 160, r: 2 },
  ];
  // Fig 4: Concentric hex rings around center circle (inner 6 r=56, outer 8 rx=110 ry=84)
  const fig4: Pt[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    fig4.push({ x: 180 + Math.cos(a) * 58, y: 120 + Math.sin(a) * 52, r: 9 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
    fig4.push({ x: 180 + Math.cos(a) * 114, y: 120 + Math.sin(a) * 86, r: 9 });
  }
  return [fig1, fig2, fig3, fig4];
}

function ease(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function DiagramSvg({
  layouts,
  progress,
  labels,
}: {
  layouts: Pt[][];
  progress: number;
  labels: string[];
}) {
  const scaled = Math.max(0, Math.min(3, progress * 3));
  const seg = Math.min(2, Math.floor(scaled));
  const localT = ease(scaled - seg);
  const from = layouts[seg];
  const to = layouts[seg + 1];
  const showLabels = progress >= 0.52 && progress <= 0.86;

  const fig4Points = layouts[3];

  return (
    <svg viewBox="0 0 360 240" className="h-auto w-full" aria-hidden="true">
      {/* Subtle connecting orbit ellipse for Fig 2 */}
      <ellipse
        cx="180"
        cy="120"
        rx="102"
        ry="78"
        fill="none"
        stroke="var(--hairline)"
        strokeDasharray="4 4"
        opacity={progress > 0.18 && progress < 0.56 ? 0.95 : 0}
        style={{ transition: 'opacity 320ms ease' }}
      />

      {/* Delicate radial lattice spokes for Fig 4 */}
      <g
        stroke="var(--hairline)"
        strokeWidth="1"
        opacity={progress > 0.72 ? 0.9 : 0}
        style={{ transition: 'opacity 360ms ease' }}
      >
        {fig4Points.slice(0, 6).map((pt, i) => (
          <line key={`s-${i}`} x1="180" y1="120" x2={pt.x} y2={pt.y} />
        ))}
        <ellipse cx="180" cy="120" rx="114" ry="86" fill="none" strokeDasharray="3 5" />
      </g>

      {/* Morphing squares -> circles */}
      {from.map((pt, i) => {
        const next = to[i];
        const x = pt.x + (next.x - pt.x) * localT;
        const y = pt.y + (next.y - pt.y) * localT;
        const r = pt.r + (next.r - pt.r) * localT;
        const tiltDeg = Math.sin(localT * Math.PI) * (i % 2 === 0 ? 12 : -12);
        return (
          <rect
            key={i}
            x={x - 8}
            y={y - 8}
            width="16"
            height="16"
            rx={r}
            fill={i % 4 === 0 ? 'var(--accent-soft)' : 'var(--wash)'}
            stroke={i % 4 === 0 ? 'var(--accent-border)' : 'var(--outline-strong)'}
            strokeWidth="1.25"
            opacity="0.92"
            transform={`rotate(${tiltDeg.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`}
          />
        );
      })}

      {/* Center Mitra circle */}
      <circle
        cx="180"
        cy="120"
        r={progress > 0.65 ? 24 : 20}
        fill="var(--dark-fill)"
        style={{ transition: 'r 320ms ease' }}
      />
      <path
        d="M174 114h12v12h-12z"
        fill="none"
        stroke="var(--dark-on-fill)"
        strokeWidth="1.5"
        opacity="0.9"
      />

      {/* Fig. 3 role labels */}
      {showLabels && (
        <g fontSize="10" fill="var(--text-muted)" fontWeight="500" textAnchor="middle">
          <text x="54" y="218">{labels[0]}</text>
          <text x="118" y="218">{labels[1]}</text>
          <text x="242" y="218">{labels[2]}</text>
          <text x="306" y="218">{labels[3]}</text>
        </g>
      )}
    </svg>
  );
}

export function StatementFigures({ scrollRoot }: { scrollRoot: HTMLElement | null }) {
  const { strings: s } = useApp();
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const progress = useScrollProgress(sectionRef, scrollRoot);
  const layouts = useMemo(makeLayouts, []);
  const captions = [s.fig1Caption, s.fig2Caption, s.fig3Caption, s.fig4Caption];
  const labels = [s.figLabelCustomer, s.figLabelSupplier, s.figLabelUpi, s.figLabelStock];

  if (reduced) {
    return (
      <section className="mx-auto max-w-5xl space-y-8 px-5 py-16 sm:px-8">
        <h2 className="kj-serif max-w-2xl" style={{ fontSize: 'var(--heading)' }}>
          {s.storyStatementBefore}
          <HighlightPhrase>{s.storyStatementHighlight}</HighlightPhrase>
          {s.storyStatementAfter}
        </h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {captions.map((cap, idx) => (
            <figure key={cap}>
              <DiagramCard>
                <DiagramSvg layouts={layouts} progress={idx / 3} labels={labels} />
              </DiagramCard>
              <FigCaption num={idx + 1} text={cap} />
            </figure>
          ))}
        </div>
      </section>
    );
  }

  const figIdx = Math.min(3, Math.floor(Math.max(0, Math.min(0.999, progress)) * 4));

  return (
    <section
      ref={sectionRef}
      id="story-figures"
      className="relative"
      style={{ height: '320dvh' }}
    >
      <div className="sticky top-0 flex h-[100dvh] items-center px-5 sm:px-8 lg:px-14">
        <div className="mx-auto grid w-full max-w-5xl items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="space-y-6">
            <h2 className="kj-serif" style={{ fontSize: 'var(--heading)' }}>
              {s.storyStatementBefore}
              <HighlightPhrase>{s.storyStatementHighlight}</HighlightPhrase>
              {s.storyStatementAfter}
            </h2>
            <TickProgress count={4} progress={progress} />
          </div>

          <figure>
            <DiagramCard>
              <DiagramSvg layouts={layouts} progress={progress} labels={labels} />
            </DiagramCard>
            <FigCaption num={figIdx + 1} text={captions[figIdx]} />
          </figure>
        </div>
      </div>
    </section>
  );
}
