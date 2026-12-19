// OWNER: Tirth (apps/web). Feature-detected View Transitions API helper (with circular theme reveal support).
import { flushSync } from 'react-dom';
import { getReducedMotion } from './useReducedMotion';

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
}

type DocWithVT = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => ViewTransitionLike;
};

export function supportsViewTransitions(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof (document as DocWithVT).startViewTransition === 'function';
}

export function runViewTransition(update: () => void, readySelector?: string): void {
  const doc = document as DocWithVT;
  if (getReducedMotion() || typeof doc.startViewTransition !== 'function') {
    update();
    return;
  }
  try {
    const transition = doc.startViewTransition(async () => {
      flushSync(update);
      // The destination can be lazy and its header depends on a data read.
      if (!readySelector || document.querySelector(readySelector)) return;
      await new Promise<void>(resolve => {
        const finish = () => {
          observer.disconnect();
          clearTimeout(timer);
          resolve();
        };
        const observer = new MutationObserver(() => {
          if (document.querySelector(readySelector)) finish();
        });
        const timer = window.setTimeout(finish, 400);
        observer.observe(document.body, { childList: true, subtree: true });
      });
    });
    // Crossfade the page snapshot independently of shared elements and theme reveals.
    void transition.ready.then(() => {
      if (doc.documentElement.dataset.perf !== 'full' || !('pseudoElement' in KeyframeEffect.prototype)) return;
      doc.documentElement.animate(
        { opacity: [0, 1] },
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => undefined);
  } catch {
    update();
  }
}

export function runCircularThemeReveal(
  update: () => void,
  origin?: { x: number; y: number },
): void {
  const doc = document as DocWithVT;
  if (getReducedMotion() || typeof doc.startViewTransition !== 'function' || !origin) {
    update();
    return;
  }
  const endRadius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  );
  try {
    const vt = doc.startViewTransition(() => flushSync(update));
    vt.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${origin.x}px ${origin.y}px)`,
              `circle(${endRadius}px at ${origin.x}px ${origin.y}px)`,
            ],
          },
          {
            duration: 460,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => {
        // Fallback already updated DOM.
      });
  } catch {
    update();
  }
}
