// OWNER: Tirth (apps/web). /welcome S1: full-bleed painted hero with scroll + pointer 3D parallax & frosted GlassCard.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { ProceduralHeroScene } from '../../design/art/ProceduralScene';
import { GlassCard } from '../../design/glass';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { sceneByHour } from './sceneByHour';
import { useScrollProgress } from './useScrollProgress';

export function StoryHero({
  scrollRoot,
  onJumpToNext,
}: {
  scrollRoot: HTMLElement | null;
  onJumpToNext: () => void;
}) {
  const { strings: s, litePerf } = useApp();
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const progress = useScrollProgress(sectionRef, scrollRoot);
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const scene = sceneByHour();

  useEffect(() => {
    if (reduced || litePerf) return;
    const isFine = window.matchMedia?.('(pointer: fine)').matches;
    if (!isFine) {
      // Non-iOS DeviceOrientation gentle tilt (skip when permission API exists, i.e., iOS 13+)
      const dev = DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: unknown };
      if (typeof window.DeviceOrientationEvent !== 'undefined' && typeof dev.requestPermission !== 'function') {
        const onOrient = (ev: DeviceOrientationEvent) => {
          const rx = Math.max(-2.5, Math.min(2.5, ((ev.beta ?? 0) - 45) * 0.06));
          const ry = Math.max(-2.5, Math.min(2.5, (ev.gamma ?? 0) * 0.08));
          setTilt({ rx, ry });
        };
        window.addEventListener('deviceorientation', onOrient, { passive: true });
        return () => window.removeEventListener('deviceorientation', onOrient);
      }
      return;
    }

    const onMove = (ev: PointerEvent) => {
      const nx = ev.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = ev.clientY / Math.max(1, window.innerHeight) - 0.5;
      setTilt({ rx: -ny * 3, ry: nx * 3 });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduced, litePerf]);

  const p = reduced ? 0 : progress;
  const scale = 1 + p * 0.08;
  const liftY = -p * 48;
  const cardOpacity = Math.max(0, 1 - p * 1.65);

  return (
    <section
      ref={sectionRef}
      id="story-hero"
      className="relative"
      style={{ height: reduced ? '100dvh' : '155dvh' }}
    >
      <div
        className="sticky top-0 h-[100dvh] w-full overflow-hidden"
        style={{ perspective: '1000px' }}
      >
        {/* Parallax illustrated lane layer */}
        <div
          className="absolute inset-[-4%] will-change-transform"
          style={{
            transform: litePerf
              ? undefined
              : `translate3d(0, ${(p * -36).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
            transformStyle: 'preserve-3d',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {!imgFailed ? (
            <img
              src={scene.src}
              alt=""
              width={1600}
              height={900}
              decoding="async"
              fetchPriority="high"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <ProceduralHeroScene mood={scene.mood} />
          )}
        </div>

        {/* Time-of-day atmospheric tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `linear-gradient(to bottom, rgba(18, 18, 26, ${(scene.overlayOpacity * 0.5).toFixed(2)}) 0%, rgba(18, 18, 26, ${scene.overlayOpacity.toFixed(2)}) 58%, var(--canvas) 100%)`,
          }}
        />

        {/* Bottom-left frosted GlassCard overlay */}
        <div
          className="relative z-10 flex h-full items-end px-4 pb-24 sm:px-8 lg:px-14 lg:pb-16"
          style={{
            transform: `translate3d(0, ${liftY.toFixed(1)}px, 24px)`,
            opacity: cardOpacity,
          }}
        >
          <GlassCard className="w-full max-w-xl">
            <h1
              className="kj-serif"
              style={{ fontSize: 'var(--display)' }}
            >
              {s.storyHeroTitle}
            </h1>
            <p
              className="mt-3 max-w-prose text-[length:var(--body)]"
              style={{ color: 'var(--text-body)' }}
            >
              {s.storyHeroSub}
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={onJumpToNext}
                className="kj-btn-primary"
              >
                <span>{s.storyHeroCta}</span>
                <span className="kj-btn-arrow" aria-hidden="true">
                  <ArrowDown className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </button>
            </div>
          </GlassCard>
        </div>
      </div>
    </section>
  );
}
