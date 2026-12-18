// OWNER: Tirth (apps/web). Theme-tinted MicOrb (ice sphere, midnight moon, saffron sun, green leaf) with waveform ring.
import { useEffect, useState } from 'react';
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
  const baseR = 45;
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
  const { theme, litePerf } = useApp();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (state !== 'listening' || litePerf || document.hidden) return;
    let raf = 0;
    const tick = (now: number) => {
      if (document.hidden) return;
      setPhase(now * 0.006);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [state, litePerf]);

  const activeStroke =
    state === 'listening' || state === 'error'
      ? 'var(--due)'
      : state === 'success'
        ? 'var(--received)'
        : 'var(--orb-rim)';

  const waveAmp = state === 'listening' ? 3.5 + level * 6.5 : 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={state === 'listening'}
      title={hint}
      className="group relative flex shrink-0 items-center justify-center rounded-full p-0 transition-transform duration-150 hover:scale-[1.03] active:scale-[0.95] disabled:opacity-50"
      style={{
        width: size,
        height: size,
        filter: litePerf ? undefined : `drop-shadow(var(--shadow-orb))`,
      }}
    >
      <svg viewBox="0 0 128 128" className="h-full w-full overflow-visible" aria-hidden="true">
        <defs>
          <radialGradient id="ds-orb-grad" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="var(--orb-core)" />
            <stop offset="50%" stopColor="var(--orb-mid)" />
            <stop offset="100%" stopColor="var(--orb-edge)" />
          </radialGradient>
        </defs>

        {/* Listening rings & live waveform */}
        {state === 'listening' && (
          <>
            <circle
              cx="64"
              cy="64"
              r="46"
              fill="none"
              stroke="var(--due)"
              strokeWidth="1.6"
              className="ds-orb-ring"
              style={{ transformOrigin: '64px 64px' }}
            />
            {!litePerf && (
              <path
                d={buildWavePath(phase, waveAmp)}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                opacity="0.72"
              />
            )}
          </>
        )}

        {/* Thinking orbiting particles */}
        {state === 'thinking' && (
          <g className="ds-orb-orbit" style={{ transformOrigin: '64px 64px' }}>
            <polygon points="64,6 69,14 59,14" fill="var(--accent)" />
            <circle cx="118" cy="64" r="4.5" fill="var(--seal-rim)" />
            <polygon points="64,122 59,114 69,114" fill="var(--received)" />
          </g>
        )}

        {/* Kesar saffron sun rays */}
        {theme === 'kesar' && state !== 'error' && (
          <g stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" opacity="0.45">
            <line x1="64" y1="8" x2="64" y2="16" />
            <line x1="64" y1="112" x2="64" y2="120" />
            <line x1="8" y1="64" x2="16" y2="64" />
            <line x1="112" y1="64" x2="120" y2="64" />
            <line x1="25" y1="25" x2="31" y2="31" />
            <line x1="97" y1="97" x2="103" y2="103" />
            <line x1="103" y1="25" x2="97" y2="31" />
            <line x1="31" y1="97" x2="25" y2="103" />
          </g>
        )}

        {/* Main sphere */}
        <g
          className={
            state === 'idle' ? 'ds-orb-idle' : state === 'error' ? 'ds-orb-shake' : undefined
          }
          style={{ transformOrigin: '64px 64px' }}
        >
          <circle
            cx="64"
            cy="64"
            r="42"
            fill="url(#ds-orb-grad)"
            stroke={activeStroke}
            strokeWidth="2.4"
          />

          {/* Theme character mark */}
          {theme === 'midnight' && (
            <path
              d="M78 34a18 18 0 1011 31 15 15 0 11-11-31z"
              fill="var(--orb-highlight)"
              opacity="0.32"
            />
          )}
          {theme === 'mandi' && (
            <path
              d="M64 25c10 2 18 10 18 20-10-2-18-10-18-20z"
              fill="var(--received)"
              opacity="0.22"
            />
          )}

          {/* Glass specular highlight */}
          <ellipse
            cx="50"
            cy="44"
            rx="15"
            ry="8"
            fill="var(--orb-highlight)"
            transform="rotate(-24 50 44)"
          />

          {/* Center glyph */}
          {state === 'success' ? (
            <path
              d="M46 65l12 12 24-26"
              fill="none"
              stroke="var(--received)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ds-check-draw"
            />
          ) : state === 'error' ? (
            <path
              d="M54 44l9 18-8 10 11 16"
              fill="none"
              stroke="var(--due)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <g
              stroke={state === 'listening' ? 'var(--due)' : 'var(--ink)'}
              strokeWidth="3.6"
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
