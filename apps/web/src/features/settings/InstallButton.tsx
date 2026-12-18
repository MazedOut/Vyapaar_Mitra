// OWNER: Tirth (apps/web). PWA Install button (Android beforeinstallprompt + iOS Safari hint).
import { useEffect, useState } from 'react';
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

export function InstallButton() {
  const { strings: s } = useApp();
  const [deferred, setDeferred] = useState<PromptEvent | null>(null);
  const [installed, setInstalled] = useState<boolean>(isStandalone);
  const isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const onPrompt = (ev: Event) => {
      ev.preventDefault();
      setDeferred(ev as PromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) {
    return (
      <p className="text-sm font-semibold" style={{ color: 'var(--received)' }}>
        {s.installedLabel}
      </p>
    );
  }

  if (deferred) {
    return (
      <Button
        variant="primary"
        fullWidth
        onClick={async () => {
          await deferred.prompt();
          const { outcome } = await deferred.userChoice;
          if (outcome === 'accepted') {
            setInstalled(true);
            setDeferred(null);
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
      {isIos ? s.iosInstallHint : s.desktopInstallHint}
    </p>
  );
}
