// OWNER: Tirth (apps/web). Bottom-right StatusPill for mic readiness or install nudge.
import { useState, useSyncExternalStore } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useApp } from '../../app/Providers';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredPrompt = ev as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
}

function hasSpeechRecognition(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return typeof (w.SpeechRecognition ?? w.webkitSpeechRecognition) === 'function';
}

export function StatusPill() {
  const { strings: s, speechLang } = useApp();
  const [dismissed, setDismissed] = useState(false);
  const prompt = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => deferredPrompt,
  );
  const micOk = hasSpeechRecognition();

  if (prompt && !dismissed) {
    return (
      <div className="kj-glass-nav kj-status-pill" role="region" aria-label={s.installSection}>
        <span className="truncate font-medium">{s.appName}</span>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="min-h-12 px-2 text-xs font-medium underline-offset-2 hover:underline"
          style={{ color: 'var(--text-muted)' }}
        >
          {s.statusInstallLater}
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              await prompt.prompt();
              await prompt.userChoice;
            } catch {
              // Ignore cancelled prompt.
            } finally {
              deferredPrompt = null;
              emit();
            }
          }}
          className="min-h-12 px-2 text-xs font-semibold"
          style={{ color: 'var(--accent-text)' }}
        >
          {s.statusInstallNow}
        </button>
      </div>
    );
  }

  return (
    <div className="kj-glass-nav kj-status-pill" aria-live="polite">
      {micOk ? (
        <Mic className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--received)' }} aria-hidden="true" />
      ) : (
        <MicOff className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
      )}
      <span>
        {micOk ? `${s.statusMicReady} · ${speechLang}` : s.statusMicOff}
      </span>
    </div>
  );
}
