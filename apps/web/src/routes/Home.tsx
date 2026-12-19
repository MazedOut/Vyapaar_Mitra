// OWNER: Tirth (apps/web). Home Counter: hero backdrop, 3D OrbSphere, unified pill VoiceBar, quick actions, LastEntryCard & CounterStats.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ChevronDown, ChevronUp, History, WifiOff } from 'lucide-react';
import type { HealthResponse } from '@vyapaar/api-client';
import { useApp } from '../app/Providers';
import { sound } from '../audio/sound';
import { api, apiBaseMissing } from '../config';
import { ProceduralHeroScene } from '../design/art/ProceduralScene';
import { GlassCard } from '../design/glass';
import { Badge, CounterSkeleton, EmptyState } from '../design/primitives';
import { BillScanButton } from '../features/bill-scan/BillScanPanel';
import { AnswerCard } from '../features/cards/AnswerCard';
import { ConfirmCard } from '../features/cards/ConfirmCard';
import { PakkaSheet } from '../features/cards/PakkaSheet';
import { engineStore, useEngineState } from '../features/engine/store';
import { loadShopMemory, processInput } from '../features/engine/useEngine';
import { HistoryModal, RemindModal } from '../features/home/QuickActionModals';
import { sceneByHour } from '../features/story/sceneByHour';
import { CounterStats } from '../features/today/CounterStats';
import { LastEntryCard } from '../features/today/LastEntryCard';
import { OrbSphere } from '../features/voice/OrbSphere';
import { useSpeech } from '../features/voice/useSpeech';
import { VoiceBar } from '../features/voice/VoiceBar';

const EXPLICIT_ZERO_RE = /(?:₹\s*0+(?:\.0+)?\b|\b0+(?:\.0+)?\s*(?:rs|inr|rupaye|rupee|rupees|payment|pay|udhaar|cash|upi|card)\b)/i;

export default function Home() {
  const { strings: s, speechLang, onboardingDone, showToast, litePerf } = useApp();
  const { msgs, pending, busy, memory, memoryLoading, memoryError, orbState, lastSavedId, online } = useEngineState();
  const [showHistory, setShowHistory] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [remindOpen, setRemindOpen] = useState(false);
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
  const [imgFailed, setImgFailed] = useState(false);
  const freezeUntilRef = useRef(0);
  const scene = useMemo(() => sceneByHour(), []);

  const submitWithGuard = async (raw: string, source: 'voice' | 'text' = 'text'): Promise<boolean> => {
    const cleaned = raw.trim();
    if (!cleaned) return false;
    if (EXPLICIT_ZERO_RE.test(cleaned)) {
      sound.play('error');
      showToast(s.zeroAmountError);
      engineStore.push({ kind: 'note', text: s.zeroAmountError });
      return false;
    }
    const beforeCount = engineStore.get().msgs.length;
    await processInput(cleaned, source);
    const added = engineStore.get().msgs.slice(beforeCount);
    return !added.some((m) => m.kind === 'error');
  };

  const speech = useSpeech((finalText) => {
    void submitWithGuard(finalText, 'voice');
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

  const rotatingPrompts = useMemo(() => {
    const firstCustomer = memory?.parties.find((p) => p.type === 'customer');
    const shortName = firstCustomer?.name.split(/\s+/)[0];
    const list: { text: string; readOnly: boolean }[] = [];
    if (shortName) list.push({ text: s.promptBalanceTpl(shortName), readOnly: true });
    list.push({ text: s.promptSummary, readOnly: true });
    return list;
  }, [memory, s]);

  const draftExamples = useMemo(() => [s.promptSaleGeneric, s.promptPaymentGeneric], [s]);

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
      void submitWithGuard(prompt.text);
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
  const hasResults = Boolean(latestReply || latestUndone);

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
    <div className="relative h-full w-full overflow-hidden" style={{ paddingTop: 0, paddingBottom: 0 }}>
      {/* Fixed painted lane backdrop (blurs & softens 20% when results appear) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {!imgFailed ? (
          <img
            src={scene.src}
            alt=""
            width={1600}
            height={900}
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
            style={{
              transform: hasResults && !litePerf ? 'scale(1.03)' : 'scale(1)',
              filter: hasResults && !litePerf ? 'blur(5px)' : 'none',
              opacity: hasResults ? 0.42 : 0.72,
              transition: 'opacity 360ms ease, filter 360ms ease, transform 480ms ease',
            }}
          />
        ) : (
          <div style={{ opacity: hasResults ? 0.45 : 0.85, height: '100%' }}>
            <ProceduralHeroScene mood={scene.mood} />
          </div>
        )}
        <div
          className="absolute inset-0"
          style={{
            background: hasResults
              ? 'linear-gradient(to bottom, var(--canvas) 0%, transparent 25%, var(--canvas) 94%)'
              : 'linear-gradient(to bottom, transparent 0%, transparent 45%, var(--canvas) 98%)',
          }}
        />
      </div>

      {/* Scrollable foreground */}
      <div
        className="ds-scroll relative z-10 h-full overflow-y-auto px-4 pb-24 pt-20 sm:px-6 lg:px-10 lg:pb-5 lg:pt-20"
      >
        <div className="mx-auto grid max-w-[1280px] gap-4 lg:min-h-[calc(100dvh-100px)] lg:grid-cols-[minmax(360px,430px)_minmax(0,1fr)] lg:items-end lg:gap-5">
          {/* Frosted GlassCard holding Greeting + 3D OrbSphere + VoiceBar */}
          <GlassCard className="w-full space-y-2.5 p-4 sm:space-y-3 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="kj-serif text-[length:var(--heading-sm)] sm:text-[length:var(--heading)] leading-tight">
                  {memory.shopName}
                </h1>
                <p className="mt-1 text-sm" style={{ color: 'var(--text-body)' }}>
                  {s.counterEmptyBody}
                </p>
              </div>
              {(!online || apiBaseMissing || setupNotes.length > 0) && (
                <div className="flex w-full flex-wrap gap-1.5">
                  {!online && (
                    <Badge tone="seal">
                      <WifiOff size={14} aria-hidden="true" />
                      {s.offlineBadge}
                    </Badge>
                  )}
                  {apiBaseMissing && (
                    <Badge tone="due">{s.apiUrlMissingTitle}: {s.apiUrlMissingBody}</Badge>
                  )}
                  {setupNotes.map((note) => (
                    <p
                      key={note}
                      role="status"
                      className="w-full rounded-[var(--radius-sm)] border px-3 py-2 text-left text-xs"
                      style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}
                    >
                      {note}
                    </p>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col items-center">
              <OrbSphere
                state={orbState}
                level={speech.level}
                disabled={!speech.supported || controlsDisabled}
                onClick={handleOrbClick}
                label={speech.listening ? s.micStop : s.micStart}
                hint={s.micSpaceHint}
              />
              <div
                className="text-center text-xs font-medium"
                style={{ color: 'var(--text-muted)' }}
                aria-live="polite"
              >
                {speech.listening
                  ? speech.interim || s.micListening
                  : speech.interim
                    ? speech.interim
                    : orbState === 'thinking'
                      ? s.micThinking
                    : speech.supported
                      ? (
                        <>
                          {s.micTapHint}
                          <span className="hidden lg:inline"> · {s.micSpaceHint}</span>
                        </>
                      )
                      : s.typeHere}
              </div>
            </div>

            <VoiceBar
              supported={speech.supported}
              error={speech.error}
              onClearError={speech.clearError}
              disabled={Boolean(pending)}
              submitting={busy}
              draft={draft}
              onDraftChange={setDraft}
              onSubmitText={submitWithGuard}
            />

            <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={controlsDisabled}
                data-accent="true"
                onMouseEnter={() => setChipPaused(true)}
                onMouseLeave={() => setChipPaused(false)}
                onTouchStart={() => setChipPaused(true)}
                onTouchEnd={() => setChipPaused(false)}
                onClick={() => handlePromptClick(activePrompt)}
                className="vm-chip-pill inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[13px] font-medium disabled:opacity-50 sm:px-4 sm:text-[13.5px]"
              >
                <span key={activePrompt.text} className="ds-reveal inline-block">
                  “{activePrompt.text}”
                </span>
              </button>

              {draftExamples.map((example) => (
                <button
                  key={example}
                  type="button"
                  disabled={controlsDisabled}
                  onClick={() => handlePromptClick({ text: example, readOnly: false })}
                  className="vm-chip-pill inline-flex min-h-[44px] items-center rounded-full px-3.5 text-[13px] font-medium disabled:opacity-50 sm:px-4 sm:text-[13.5px]"
                  style={{ color: 'var(--text-body)' }}
                >
                  “{example}”
                </button>
              ))}
            </div>

            <div className="h-px w-full" style={{ background: 'var(--hairline)' }} aria-hidden="true" />

            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="vm-quick-btn inline-flex min-h-[48px] items-center justify-center gap-1.5 px-2.5 text-[14px] font-medium sm:min-h-[50px] sm:gap-2 sm:text-[15px]"
              >
                <History className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{s.quickHistory}</span>
              </button>
              <button
                type="button"
                onClick={() => setRemindOpen(true)}
                className="vm-quick-btn inline-flex min-h-[48px] items-center justify-center gap-1.5 px-2.5 text-[14px] font-medium sm:min-h-[50px] sm:gap-2 sm:text-[15px]"
              >
                <Bell className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{s.quickRemind}</span>
              </button>
              <BillScanButton
                memory={memory}
                disabled={controlsDisabled}
                triggerLabel={s.quickBillScan}
                triggerClassName="vm-quick-btn inline-flex min-h-[48px] items-center justify-center gap-1.5 px-2.5 text-[14px] font-medium disabled:opacity-50 sm:min-h-[50px] sm:gap-2 sm:text-[15px]"
              />
            </div>
          </GlassCard>

          {/* Right column (above on phone order): Receipt cards + live stats */}
          <div className="space-y-4">
            <div className="space-y-3" aria-live="polite" aria-relevant="additions">
              {latestReply ? (
                latestReply.kind === 'confirm' ? (
                  <ConfirmCard
                    key={latestReply.id}
                    msg={latestReply}
                    isLatestActive={latestReply.id === lastSavedId && !latestReply.undone}
                    paused={Boolean(pending)}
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
                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    className="ds-tap inline-flex items-center gap-1.5 rounded-[var(--radius-btn)] border px-3.5 text-xs font-medium"
                    style={{
                      borderColor: 'var(--hairline)',
                      background: 'var(--surface)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {showHistory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    {showHistory ? s.historyHide : s.historyToggle(olderMsgs.length)}
                  </button>
                </div>
              )}

              {showHistory && olderMsgs.length > 0 && (
                <div
                  className="ds-scroll max-h-64 space-y-2.5 overflow-y-auto rounded-[var(--radius-lg)] border p-3"
                  style={{ borderColor: 'var(--hairline)', background: 'var(--wash)' }}
                >
                  {olderMsgs.map((m) =>
                    m.kind === 'user' ? (
                      <div key={m.id} className="text-right text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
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

            <LastEntryCard />
            <CounterStats />
          </div>
        </div>
      </div>

      <HistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} msgs={msgs} lastSavedId={lastSavedId} />
      <RemindModal open={remindOpen} onClose={() => setRemindOpen(false)} memory={memory} />
      {pending && <PakkaSheet env={pending} />}
    </div>
  );
}
