// OWNER: Tirth (apps/web). /welcome S5: inset vivid closing card with pixel marigold field, typewriter & live API toast.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { data } from '../../config';
import { ProceduralClosingField } from '../../design/art/ProceduralScene';
import { KhataBookMark } from '../../design/primitives';
import { InsetIllustratedCard, TypewriterLine } from '../../design/primitives/Editorial';
import { formatInr } from '../../i18n/strings';
import { useScrollProgress } from './useScrollProgress';

export function ClosingCard({
  scrollRoot,
  nextTo = '/',
  fetchLive = true,
}: {
  scrollRoot: HTMLElement | null;
  nextTo?: string;
  fetchLive?: boolean;
}) {
  const { strings: s } = useApp();
  const sectionRef = useRef<HTMLElement | null>(null);
  const progress = useScrollProgress(sectionRef, scrollRoot);
  const [imgFailed, setImgFailed] = useState(false);
  const [liveLine, setLiveLine] = useState<string>(s.storyClosingFallback);

  useEffect(() => {
    if (!fetchLive) {
      setLiveLine(s.storyClosingFallback);
      return;
    }
    let active = true;
    data
      .todaySummary()
      .then((sum) => {
        if (!active) return;
        if (sum.total > 0) setLiveLine(s.storyClosingLiveTpl(formatInr(sum.total)));
        else setLiveLine(s.storyClosingFallback);
      })
      .catch(() => {
        if (active) setLiveLine(s.storyClosingFallback);
      });
    return () => {
      active = false;
    };
  }, [s, fetchLive]);

  return (
    <section
      ref={sectionRef}
      id="story-closing"
      className="relative"
      style={{ height: '165dvh' }}
    >
      <div className="sticky top-0 flex h-[100dvh] items-center justify-center px-3 pb-24 pt-20 sm:px-6 lg:pb-12 lg:pt-20">
        <InsetIllustratedCard progress={progress} className="h-full max-h-[720px] w-full max-w-6xl">
          {/* Pixel-art marigold field background */}
          {!imgFailed ? (
            <img
              src="/art/closing-pixel.jpg"
              alt=""
              loading="lazy"
              decoding="async"
              width={1600}
              height={900}
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-bottom"
            />
          ) : (
            <ProceduralClosingField className="absolute inset-0" />
          )}

          {/* Readability tint for white serif overlay & typewriter */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to top right, rgba(12, 22, 34, 0.78) 0%, rgba(12, 22, 34, 0.44) 48%, rgba(0, 88, 140, 0.24) 100%)',
            }}
          />

          {/* Content & live notification toast card (anchored lower so footer scroll never clips the toast) */}
          <div className="relative z-10 flex h-full flex-col justify-end p-5 sm:p-10 lg:p-12">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-5">
                <h2
                  className="kj-serif"
                  style={{
                    fontSize: 'var(--heading-lg)',
                    color: 'var(--vivid-ink)',
                  }}
                >
                  {s.storyClosingTitle}
                </h2>
                <TypewriterLine
                  phrases={[s.storyExample1, s.storyExample2, s.storyExample3]}
                />
                <div>
                  <Link
                    to={nextTo}
                    className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-btn)] border px-5 text-sm font-semibold transition-transform active:scale-[0.98]"
                    style={{
                      borderColor: 'var(--vivid-ink)',
                      color: 'var(--vivid-ink)',
                      background: 'rgba(18, 18, 26, 0.34)',
                    }}
                  >
                    <span>{s.storyClosingCta}</span>
                    <span className="kj-btn-arrow" aria-hidden="true">
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                  </Link>
                </div>
              </div>

              <div
                className="kj-glass-toast flex w-full max-w-xs items-center gap-3 self-start border px-4 py-3 lg:self-end"
                style={{
                  background: 'var(--glass-bg-toast)',
                  borderColor: 'var(--glass-border)',
                  color: 'var(--text)',
                }}
              >
                <KhataBookMark className="h-5 w-5 shrink-0" />
                <div className="min-w-0 text-xs">
                  <div className="font-semibold">{s.toastHeader}</div>
                  <div className="truncate" style={{ color: 'var(--text-body)' }}>
                    {liveLine}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </InsetIllustratedCard>
      </div>
    </section>
  );
}
