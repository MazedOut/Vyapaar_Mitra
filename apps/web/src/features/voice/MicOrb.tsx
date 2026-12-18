// OWNER: Tirth. Glass sphere with speech-driven waveform.
import { useEffect, useState } from 'react';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { useApp } from '../../app/Providers';
import type { OrbState } from '../engine/store';

interface MicOrbProps {
  state: OrbState;
  level: number;
  disabled?: boolean;
  size?: number;
  onClick: () => void;
  label: string;
  hint?: string;
}

function buildWavePath(phase: number, amplitude: number): string {
  const cx = 64;
  const cy = 64;
  const baseR = 51;
  const pts = 32;
  let d = '';
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const n =
      Math.sin(a * 5 + phase) * 0.55 +
      Math.sin(a * 9 - phase * 1.4) * 0.3 +
      Math.cos(a * 3 + phase * 0.7) * 0.15;
    const r = baseR + n * amplitude;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + ' Z';
}

export function MicOrb({ state, level, disabled = false, size = 128, onClick, label, hint }: MicOrbProps) {
  const { litePerf } = useApp();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (state !== 'listening' || litePerf || reduced) return;
    let raf = 0;
    const tick = (now: number) => {
      if (!document.hidden) setPhase(now * 0.006);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [state, litePerf, reduced]);

  const waveAmp = state === 'listening' ? 3.5 + level * 6.5 : 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={state === 'listening'}
      title={hint}
      className="orb relative grid shrink-0 place-items-center rounded-full"
      data-state={state}
      style={{ width: size, height: size }}
    >
      <span aria-hidden="true" className="sphere" />
      <svg viewBox="0 0 128 128" className="relative h-full w-full overflow-visible" aria-hidden="true">
        {[49, 57, 64].map((r,i) => <circle key={r} cx="64" cy="64" r={r} className="breath"
          fill="none" stroke="var(--orb-rim)" strokeWidth=".65" style={{ animationDelay: -i + 's' }} />)}
        {/* Listening rings & live waveform */}
        {state === 'listening' && (
          <>
            <circle
              cx="64"
              cy="64"
              r="46"
              fill="none"
              stroke="var(--coral)"
              strokeWidth="1.6"
              className="ds-orb-ring"
              style={{ transformOrigin: '64px 64px' }}
            />
            {!litePerf && (
              <path
                d={buildWavePath(phase, waveAmp)}
                fill="none"
                stroke="var(--orb-rim)"
                strokeWidth="2"
                opacity="0.72"
              />
            )}
          </>
        )}

        {/* Thinking orbiting particles */}
        {state === 'thinking' && !litePerf && !reduced && (
          <g className="ds-orb-orbit" style={{ transformOrigin: '64px 64px' }}>
            <polygon points="64,6 69,14 59,14" fill="var(--accent)" />
            <circle cx="118" cy="64" r="4.5" fill="var(--seal-rim)" />
            <polygon points="64,122 59,114 69,114" fill="var(--received)" />
          </g>
        )}

        <g className={state === 'error' ? 'ds-orb-shake' : undefined} style={{transformOrigin:'center'}}>
          {state === 'success' && !litePerf && !reduced && (
            <circle className="orb-flash" cx="64" cy="64" r="50" fill="none" stroke="var(--on-island)" strokeWidth="7" strokeDasharray="2 14"/>
          )}
          {state === 'success' ? (
            <path
              d="M46 65l12 12 24-26"
              fill="none"
              stroke="var(--on-island)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ds-check-draw"
            />
          ) : state === 'error' ? (
            <path
              d="M54 44l9 18-8 10 11 16"
              fill="none"
              stroke="var(--coral)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <g
              stroke="var(--on-island)"
              strokeWidth="2.8"
              strokeLinecap="round"
              fill="none"
            >
              <rect
                x="55"
                y="41"
                width="18"
                height="29"
                rx="9"
                fill={state === 'listening' ? 'var(--due-soft)' : 'transparent'}
              />
              <path d="M46 63a18 18 0 0036 0" />
              <path d="M64 81v10M54 91h20" />
            </g>
          )}
        </g>
      </svg>
    </button>
  );
}
