// OWNER: Tirth (apps/web). ConfirmCard with frost reveal, CountUp amount, staggered splits, cardTime(env), UndoRing, collapse & undone stamp.
import { useCallback, useState } from 'react';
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
import { useEngineState, type EngineMsg } from '../engine/store';
import { canFixCard, fixCard, requestUndo } from '../engine/useEngine';
import { EditEntry } from '../learning/EditEntry';
import { LearnedHints } from '../learning/LearnedHints';
import { formatInr } from '../../i18n/strings';
import { UndoRing } from './UndoRing';

export function ConfirmCard({
  msg,
  isLatestActive,
  allowAutoCollapse = false,
}: {
  msg: EngineMsg;
  isLatestActive: boolean;
  allowAutoCollapse?: boolean;
}) {
  const { strings: s } = useApp();
  const [collapsed, setCollapsed] = useState(false);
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
  const handleExpire = useCallback(() => {
    if (allowAutoCollapse) setCollapsed(true);
  }, [allowAutoCollapse]);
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
  const accent = msg.undone
    ? 'var(--ink-muted)'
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

  const shouldCollapse = allowAutoCollapse && collapsed && !msg.undone;

  return (
    <div className="ds-collapse" inert={shouldCollapse} data-collapsed={shouldCollapse ? 'true' : 'false'}>
      <div>
        <Surface
          variant="frost"
          className={`receipt ds-sheet-up overflow-hidden ${hasUdhaar ? 'credit-pulse' : ''}`}
          style={{ borderLeftWidth: '4px', borderLeftColor: accent }}
        >
          <div className="p-4">
            <div className="flex flex-col gap-1">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className={msg.undone ? "ds-stamp -rotate-6" : ""} tone={msg.undone ? 'neutral' : isIn ? 'received' : isOut || hasUdhaar ? 'due' : 'accent'}>
                    {msg.undone ? s.undoneBadge : s.savedPrefix}
                  </Badge>
                  {time && (
                    <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {time}
                    </span>
                  )}
                  {entryDate && (
                    <span className="rounded border px-1.5 py-0.5 text-[11px] font-medium" style={{ borderColor: 'var(--line)', color: 'var(--ink-muted)' }}>
                      {entryDate}
                    </span>
                  )}
                  {msg.env?.source === 'text' && (
                    <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      typed
                    </span>
                  )}
                </div>
                {party && <h2 className={`mt-2 text-2xl font-semibold ${msg.undone ? 'line-through' : ''}`}>{party}</h2>}
                <p
                  className={`mt-1.5 text-sm font-semibold leading-relaxed ${msg.undone ? 'line-through' : ''}`}
                  style={{ color: 'var(--ink)' }}
                >
                  {msg.text}
                </p>
                {msg.env && !msg.undone && (
                  <LearnedHints env={msg.env} disabled={busy} onApply={fixable ? (edits) => void fixCard(msg, edits) : undefined} />
                )}
              </div>
              {total !== undefined && total > 0 && (
                <div className={`ds-money receipt-total font-semibold ${msg.undone ? 'line-through' : ''}`} style={{ color: accent }}>
                  <CountUp value={total} />
                </div>
              )}
            </div>

            {splits.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {splits.map((sp, i) => {
                  const isDue = sp.method === 'udhaar';
                  return (
                    <span
                      key={`${sp.method}-${i}`}
                      className="ds-stamp ds-money inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold"
                      style={{
                        animationDelay: `${i * 40}ms`,
                        background: isDue ? 'var(--due-soft)' : 'var(--surface-2)',
                        borderColor: isDue ? 'var(--due)' : 'var(--line)',
                        color: isDue ? 'var(--due)' : 'var(--ink)',
                      }}
                    >
                      {methodIcon(sp.method)}
                      <span>
                        {methodLabel(sp.method)} {formatInr(sp.amount)}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}

            <div
              className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5 text-xs"
              style={{ borderColor: 'var(--line-subtle)', color: 'var(--ink-muted)' }}
            >
              {meta ? <span className="rounded-full bg-[var(--surface-2)] px-3 py-1">{meta}</span> : <span />}
              {fixable && !editing && (
                <button type="button" className="rounded-full border px-3 py-1 font-semibold" style={{ borderColor: 'var(--line)', color: 'var(--ink)' }} onClick={() => setEditing(true)}>
                  {s.editEntry}
                </button>
              )}
              {!msg.undone && isLatestActive && (
                <UndoRing
                  savedAt={msg.savedAt}
                  onUndo={requestUndo}
                  onExpire={handleExpire}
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
          </div>
        </Surface>
      </div>
    </div>
  );
}
