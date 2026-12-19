// OWNER: Tirth (apps/web). Lazy /welcome editorial storytelling route (native scroll + sticky scenes).
import { useState } from 'react';
import { Link } from 'react-router';
import { useApp } from '../../app/Providers';
import { PaintedBand } from '../../design/primitives/Editorial';
import { ClosingCard } from './ClosingCard';
import { StoryHero } from './Hero';
import { PixelMarigold } from './PixelMarigold';
import { StatementFigures } from './StatementFigures';

export default function WelcomePage() {
  const { strings: s } = useApp();
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);

  return (
    <div
      ref={setScrollRoot}
      className="ds-scroll kj-story-scroll h-full overflow-y-auto"
      style={{ paddingTop: 0, paddingBottom: 0 }}
    >
      <a href="#story-marigold" className="kj-skip-link">
        {s.storySkip}
      </a>

      <StoryHero
        scrollRoot={scrollRoot}
        onJumpToNext={() => {
          document.getElementById('story-marigold')?.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      {/* S2: Full-bleed painted flower band transitioning into parchment canvas */}
      <div className="relative w-full overflow-hidden">
        <PaintedBand className="h-28 sm:h-36" />
      </div>

      {/* Editorial dot-grid cotton paper texture behind S3 + S4 */}
      <div className="kj-paper-dots relative">
        <PixelMarigold scrollRoot={scrollRoot} />
        <StatementFigures scrollRoot={scrollRoot} />
      </div>
      <ClosingCard scrollRoot={scrollRoot} />

      {/* Colophon footer */}
      <footer
        className="border-t px-6 pb-28 pt-16 sm:px-10 lg:pb-20"
        style={{ borderColor: 'var(--hairline)', background: 'var(--canvas)' }}
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <p className="kj-serif max-w-md" style={{ fontSize: 'var(--heading)' }}>
            {s.storyFooterLine}
          </p>
          <div className="flex flex-wrap gap-6 text-sm" style={{ color: 'var(--text-muted)' }}>
            <Link to="/" className="min-h-12 inline-flex items-center hover:underline">
              {s.storyFooterOpenApp}
            </Link>
            <Link to="/settings" className="min-h-12 inline-flex items-center hover:underline">
              {s.storyFooterSettings}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
