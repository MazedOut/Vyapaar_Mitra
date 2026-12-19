// OWNER: Tirth (apps/web). Voice to Khata, driven by one elapsed-time clock.
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getReducedMotion } from '../../design/motion/useReducedMotion';
import { KhataBookMark } from '../../design/primitives/Icons';
import styles from './BrandIntro.module.css';

const seenKey = 'vyapaar_mitra_brand_intro_seen_v1';
const duration = 3500;

function firstLaunch() {
  // Only regular app entry points. Leave customer links, login and callbacks alone.
  const { pathname, search, hash } = window.location;
  if (!/^\/(?:(?:welcome|customers|suppliers|today|settings|users|party\/[^/]+)\/?)?$/.test(pathname)
    || /(?:[?#&])(?:code|token|access_token|refresh_token|token_hash|error|state)=/i.test(search + hash)) return false;
  try {
    return !sessionStorage.getItem(seenKey);
  } catch {
    return false;
  }
}

function ease(ms: number, start: number, end: number) {
  const t = Math.max(0, Math.min(1, (ms - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// Evenly spaced samples joined by quadratic curves. Only the amplitude, baseline
// and horizontal extent change as speech resolves into the mark's three rules.
function voice(ms: number, row: number, width: number, morph: number, lite: boolean) {
  const length = width * (1 - morph) + (row === 2 ? 3.5 : 6) * morph;
  const left = (14 - width / 2) * (1 - morph) + 12.5 * morph;
  const y = 14 + (row * 4 - 4.5) * morph;
  const beat = (ms - 450) * .009;
  const amplitude = ease(ms, 450, 710) * (1 - morph) * (3.25 + row * 1.55) * (1 + .16 * Math.sin(beat * 2));
  const segments = lite ? 16 : 36;
  const step = length / segments;
  let d = `M${left} ${y}`;
  if (!amplitude) return d + `h${length}`;

  let previous = y;
  for (let i = 1; i <= segments; i++) {
    const u = i / segments;
    const envelope = Math.sin(Math.PI * u) ** 2;
    const phase = 7 * Math.PI * u - beat + row * 1.16;
    const next = y + amplitude * envelope * (Math.sin(phase) + .22 * Math.sin(phase * 1.7 + beat));
    // Quadratic segments meet at the midpoint of consecutive samples.
    d += ` Q${left + (i - 1) * step} ${previous} ${left + (i - .5) * step} ${(previous + next) / 2}`;
    previous = next;
  }
  return d + ` T${left + length} ${y}`;
}

function timeline(dialog: HTMLDialogElement) {
  const scene = dialog.querySelector<HTMLElement>(`.${styles.scene}`)!;
  const mark = scene.querySelector<HTMLElement>(`.${styles.mark}`)!;
  const book = mark.querySelector('svg')!;
  const outline = book.querySelector('rect')!;
  const spine = book.querySelector('path')!;
  const seal = book.querySelector('circle')!;
  const lines = mark.querySelectorAll<SVGPathElement>('svg:last-child path');
  const point = mark.querySelector('g')!;
  const ripple = mark.querySelector<SVGCircleElement>('svg:last-child circle')!;
  const words = scene.querySelectorAll('span');
  const edge = dialog.querySelector<SVGCircleElement>(`.${styles.edge} circle`)!;
  for (const stroke of [outline, spine]) {
    stroke.setAttribute('pathLength', '1');
    // Extra gap compensates for rounded-rect path length approximation.
    stroke.style.strokeDasharray = '1.02 1.2';
  }

  function measure() {
    const { width, height } = dialog.getBoundingClientRect();
    const box = mark.getBoundingClientRect();
    const unit = box.width / 28;
    const x = box.left + seal.cx.baseVal.value * unit;
    const y = box.top + seal.cy.baseVal.value * unit;
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 3;
    edge.setAttribute('cx', String(x));
    edge.setAttribute('cy', String(y));
    return { width, height, unit, x, y, radius, lift: height / 2 - box.top - box.height / 2 };
  }

  let bounds = measure();
  let lastTime = -1;
  const canClip = CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1Z")');
  return (ms: number, resized: boolean) => {
    if (resized) bounds = measure();
    const { width, height, unit, x, y, radius, lift } = bounds;
    const lite = document.documentElement.dataset.perf === 'lite';
    const previous = lastTime;
    lastTime = ms;
    if (previous < 1650 || resized) {
      const morph = ease(ms, 1000, 1650);
      const length = Math.min(78, width * .78 / unit) * ease(ms, 90, 450);
      const lineWidth = (1.6 / unit) * (1 - morph) + 1.5 * morph;
      const offset = lift * (1 - morph);
      const ink = `color-mix(in srgb, var(--text) ${morph * 100}%, var(--seal-rim))`;
      lines.forEach((line, i) => {
        line.setAttribute('d', voice(ms, i, length, morph, lite));
        line.style.transform = `translateY(${offset / unit}px)`;
        line.style.strokeWidth = String(lineWidth);
        line.style.stroke = ink;
        line.style.opacity = String(ease(ms, 90, 220) * (1 - i * .18 * (1 - morph)));
      });
      point.style.transform = `translateY(${offset / unit}px)`;
      point.style.opacity = String(ease(ms, 0, 125) * (1 - ease(ms, 195, 470)));
      outline.style.strokeDashoffset = String(1.02 * (1 - ease(ms, 1030, 1630)));
      spine.style.strokeDashoffset = String(1.02 * (1 - ease(ms, 1170, 1650)));
      if (ms >= 1650) {
        outline.style.strokeDasharray = spine.style.strokeDasharray = 'none';
      }
    }

    if (previous < 2690 && (previous < 0 || ms >= 1650)) {
      const stamp = 1.08 * ease(ms, 1650, 1880) - .08 * ease(ms, 1880, 2050);
      const bloom = ease(ms, 2500, 2690);
      seal.style.transform = `scale(${stamp + .36 * bloom})`;
    }
    if (previous < 2230 && (previous < 0 || ms >= 1830)) {
      const pulse = ease(ms, 1850, 2230);
      ripple.setAttribute('r', String(3.6 + 4.8 * pulse));
      ripple.style.opacity = String(.64 * ease(ms, 1850, 1890) * (1 - pulse));
      mark.style.setProperty('--glint', String(ease(ms, 1830, 1940) * (1 - ease(ms, 1940, 2190))));
    }
    if (previous < 2360 && (previous < 0 || ms >= 1800)) {
      words.forEach((word, i) => {
        const t = ease(ms, 1800 + i * 105, 2255 + i * 105);
        word.style.opacity = String(1 - (1 - t) ** 2);
        word.style.transform = `translateY(${14 * (1 - t) ** 2}px)`;
        word.style.clipPath = lite ? 'none' : `inset(0 -4px ${100 * (1 - t) ** 2}% -4px)`;
      });
    }

    if (ms <= 2500) return;
    if (lite || !canClip) {
      scene.style.opacity = String(1 - ease(ms, 2580, duration));
      return;
    }
    if (ms <= 2600) return;
    const t = ease(ms, 2600, duration);
    const r = radius * t;
    // Punch a hole through this layer only. The transparent modal still catches
    // taps inside the opening until the very last frame.
    scene.style.clipPath = `path(evenodd, "M0 0H${width}V${height}H0Z M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z")`;
    edge.setAttribute('r', String(r));
    edge.style.opacity = String(ease(ms, 2600, 2680) * (1 - ease(ms, 3050, 3470)));
  };
}

export function BrandIntro() {
  const [visible, setVisible] = useState(firstLaunch);
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    let frame = 0;
    let timer = 0;
    let resized = false;
    let observer: MutationObserver | undefined;
    let size: ResizeObserver | undefined;
    const events = new AbortController();
    const cleanup = () => {
      events.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer?.disconnect();
      size?.disconnect();
      if (dialog.open) dialog.close();
    };
    const finish = () => {
      cleanup();
      setVisible(false);
    };

    try {
      // Mark only after commit. StrictMode can repeat setup without rechecking eligibility.
      sessionStorage.setItem(seenKey, '1');
      if (getReducedMotion()) return finish();
      const { signal } = events;
      window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', finish, { signal });
      timer = window.setTimeout(finish, 4000);
      const start = performance.now();
      dialog.showModal();
      const draw = timeline(dialog);
      const tick = () => {
        try {
          const elapsed = performance.now() - start;
          if (elapsed >= duration) return finish();
          draw(elapsed, resized);
          resized = false;
          frame = requestAnimationFrame(tick);
        } catch {
          finish();
        }
      };

      // Onboarding may open its own native modal after the auth check. Keep
      // this dialog above it without closing or changing the underlying modal.
      observer = new MutationObserver(records => {
        if (records.some(({ target }) => target !== dialog && target instanceof HTMLDialogElement && target.open)) {
          try {
            dialog.close();
            dialog.showModal();
          } catch {
            finish();
          }
        }
      });
      observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
      size = new ResizeObserver(() => { resized = true; });
      size.observe(dialog);
      window.addEventListener('keydown', event => {
        event.stopImmediatePropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          finish();
        }
      }, { capture: true, signal });
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); }, { signal });
      dialog.addEventListener('click', event => { event.stopPropagation(); finish(); }, { signal });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && performance.now() - start >= duration) finish();
      }, { signal });
      tick();
    } catch {
      finish();
    }
    return cleanup;
  }, []);

  if (!visible) return null;
  return createPortal(
    <dialog ref={ref} className={styles.intro} aria-label="Vyapaar Mitra">
      <div className={styles.scene} aria-hidden="true">
        <svg className={styles.pages} viewBox="0 0 1200 800" preserveAspectRatio="none" fill="none">
          {[0, 1, 2, 3, 4].map(i => (
            <path key={i} d={`M-10 ${200+i*27} C260 ${185+i*23} 245 ${685-i*22} 610 495 S980 ${190+i*24} 1210 ${430-i*26}`} />
          ))}
        </svg>
        <div className={styles.mark}>
          <KhataBookMark className={styles.book} />
          <svg className={styles.voice} viewBox="0 0 28 28" fill="none" strokeLinecap="round">
            <defs>
              <radialGradient id="vm-intro-light">
                <stop stopColor="var(--brass-light)" stopOpacity=".6" />
                <stop offset="1" stopColor="var(--seal-rim)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="22.5" cy="21.5" stroke="var(--seal-rim)" strokeWidth=".28" />
            <ellipse cx="22.5" cy="21.5" rx="7" ry="7" fill="url(#vm-intro-light)" opacity="var(--glint)" />
            <ellipse cx="22" cy="20.5" rx="1.65" ry=".7" fill="var(--surface)" opacity="calc(var(--glint) * .38)" />
            <g>
              <circle cx="14" cy="14" r="6" fill="url(#vm-intro-light)" />
              <circle cx="14" cy="14" r=".85" fill="var(--seal-rim)" />
            </g>
            <path /><path /><path />
          </svg>
        </div>
        <div className={styles.name} lang="en"><span>Vyapaar</span> <span>Mitra</span></div>
      </div>
      <svg className={styles.edge} aria-hidden="true"><circle fill="none" strokeWidth="1.6" /></svg>
    </dialog>,
    document.body,
  );
}
