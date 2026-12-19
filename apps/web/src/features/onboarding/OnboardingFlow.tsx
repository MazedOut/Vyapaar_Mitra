// OWNER: Tirth. First-run language, microphone and editable sentence.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../../app/Providers';
import { Button, Chip, KhataBookMark } from '../../design/primitives';
import { Headline } from '../../design/primitives/Headline';
import type { SpeechLang, UiLang } from '../../i18n/strings';
import { useEngineState } from '../engine/store';
import { loadShopMemory, processInput } from '../engine/useEngine';
import { OrbSphere } from '../voice/OrbSphere';
import { useSpeech } from '../voice/useSpeech';

export default function OnboardingFlow() {
  const { strings: s, uiLang, setUiLang, speechLang, setSpeechLang, completeOnboarding } = useApp();
  const { memory, memoryLoading, memoryError } = useEngineState();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [permission, setPermission] = useState<'idle' | 'asking' | 'granted' | 'denied'>('idle');
  const [draft, setDraft] = useState('');
  const speech = useSpeech(setDraft);
  const langs: { id: UiLang; speech: SpeechLang; label: string }[] = [
    { id: 'hinglish', speech: 'hi-IN', label: s.uiHinglish },
    { id: 'hi', speech: 'hi-IN', label: s.uiHi },
    { id: 'gu', speech: 'gu-IN', label: s.uiGu },
    { id: 'en', speech: 'en-IN', label: s.uiEn },
  ];

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  const requestMic = async () => {
    setPermission('asking');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setPermission('granted');
    } catch {
      setPermission('denied');
    }
  };

  const canAsk = speech.supported && !!navigator.mediaDevices?.getUserMedia;
  const titles = [s.onboardingLangTitle, s.onboardingMicTitle, s.onboardingTryTitle];
  const explanations = [s.onboardingLangBody, canAsk ? s.onboardingMicBody : s.micUnsupported, s.onboardingTryBody];
  return (
    <dialog ref={dialog} className="welcome" onCancel={completeOnboarding} aria-label={s.onboardingWelcome}>
      <div className="relative mx-auto w-full max-w-lg p-5 text-center">
        <header className="flex items-center justify-between gap-2">
          <KhataBookMark /><strong className="mr-auto">{s.appName}</strong>
          <button className="ds-tap text-sm rounded-full px-2" onClick={completeOnboarding}>{s.skip}</button>
          <button
            type="button"
            className="ds-tap text-sm underline px-2"
            onClick={() => { completeOnboarding(); navigate('/welcome'); }}
          >
            {s.welcomeLink}
          </button>
        </header>
        <div className="relative grid place-items-center py-4">
          <div className="ds-aurora" aria-hidden="true" />
          <OrbSphere state={speech.listening ? 'listening' : speech.error ? 'error' : permission === 'asking' ? 'thinking' : 'idle'}
            level={speech.level} compact disabled={step !== 2 || !speech.supported}
            onClick={() => speech.listening ? speech.stop() : speech.start(speechLang)}
            label={speech.listening ? s.micStop : s.micStart} />
        </div>
        <div aria-hidden="true" className="mx-auto mb-6 flex w-24 gap-2">
          {titles.map((title,i) => <span key={title} className="h-1 flex-1 rounded-full bg-current" style={{opacity: i <= step ? 1 : .28}}/>)}
        </div>
        <section className="ds-reveal space-y-5" key={step} aria-live="polite">
          <Headline text={titles[step]} />
          <p className="ds-editorial text-lg text-[var(--quiet-island)]">{explanations[step]}</p>
          {step === 0 && <>
            <div className="grid grid-cols-2 gap-2">
              {langs.map(l => <Chip key={l.id} active={uiLang === l.id}
                onClick={() => { setUiLang(l.id); setSpeechLang(l.speech); }}>{l.label}</Chip>)}
            </div>
            <Button fullWidth onClick={() => setStep(1)}>{s.next}</Button>
          </>}
          {step === 1 && <>
            {permission === 'granted' && <p>{s.onboardingMicGranted}</p>}
            {permission === 'denied' && <p>{s.onboardingMicDenied}</p>}
            <div className="flex flex-wrap gap-2">
              {canAsk && permission === 'idle' && <Button className="flex-1" onClick={requestMic}>{s.onboardingMicAllow}</Button>}
              <Button className="flex-1" variant={canAsk && permission === 'idle' ? 'outline' : 'primary'}
                onClick={() => { setDraft(s.promptSummary); setStep(2); }}>{s.next}</Button>
            </div>
          </>}
          {step === 2 && <>
            {speech.error && <p role="alert">{s.onboardingMicDenied}</p>}
            <input aria-label={s.typeHere} value={speech.listening ? speech.interim : draft}
              disabled={speech.listening} onChange={ev => setDraft(ev.target.value)}
              className="ds-tap w-full rounded-full bg-[var(--surface-solid)] px-5 text-[var(--ink)]"/>
            {memoryError ? <Button onClick={() => void loadShopMemory()}>{s.retry}</Button>
              : <Button fullWidth disabled={!memory || !draft.trim() || speech.listening}
                onClick={() => {
                  completeOnboarding();
                  navigate('/');
                  void processInput(draft);
                }}>{memoryLoading ? s.loading : s.send}</Button>}
            <button className="ds-tap text-sm underline" onClick={() => { completeOnboarding(); navigate('/'); }}>
              {s.onboardingStartBtn}
            </button>
          </>}
        </section>
      </div>
    </dialog>
  );
}
