// OWNER: Tirth (apps/web). /welcome S3: sticky pixel-art marigold dissolving into rising particles on scroll.
import { useRef } from 'react';
import { useApp } from '../../app/Providers';
import { PixelArt } from '../../design/art/PixelArt';
import { MARIGOLD_GRID } from '../../design/art/pixelGrids';
import { useReducedMotion } from '../../design/motion/useReducedMotion';
import { useScrollProgress } from './useScrollProgress';

export function PixelMarigold({ scrollRoot }: { scrollRoot: HTMLElement | null }) {
  const { strings: s } = useApp();
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const progress = useScrollProgress(sectionRef, scrollRoot);

  return (
    <section
      ref={sectionRef}
      id="story-marigold"
      className="relative"
      style={{ height: reduced ? 'auto' : '190dvh' }}
    >
      <div className={`${reduced ? 'py-16' : 'sticky top-0 flex h-[100dvh] items-center'} px-5 sm:px-8 lg:px-14`}>
        <div className="mx-auto grid w-full max-w-5xl items-center gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="flex flex-col items-center justify-center">
            <PixelArt
              grid={MARIGOLD_GRID}
              progress={reduced ? 0 : Math.min(1, progress * 1.15)}
              size={280}
              label={s.storyMarigoldEyebrow}
              className="max-w-full"
            />
          </div>

          <div className="space-y-4">
            <p className="text-[length:var(--body-sm)]" style={{ color: 'var(--text-muted)' }}>
              {s.storyMarigoldSub}
            </p>
            <h2
              className="kj-serif max-w-[18ch]"
              style={{ fontSize: 'var(--heading-lg)' }}
            >
              {s.storyMarigoldTitle}
            </h2>
          </div>
        </div>
      </div>
    </section>
  );
}
