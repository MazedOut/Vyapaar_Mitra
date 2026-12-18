// OWNER: Tirth (apps/web). Thin Home"Counter" route composing voice + engine + cards features.
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, WifiOff } from 'lucide-react';
import { useApp } from '../app/Providers';
import { sound } from '../audio/sound';
import { Badge, CounterSkeleton, EmptyState } from '../design/primitives';
import { AnswerCard } from '../features/cards/AnswerCard';
import { ConfirmCard } from '../features/cards/ConfirmCard';
import { PakkaSheet } from '../features/cards/PakkaSheet';
import { engineStore, useEngineState } from '../features/engine/store';
import { loadShopMemory, processInput } from '../features/engine/useEngine';
import { LanguageChips } from '../features/voice/LanguageChips';
import { MicOrb } from '../features/voice/MicOrb';
import { useSpeech } from '../features/voice/useSpeech';
import { VoiceBar } from '../features/voice/VoiceBar';

import { CounterStats } from '../features/today/CounterStats';
import { Headline } from '../design/primitives/Headline';

export default function Home() {
  const { strings: s, speechLang, onboardingDone } = useApp();
  const { msgs, pending, memory, memoryLoading, memoryError, orbState, lastSavedId, online } = useEngineState();
  const [showHistory, setShowHistory] = useState(false);
  const [rotIdx, setRotIdx] = useState(0);

  const speech = useSpeech((finalText) => {
    void processInput(finalText);
  });

  useEffect(() => {
    if (speech.listening) {
      engineStore.set({ orbState: 'listening' });
    } else if (speech.error) {
      engineStore.set({ orbState: 'error' });
      sound.play('error');
    } else if (engineStore.get().orbState === 'listening') {
      engineStore.set({ orbState: 'idle' });
    }
  }, [speech.listening, speech.error]);

  // Desktop Space key toggles mic when focus is not inside an input/control
  useEffect(() => {
    if (!onboardingDone || pending || !speech.supported || memoryLoading || memoryError || !memory) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space' || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || target?.isContentEditable) return;
      ev.preventDefault();
      if (speech.listening) {
        sound.play('micStop');
        speech.stop();
      } else {
        sound.play('micStart');
        speech.start(speechLang);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [speech, speechLang, memory, memoryLoading, memoryError, pending, onboardingDone]);

  const rotatingPrompts = useMemo(() => {
    const firstCustomer = memory?.parties.find((p) => p.type === 'customer');
    const shortName = firstCustomer?.name.split(/\s+/)[0];
    const list: string[] = [];
    if (shortName) list.push(s.promptBalanceTpl(shortName));
    list.push(s.promptSummary);
    if (shortName) list.push(s.promptReminderTpl(shortName));
    list.push(s.promptSaleGeneric, s.promptPaymentGeneric, s.promptUndoGeneric);
    return list;
  }, [memory, s]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden && !speech.listening) {
        setRotIdx((i) => (i + 1) % rotatingPrompts.length);
      }
    }, 3600);
    return () => window.clearInterval(id);
  }, [rotatingPrompts.length, speech.listening]);

  const handleOrbClick = () => {
    if (!speech.supported || memoryLoading || memoryError || !memory) return;
    if (speech.listening) {
      sound.play('micStop');
      speech.stop();
    } else {
      sound.play('micStart');
      speech.start(speechLang);
    }
  };

  const latestReply = [...msgs].reverse().find((m) => m.kind !== 'user');
  const undone = msgs.filter(m => m.undone && m.kind === 'confirm');
  const olderMsgs = latestReply ? msgs.filter(m => m.id !== latestReply.id && !m.undone) : [];

  if (memoryLoading) return <CounterSkeleton />;
  if (memoryError || !memory) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <EmptyState
          illustration="shelf"
          title={s.loadErrorTitle}
          body={s.loadErrorBody}
          actionLabel={s.retry}
          onAction={() => void loadShopMemory()}
        />
      </div>
    );
  }

  const activePrompt = rotatingPrompts[rotIdx % rotatingPrompts.length];
  return (
    <div className="ds-scroll h-full overflow-y-auto">
      <div className="counter">
        <header className="text-center">
          {!online && <Badge tone="seal"><WifiOff size={16}/>{s.offlineBadge}</Badge>}
          <Headline text={s.counterHero} />
          <p className="ds-editorial mt-2 text-[var(--ink-muted)]">{s.counterEmptyBody}</p>
        </header>
        <section className="island stage">
          <div className="ds-aurora" aria-hidden="true" />
          <MicOrb state={orbState} level={speech.level} size={184}
            disabled={!speech.supported || !!pending} onClick={handleOrbClick}
            label={speech.listening ? s.micStop : s.micStart} hint={s.micSpaceHint}/>
          <div className="relative text-center text-sm font-medium" aria-live="polite">
            {speech.listening ? speech.interim || s.micListening :
              orbState === 'thinking' ? s.micThinking :
              speech.supported ? <>{s.micTapHint}<span className="hidden lg:inline"> · {s.micSpaceHint}</span></> : s.typeHere}
          </div>
        </section>
        <div className="chat">
          {/* Collapsible history toggle + slim history list */}
          <div className="space-y-2.5" aria-live="polite" aria-relevant="additions">
            {/* Floating latest card below orb */}
            {latestReply ? (
              latestReply.kind === 'confirm' ? (
                <ConfirmCard
                  key={latestReply.id}
                  msg={latestReply}
                  isLatestActive={latestReply.id === lastSavedId && !latestReply.undone}
                  allowAutoCollapse={!showHistory}
                />
              ) : (
                <AnswerCard key={latestReply.id} msg={latestReply} />
              )
            ) : null}
            {undone.map(m => <ConfirmCard key={m.id} msg={m} isLatestActive={false}/>)}
            {olderMsgs.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex ds-tap items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
                  style={{
                    borderColor: 'var(--line)',
                    background: 'var(--surface-solid)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {showHistory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {showHistory ? s.historyHide : s.historyToggle(olderMsgs.length)}
                </button>
              </div>
            )}

            {showHistory && olderMsgs.length > 0 && (
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-[var(--radius-lg)] border p-2.5 ds-scroll" style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}>
                {olderMsgs.map((m) =>
                  m.kind === 'user' ? (
                    <div key={m.id} className="text-right text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                      {s.youLabel}: “{m.text}”
                    </div>
                  ) : m.kind === 'confirm' ? (
                    <ConfirmCard key={m.id} msg={m} isLatestActive={m.id === lastSavedId && !m.undone} />
                  ) : (
                    <AnswerCard key={m.id} msg={m} />
                  ),
                )}
              </div>
            )}


          </div>
        </div>
        <CounterStats />
        <VoiceBar supported={speech.supported} error={speech.error} onClearError={speech.clearError}
          onSubmitText={(text) => void processInput(text)} />
        <div className="flex flex-wrap justify-center items-center gap-2">
          <button className="ds-tap ds-surface-solid rounded-full px-4 text-sm" onClick={() => void processInput(activePrompt)}>
            <span key={activePrompt} className="ds-reveal inline-block">“{activePrompt}”</span>
          </button>
          <LanguageChips />
        </div>
      </div>
      {pending && <PakkaSheet env={pending} />}
    </div>
  );
}
