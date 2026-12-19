// OWNER: Tirth (apps/web). Lazy /welcome editorial storytelling route (native scroll + sticky scenes).
import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { PaintedBand } from '../../design/primitives/Editorial';
import { useAuth } from '../auth/AuthProvider';
import { ClosingCard } from './ClosingCard';
import { StoryHero } from './Hero';
import { PixelMarigold } from './PixelMarigold';
import { StatementFigures } from './StatementFigures';

export default function WelcomePage() {
  const { strings: s } = useApp();
  const { session, bypass } = useAuth();
  const [scrollRoot, setScrollRoot] = useState<HTMLDivElement | null>(null);
  const canEnterApp = bypass || session?.role === 'shopkeeper';
  const nextTo = canEnterApp ? '/' : '/login';

  return (
    <div
      ref={setScrollRoot}
      className="ds-scroll kj-story-scroll relative h-full overflow-y-auto"
      style={{ paddingTop: 0, paddingBottom: 0 }}
    >
      <a href="#story-marigold" className="kj-skip-link">
        {s.storySkip}
      </a>

      {/* Always-reachable Skip button so visitors can jump straight to Login (or Counter when signed in) */}
      <Link
        to={nextTo}
        className="kj-glass-nav fixed right-4 top-4 z-40 inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-transform hover:-translate-y-px active:scale-[0.98]"
        style={{
          color: 'var(--text)',
          top: canEnterApp ? 'calc(max(12px, env(safe-area-inset-top)) + 60px)' : 'max(12px, env(safe-area-inset-top))',
        }}
      >
        <span>{s.skip}</span>
        <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      </Link>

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
      <ClosingCard scrollRoot={scrollRoot} nextTo={nextTo} fetchLive={canEnterApp} />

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
            <Link to={nextTo} className="min-h-12 inline-flex items-center hover:underline">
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
