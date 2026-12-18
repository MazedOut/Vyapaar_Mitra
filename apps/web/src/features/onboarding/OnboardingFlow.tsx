// OWNER: Tirth (apps/web). First-run skippable OnboardingFlow (language, mic permission with plain reason, try one sentence).
import { useState } from 'react';
import { Check, Mic } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Button, Chip, KhataBookMark, Surface } from '../../design/primitives';
import type { UiLang } from '../../i18n/strings';

export default function OnboardingFlow() {
  const { strings: s, uiLang, setUiLang, setSpeechLang, completeOnboarding } = useApp();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [micStatus, setMicStatus] = useState<'idle' | 'granted' | 'denied'>('idle');

  const langs: { id: UiLang; speech: 'hi-IN' | 'gu-IN' | 'en-IN'; label: string }[] = [
    { id: 'hinglish', speech: 'en-IN', label: s.uiHinglish },
    { id: 'hi', speech: 'hi-IN', label: s.uiHi },
    { id: 'gu', speech: 'gu-IN', label: s.uiGu },
    { id: 'en', speech: 'en-IN', label: s.uiEn },
  ];

  const requestMic = async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMicStatus('denied');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((tr) => tr.stop());
      setMicStatus('granted');
    } catch {
      setMicStatus('denied');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        background: 'var(--surface-scrim)',
        WebkitBackdropFilter: 'blur(8px)',
        backdropFilter: 'blur(8px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={s.onboardingWelcome}
    >
      <Surface variant="elevated" radius="xl" className="ds-sheet-up w-full max-w-sm p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KhataBookMark className="h-6 w-6" />
            <span className="ds-display text-base font-semibold">{s.appName}</span>
          </div>
          <button
            type="button"
            onClick={completeOnboarding}
            className="px-2 py-1 text-xs font-semibold"
            style={{ color: 'var(--ink-muted)' }}
          >
            {s.skip}
          </button>
        </div>

        <div className="mb-5 flex gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-1.5 flex-1 rounded-full transition-colors"
              style={{ background: i <= step ? 'var(--accent)' : 'var(--surface-3)' }}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <div>
              <h2 className="ds-display text-xl font-semibold">{s.onboardingLangTitle}</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>{s.onboardingLangBody}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {langs.map((l) => (
                <Chip
                  key={l.id}
                  active={uiLang === l.id}
                  onClick={() => {
                    setUiLang(l.id);
                    setSpeechLang(l.speech);
                  }}
                  className="ds-tap"
                >
                  {l.label}
                </Chip>
              ))}
            </div>
            <Button variant="primary" fullWidth onClick={() => setStep(1)}>
              {s.next}
            </Button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
              style={{
                background: micStatus === 'granted' ? 'var(--received-soft)' : 'var(--accent-soft)',
                color: micStatus === 'granted' ? 'var(--received)' : 'var(--accent-ink)',
              }}
            >
              {micStatus === 'granted' ? <Check className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
            </div>
            <div className="text-center">
              <h2 className="ds-display text-xl font-semibold">{s.onboardingMicTitle}</h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>{s.onboardingMicBody}</p>
            </div>
            {micStatus === 'granted' && (
              <p className="text-center text-xs font-semibold" style={{ color: 'var(--received)' }}>
                {s.onboardingMicGranted}
              </p>
            )}
            {micStatus === 'denied' && (
              <p className="text-center text-xs font-semibold" style={{ color: 'var(--due)' }}>
                {s.onboardingMicDenied}
              </p>
            )}
            <div className="flex gap-2">
              {micStatus === 'idle' && (
                <Button variant="primary" fullWidth onClick={() => void requestMic()}>
                  {s.onboardingMicAllow}
                </Button>
              )}
              <Button variant={micStatus === 'idle' ? 'outline' : 'primary'} fullWidth onClick={() => setStep(2)}>
                {s.next}
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 text-center">
            <h2 className="ds-display text-xl font-semibold">{s.onboardingTryTitle}</h2>
            <p className="text-sm" style={{ color: 'var(--ink-muted)' }}>{s.onboardingTryBody}</p>
            <Surface variant="paper" className="p-3 text-sm font-semibold">
              “{s.promptSummary}”
            </Surface>
            <Button variant="primary" fullWidth onClick={completeOnboarding}>
              {s.onboardingStartBtn}
            </Button>
          </div>
        )}
      </Surface>
    </div>
  );
}
