// OWNER: Tirth (apps/web). PakkaSheet: HoldSeal for big_amount, Yes/No buttons for other safety rules.
import { useEffect, useRef, useState } from 'react';
import { confirmQuestion, type Envelope } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { Button, PakkaSealMark, Sheet } from '../../design/primitives';
import { engineStore, useEngineState } from '../engine/store';
import { cancelPending, commitEnvelope, fixPending, pickNameOption } from '../engine/useEngine';
import { EditEntry } from '../learning/EditEntry';
import { LearnedHints } from '../learning/LearnedHints';
import { HoldSeal } from './HoldSeal';

export function PakkaSheet({ env }: { env: Envelope }) {
  const { strings: s } = useApp();
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const question = confirmQuestion(env) ?? s.pakkaDefault;
  const isBigAmount = env.confirmReasons.includes('big_amount');
  const [editing, setEditing] = useState(false);
  const { memory, busy, pendingOptions } = useEngineState();
  const editable = !!memory && env.action.intent !== 'undo';

  useEffect(() => {
    if (!isBigAmount) confirmRef.current?.focus();
  }, [isBigAmount]);

  const close = () => cancelPending();
  const confirm = () => {
    const { pending, pendingMs } = engineStore.get();
    if (env !== pending) return;
    engineStore.set({ pending: undefined, pendingMs: undefined, pendingId: undefined, pendingOptions: undefined });
    void commitEnvelope(env, pendingMs);
  };

  return (
    <Sheet open onClose={close} labelledBy="pakka-sheet-title" borderColor="var(--seal-rim)">
      <div className="flex items-start gap-3">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2"
          style={{ borderColor: 'var(--seal-rim)', background: 'var(--seal-soft)', color: 'var(--seal)' }}
        >
          <PakkaSealMark className="h-7 w-7" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="pakka-sheet-title" className="ds-display text-xl font-semibold" style={{ color: 'var(--seal)' }}>
            {s.pakkaTitle}
          </h2>
          <p className="ds-editorial mt-2 text-2xl leading-snug" style={{ color: 'var(--ink)' }}>
            {question}
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {s.pakkaHint}
          </p>
          <LearnedHints env={env} disabled={busy} onApply={(edits) => void fixPending(edits)} />
          {editable && !editing && (
            <button type="button" className="mt-2 rounded-full border px-3 py-1 text-xs font-semibold" style={{ borderColor: 'var(--line)', color: 'var(--ink)' }} onClick={() => setEditing(true)}>
              {s.editEntry}
            </button>
          )}
        </div>
      </div>
      {editing && memory && (
        <EditEntry env={env} memory={memory} busy={busy} onCancel={() => setEditing(false)} onSave={(edits) => void fixPending(edits)} />
      )}

      {pendingOptions && pendingOptions.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Choose existing customer">
          {pendingOptions.map((opt) => (
            <button
              key={`${opt.partyId}-${opt.label}`}
              type="button"
              disabled={busy}
              onClick={() => {
                sound.play('pakka');
                void pickNameOption(opt);
              }}
              className="ds-tap inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
              style={{
                borderColor: 'var(--accent, var(--seal-rim))',
                background: 'var(--accent-soft, var(--seal-soft))',
                color: 'var(--ink)',
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {isBigAmount ? (
        <div className="mt-4 space-y-3">
          <HoldSeal onConfirm={confirm} />
          <Button variant="outline" fullWidth onClick={close}>
            {s.no}
          </Button>
        </div>
      ) : (
        <div className="mt-5 flex gap-3">
          <Button variant="outline" fullWidth onClick={close}>
            {s.no}
          </Button>
          <Button
            ref={confirmRef}
            variant="primary"
            fullWidth
            onClick={() => {
              sound.play('pakka');
              confirm();
            }}
          >
            {s.yes}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
