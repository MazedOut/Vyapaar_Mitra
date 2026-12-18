// OWNER: Tirth (apps/web). PWA Install button (keeps deferred until user choice, Android & iPadOS detection).
import { useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Button } from '../../design/primitives';

interface PromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true;
}

let deferred: PromptEvent | null = null;
let installed = isStandalone();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferred = ev as PromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}

export function InstallButton() {
  const { strings: s } = useApp();
  const prompt = useSyncExternalStore(subscribe, () => (installed ? true : deferred));
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const isAndroid = /android/i.test(ua);

  if (prompt === true) {
    return (
      <p className="text-sm font-semibold" style={{ color: 'var(--received)' }}>
        {s.installedLabel}
      </p>
    );
  }

  if (prompt) {
    return (
      <Button
        variant="primary"
        fullWidth
        onClick={async () => {
          try {
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === 'accepted') installed = true;
          } catch {
            // Browser withdrew or rejected prompt; clear below.
          } finally {
            deferred = null;
            notify();
          }
        }}
      >
        <Download className="h-4 w-4" />
        {s.installButton}
      </Button>
    );
  }

  return (
    <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
      {isIos ? s.iosInstallHint : isAndroid ? s.androidInstallHint : s.desktopInstallHint}
    </p>
  );
}
