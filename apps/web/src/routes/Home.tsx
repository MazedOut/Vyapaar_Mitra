// OWNER: Tirth (apps/web). Thin Home "Counter" route composing voice + engine + cards features.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, WifiOff } from 'lucide-react';
import { useApp } from '../app/Providers';
import { sound } from '../audio/sound';
import { api, apiBaseMissing } from '../config';
import type { HealthResponse } from '@vyapaar/api-client';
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
import { BillScanButton } from '../features/bill-scan/BillScanPanel';

export default function Home() {
  const { strings: s, speechLang, onboardingDone } = useApp();
  const { msgs, pending, busy, memory, memoryLoading, memoryError, orbState, lastSavedId, online } = useEngineState();
  const [showHistory, setShowHistory] = useState(false);
  // Setup status from the server: tells the owner plainly when Supabase or Gemini keys are missing.
  const [health, setHealth] = useState<HealthResponse | 'down' | null>(null);
  useEffect(() => {
    let live = true;
    api.health().then(h => live && setHealth(h)).catch(() => live && setHealth('down'));
    return () => { live = false; };
  }, []);
  const setupNotes: string[] = [];
  if (health === 'down') setupNotes.push(s.serverDown);
  else if (health) {
    const missing = health.setup?.missing ?? [];
    if (health.storage === 'demo') {
      const dbKeys = missing.filter(k => k.startsWith('SUPABASE'));
      setupNotes.push(s.setupNoDb(dbKeys.length ? `.env: ${dbKeys.join(', ')}` : health.setup?.storageReason ?? 'demo'));
    }
    const aiKeys = missing.filter(k => k.startsWith('GEMINI'));
    if (aiKeys.length) setupNotes.push(s.setupNoAi(aiKeys.join(', ')));
    if (health.setup?.learning === 'needs_migration_005') setupNotes.push(s.setupNoLearning);
  }
  const [draft, setDraft] = useState('');
  const [rotIdx, setRotIdx] = useState(0);
  const [chipPaused, setChipPaused] = useState(false);
  const freezeUntilRef = useRef(0);

  const speech = useSpeech((finalText) => {
    void processInput(finalText, 'voice');
  });

  // Stable refs so the global Space shortcut effect does not re-subscribe every render
  const speechRef = useRef(speech);
  speechRef.current = speech;
  const speechLangRef = useRef(speechLang);
  speechLangRef.current = speechLang;
  const canToggleMicRef = useRef(false);
  canToggleMicRef.current = onboardingDone && !pending && !busy && speech.supported && !memoryLoading && !memoryError && !!memory;

  useEffect(() => {
    if (speech.listening) {
      engineStore.set({ orbState: 'listening' });
    } else if (speech.error) {
      engineStore.set({ orbState: 'error' });
      sound.play('error');
    } else {
      const current = engineStore.get().orbState;
      if (current === 'listening' || current === 'error') {
        engineStore.set({ orbState: 'idle' });
      }
    }
  }, [speech.listening, speech.error]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (!canToggleMicRef.current) return;
      if (ev.code !== 'Space' || ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || target?.isContentEditable) return;
      ev.preventDefault();
      const sp = speechRef.current;
      if (sp.listening) {
        sound.play('micStop');
        sp.stop();
      } else {
        sound.play('micStart');
        sp.start(speechLangRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Read-only prompts auto-run on tap; write/undo examples never enter auto-run rotation.
  const rotatingPrompts = useMemo(() => {
    const firstCustomer = memory?.parties.find((p) => p.type === 'customer');
    const shortName = firstCustomer?.name.split(/\s+/)[0];
    const list: { text: string; readOnly: boolean }[] = [];
    if (shortName) list.push({ text: s.promptBalanceTpl(shortName), readOnly: true });
    list.push({ text: s.promptSummary, readOnly: true });
    return list;
  }, [memory, s]);

  const draftExamples = useMemo(
    () => [s.promptSaleGeneric, s.promptPaymentGeneric],
    [s],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || speech.listening || chipPaused || Date.now() < freezeUntilRef.current) return;
      setRotIdx((i) => (i + 1) % rotatingPrompts.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [rotatingPrompts.length, speech.listening, chipPaused]);

  const controlsDisabled = busy || !!pending;

  const handleOrbClick = () => {
    if (!speech.supported || memoryLoading || memoryError || !memory || controlsDisabled) return;
    if (speech.listening) {
      sound.play('micStop');
      speech.stop();
    } else {
      sound.play('micStart');
      speech.start(speechLang);
    }
  };

  const handlePromptClick = (prompt: { text: string; readOnly: boolean }) => {
    if (controlsDisabled) return;
    freezeUntilRef.current = Date.now() + 5000;
    if (prompt.readOnly) {
      void processInput(prompt.text);
    } else {
      setDraft(prompt.text);
    }
  };

  const latestReply = [...msgs].reverse().find((m) => m.kind !== 'user');
  const latestUndone = [...msgs].reverse().find((m) => m.undone && m.kind === 'confirm');
  const undone = latestUndone ? [latestUndone] : [];
  const visibleIds = new Set<string>();
  if (latestReply) visibleIds.add(latestReply.id);
  if (latestUndone) visibleIds.add(latestUndone.id);
  const olderMsgs = msgs.filter((m) => !visibleIds.has(m.id));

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
          <div className="flex flex-wrap justify-center gap-2">
            {!online && <Badge tone="seal"><WifiOff size={16} />{s.offlineBadge}</Badge>}
            {setupNotes.map(note => (
              <p key={note} role="status" className="w-full rounded-xl border px-3 py-2 text-left text-sm"
                style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}>
                {note}
              </p>
            ))}
            {apiBaseMissing && (
              <Badge tone="due">{s.apiUrlMissingTitle}: {s.apiUrlMissingBody}</Badge>
            )}
          </div>
          <Headline text={s.counterHero} />
          <p className="ds-editorial mt-2 text-[var(--ink-muted)]">{s.counterEmptyBody}</p>
        </header>

        <section className="island stage">
          <div className="ds-aurora" aria-hidden="true" />
          <MicOrb
            state={orbState}
            level={speech.level}
            size={184}
            disabled={!speech.supported || controlsDisabled}
            onClick={handleOrbClick}
            label={speech.listening ? s.micStop : s.micStart}
            hint={s.micSpaceHint}
          />
          <div className="relative text-center text-sm font-medium" aria-live="polite">
            {speech.listening
              ? speech.interim || s.micListening
              : orbState === 'thinking'
                ? s.micThinking
                : speech.supported
                  ? <>{s.micTapHint}<span className="hidden lg:inline"> · {s.micSpaceHint}</span></>
                  : s.typeHere}
          </div>
        </section>

        <div className="chat">
          <div className="space-y-2.5" aria-live="polite" aria-relevant="additions">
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

            {undone.map((m) =>
              m.id === latestReply?.id ? null : (
                <ConfirmCard key={m.id} msg={m} isLatestActive={false} />
              ),
            )}

            {olderMsgs.length > 0 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="ds-tap inline-flex items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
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
              <div
                className="ds-scroll max-h-56 space-y-2 overflow-y-auto rounded-[var(--radius-lg)] border p-2.5"
                style={{ borderColor: 'var(--line-subtle)', background: 'var(--surface-2)' }}
              >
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

        <VoiceBar
          supported={speech.supported}
          error={speech.error}
          onClearError={speech.clearError}
          disabled={controlsDisabled}
          draft={draft}
          onDraftChange={setDraft}
          onSubmitText={(text) => void processInput(text, 'text')}
        />

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            disabled={controlsDisabled}
            onMouseEnter={() => setChipPaused(true)}
            onMouseLeave={() => setChipPaused(false)}
            onTouchStart={() => setChipPaused(true)}
            onTouchEnd={() => setChipPaused(false)}
            onClick={() => handlePromptClick(activePrompt)}
            className="ds-tap ds-surface-solid rounded-full px-4 text-sm disabled:opacity-50"
          >
            <span key={activePrompt.text} className="ds-reveal inline-block">“{activePrompt.text}”</span>
          </button>

          {draftExamples.map((example) => (
            <button
              key={example}
              type="button"
              disabled={controlsDisabled}
              onClick={() => handlePromptClick({ text: example, readOnly: false })}
              className="ds-tap ds-surface-paper rounded-full px-3.5 text-xs font-medium disabled:opacity-50"
              style={{ color: 'var(--ink-muted)' }}
            >
              “{example}”
            </button>
          ))}

          <LanguageChips />
          <BillScanButton memory={memory} disabled={controlsDisabled} />
        </div>
      </div>
      {pending && <PakkaSheet env={pending} />}
    </div>
  );
}
