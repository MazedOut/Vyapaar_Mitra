// OWNER: Tirth (apps/web). Thin Home "Counter" route composing voice + engine + cards features.
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, WifiOff } from 'lucide-react';
import { useApp } from '../app/Providers';
import { sound } from '../audio/sound';
import { Badge, CounterSkeleton, EmptyState, Surface } from '../design/primitives';
import { AnswerCard } from '../features/cards/AnswerCard';
import { ConfirmCard } from '../features/cards/ConfirmCard';
import { PakkaSheet } from '../features/cards/PakkaSheet';
import { engineStore, useEngineState } from '../features/engine/store';
import { loadShopMemory, processInput } from '../features/engine/useEngine';
import { LanguageChips } from '../features/voice/LanguageChips';
import { MicOrb } from '../features/voice/MicOrb';
import { useSpeech } from '../features/voice/useSpeech';
import { VoiceBar } from '../features/voice/VoiceBar';

export default function Home() {
  const { strings: s, speechLang } = useApp();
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
    if (!speech.supported || memoryLoading || memoryError || !memory) return;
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
  }, [speech, speechLang, memory, memoryLoading, memoryError]);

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
  const olderMsgs = latestReply ? msgs.filter((m) => m.id !== latestReply.id) : [];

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
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Ambient theme-tinted aurora */}
      <div className="ds-aurora" aria-hidden="true" />

      {/* Top counter bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            {memory.shopName}
          </span>
          {!online && (
            <Badge tone="seal">
              <WifiOff className="h-3 w-3" />
              {s.offlineBadge}
            </Badge>
          )}
        </div>
        <LanguageChips />
      </div>

      {/* Main Counter stage */}
      <div className="ds-scroll relative z-10 flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-3.5 py-3">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between gap-4">
          {/* Collapsible history toggle + slim history list */}
          <div className="space-y-2.5" aria-live="polite" aria-relevant="additions">
            {olderMsgs.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors"
                  style={{
                    borderColor: 'var(--line)',
                    background: 'var(--surface-glass)',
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

            {/* Floating latest card above orb */}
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
            ) : (
              <div className="pt-4 text-center">
                <h1 className="ds-display text-2xl font-semibold sm:text-3xl" style={{ color: 'var(--ink)' }}>
                  {s.counterEmptyTitle}
                </h1>
                <p className="mx-auto mt-1.5 max-w-xs text-sm" style={{ color: 'var(--ink-muted)' }}>
                  {s.counterEmptyBody}
                </p>
              </div>
            )}
          </div>

          {/* Centerpiece MicOrb + rotating prompt */}
          <div className="my-auto flex flex-col items-center gap-3 py-4">
            {speech.supported && (
              <MicOrb
                state={orbState}
                level={speech.level}
                size={132}
                onClick={handleOrbClick}
                label={speech.listening ? s.micStop : s.micStart}
                hint={s.micSpaceHint}
              />
            )}

            <div className="min-h-[28px] text-center" aria-live="polite">
              {speech.listening ? (
                <p className="text-sm font-semibold italic" style={{ color: 'var(--due)' }}>
                  {speech.interim ? `${speech.interim}…` : s.micListening}
                </p>
              ) : orbState === 'thinking' ? (
                <p className="text-sm font-semibold" style={{ color: 'var(--accent-ink)' }}>
                  {s.micThinking}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => void processInput(activePrompt)}
                  className="transition-opacity hover:opacity-100"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Surface variant="paper" radius="md" className="px-3.5 py-1.5 text-xs font-medium">
                    “{activePrompt}”
                  </Surface>
                </button>
              )}
            </div>

            {speech.supported && (
              <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                {s.micTapHint} · <span className="hidden lg:inline">{s.micSpaceHint}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim frosted typed input bar */}
      <div className="relative z-10 mx-auto w-full max-w-lg">
        <VoiceBar
          supported={speech.supported}
          error={speech.error}
          onClearError={speech.clearError}
          onSubmitText={(text) => void processInput(text)}
        />
      </div>

      {pending && <PakkaSheet env={pending} />}
    </div>
  );
}
