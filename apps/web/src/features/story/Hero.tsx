// OWNER: Tirth (apps/web). /welcome painted lane and scroll-linked frosted GlassCard.
import { useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { AnimatedEnvironment } from '../../design/art/AnimatedEnvironment';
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
  const { strings: s } = useApp();
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const progress = useScrollProgress(sectionRef, scrollRoot);
  const [imgFailed, setImgFailed] = useState(false);
  const scene = sceneByHour();

  const p = reduced ? 0 : progress;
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
        <div aria-hidden="true" className="pointer-events-none absolute inset-[-4%]">
          {!imgFailed ? (
            <AnimatedEnvironment src={scene.src} priority onError={() => setImgFailed(true)} />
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
