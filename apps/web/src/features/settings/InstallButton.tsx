// OWNER: Tirth (apps/web). PWA Install button (Android beforeinstallprompt + iOS Safari hint).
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

// The browser may offer installation before Settings has been opened.
let deferred: PromptEvent | null = null;
let installed = isStandalone();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

window.addEventListener('beforeinstallprompt', ev => {
  ev.preventDefault();
  deferred = ev as PromptEvent;
  notify();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  deferred = null;
  notify();
});

export function InstallButton() {
  const { strings: s } = useApp();
  const prompt = useSyncExternalStore(subscribe, () => installed ? true : deferred);
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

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
          deferred = null;
          notify();
          try {
            await prompt.prompt();
            if ((await prompt.userChoice).outcome === 'accepted') installed = true;
          } catch {
            // The browser can withdraw a prompt. Keep manual installation guidance.
          }
          notify();
        }}
      >
        <Download className="h-4 w-4" />
        {s.installButton}
      </Button>
    );
  }

  return (
    <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>
      {isIos ? s.iosInstallHint : s.desktopInstallHint}
    </p>
  );
}
