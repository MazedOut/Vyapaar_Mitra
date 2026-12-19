// OWNER: Tirth (apps/web). Parchment receipt ConfirmCard: hairline frame, 3D floating serif amount, quiet split chips, Badlo/LearnedHints & paused UndoRing.
import { useState } from 'react';
import { cardTime } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { CountUp } from '../../design/motion/CountUp';
import {
  Badge,
  CardMark,
  CashMark,
  Surface,
  UdhaarMark,
  UpiMark,
} from '../../design/primitives';
import { formatInr } from '../../i18n/strings';
import { useEngineState, type EngineMsg } from '../engine/store';
import { canFixCard, fixCard, requestUndo } from '../engine/useEngine';
import { EditEntry } from '../learning/EditEntry';
import { LearnedHints } from '../learning/LearnedHints';
import { UndoRing } from './UndoRing';

export function ConfirmCard({
  msg,
  isLatestActive,
  paused = false,
}: {
  msg: EngineMsg;
  isLatestActive: boolean;
  paused?: boolean;
}) {
  const { strings: s } = useApp();
  const [editing, setEditing] = useState(false);
  const { memory, busy } = useEngineState();
  const fixable = canFixCard(msg);
  const time = msg.env ? cardTime(msg.env) : '';
  const istDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const entryDate =
    msg.env?.at && istDay(msg.env.at) !== istDay(new Date().toISOString())
      ? new Date(msg.env.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
      : '';
  const meta = import.meta.env.DEV ? s.parsedMeta(msg.ms, msg.env?.layer) : '';
  const splits = msg.env && 'splits' in msg.env.action ? msg.env.action.splits : [];
  const total =
    msg.env && 'total' in msg.env.action
      ? msg.env.action.total
      : msg.env && 'amount' in msg.env.action
        ? msg.env.action.amount
        : undefined;

  const party = msg.env && 'party' in msg.env.action ? msg.env.action.party?.name : undefined;
  const isIn = msg.env?.action.intent === 'payment_in';
  const isOut = msg.env?.action.intent === 'payment_out' || msg.env?.action.intent === 'purchase';
  const hasUdhaar = splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0);
  const amountColor = msg.undone
    ? 'var(--text-muted)'
    : isIn
      ? 'var(--received)'
      : isOut || hasUdhaar
        ? 'var(--due)'
        : 'var(--received)';

  const methodIcon = (m: 'upi' | 'cash' | 'card' | 'udhaar') => {
    switch (m) {
      case 'upi': return <UpiMark className="h-3.5 w-3.5" />;
      case 'cash': return <CashMark className="h-3.5 w-3.5" />;
      case 'card': return <CardMark className="h-3.5 w-3.5" />;
      case 'udhaar': return <UdhaarMark className="h-3.5 w-3.5" />;
    }
  };

  const methodLabel = (m: 'upi' | 'cash' | 'card' | 'udhaar') => {
    switch (m) {
      case 'upi': return s.methodUpi;
      case 'cash': return s.methodCash;
      case 'card': return s.methodCard;
      case 'udhaar': return s.methodUdhaar;
    }
  };

  return (
    <div style={{ perspective: '1000px' }}>
      <Surface variant="solid" className="receipt kj-tilt ds-sheet-up p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: amountColor }}
                aria-hidden="true"
              />
              <Badge
                className={msg.undone ? 'ds-stamp' : ''}
                tone={msg.undone ? 'neutral' : isIn ? 'received' : isOut || hasUdhaar ? 'due' : 'accent'}
              >
                {msg.undone ? s.undoneBadge : s.savedPrefix}
              </Badge>
              {time && (
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {time}
                </span>
              )}
              {entryDate && (
                <span
                  className="rounded border px-1.5 py-0.5 text-[11px] font-medium"
                  style={{ borderColor: 'var(--hairline)', color: 'var(--text-muted)' }}
                >
                  {entryDate}
                </span>
              )}
              {msg.env?.source === 'text' && (
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  typed
                </span>
              )}
            </div>
            {party && (
              <h2
                className={`kj-serif mt-2.5 text-2xl ${msg.undone ? 'line-through' : ''}`}
                style={{ color: 'var(--text)' }}
              >
                {party}
              </h2>
            )}
            <p
              className={`mt-1 text-sm leading-relaxed ${msg.undone ? 'line-through' : ''}`}
              style={{ color: 'var(--text-body)' }}
            >
              {msg.text}
            </p>
            {msg.env && !msg.undone && (
              <LearnedHints env={msg.env} disabled={busy} onApply={fixable ? (edits) => void fixCard(msg, edits) : undefined} />
            )}
          </div>

          {total !== undefined && total > 0 && (
            <div
              className={`kj-serif ds-money receipt-total shrink-0 ${msg.undone ? 'line-through' : ''}`}
              style={{ color: amountColor, transform: 'translateZ(20px)' }}
            >
              <CountUp value={total} />
            </div>
          )}
        </div>

        {splits.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {splits.map((sp, i) => (
              <span
                key={`${sp.method}-${i}`}
                className="ds-money inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
                style={{
                  background: 'var(--wash)',
                  borderColor: 'var(--hairline)',
                  color: sp.method === 'udhaar' ? 'var(--due)' : 'var(--text-body)',
                }}
              >
                {methodIcon(sp.method)}
                <span>
                  {methodLabel(sp.method)} {formatInr(sp.amount)}
                </span>
              </span>
            ))}
          </div>
        )}

        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"
          style={{ borderColor: 'var(--hairline)', color: 'var(--text-muted)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {meta && <span>{meta}</span>}
            {fixable && !editing && (
              <button
                type="button"
                className="ds-tap rounded-[var(--radius-btn)] border px-3 text-xs font-medium"
                style={{ borderColor: 'var(--outline-strong)', color: 'var(--text)' }}
                onClick={() => setEditing(true)}
              >
                {s.editEntry}
              </button>
            )}
          </div>
          {!msg.undone && isLatestActive && (
            <UndoRing
              savedAt={msg.savedAt}
              paused={paused}
              onUndo={requestUndo}
            />
          )}
        </div>

        {editing && fixable && msg.env && memory && (
          <EditEntry
            env={msg.env}
            memory={memory}
            busy={busy}
            onCancel={() => setEditing(false)}
            onSave={(edits) => void fixCard(msg, edits).then((ok) => ok && setEditing(false))}
          />
        )}
      </Surface>
    </div>
  );
}
