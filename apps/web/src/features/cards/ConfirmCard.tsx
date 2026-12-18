// OWNER: Tirth (apps/web). ConfirmCard with frost reveal, CountUp amount, staggered splits, cardTime(env), UndoRing, collapse & undone stamp.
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
import type { EngineMsg } from '../engine/store';
import { requestUndo } from '../engine/useEngine';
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

  const time = msg.env ? cardTime(msg.env) : '';
  const meta = s.parsedMeta(msg.ms, msg.env?.layer);
  const splits = msg.env && 'splits' in msg.env.action ? msg.env.action.splits : [];
  const total =
    msg.env && 'total' in msg.env.action
      ? msg.env.action.total
      : msg.env && 'amount' in msg.env.action
        ? msg.env.action.amount
        : undefined;

  const isIn = msg.env?.action.intent === 'payment_in';
  const isOut = msg.env?.action.intent === 'payment_out' || msg.env?.action.intent === 'purchase';
  const hasUdhaar = splits.some((sp) => sp.method === 'udhaar' && sp.amount > 0);
  const accent = msg.undone
    ? 'var(--ink-muted)'
    : isIn
      ? 'var(--received)'
      : isOut || hasUdhaar
        ? 'var(--due)'
        : 'var(--accent)';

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
    <div className="ds-collapse" data-collapsed={shouldCollapse ? 'true' : 'false'}>
      <div>
        <Surface
          variant="frost"
          className={`ds-reveal ds-hover-lift overflow-hidden ${msg.undone ? 'opacity-70' : ''}`}
          style={{ borderLeftWidth: '4px', borderLeftColor: accent }}
        >
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={msg.undone ? 'neutral' : isIn ? 'received' : isOut || hasUdhaar ? 'due' : 'accent'}>
                    {msg.undone ? s.undoneBadge : s.savedPrefix}
                  </Badge>
                  {time && (
                    <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {time}
                    </span>
                  )}
                </div>
                <p
                  className={`mt-1.5 text-sm font-semibold leading-relaxed ${msg.undone ? 'line-through' : ''}`}
                  style={{ color: 'var(--ink)' }}
                >
                  {msg.text}
                </p>
              </div>
              {total !== undefined && total > 0 && (
                <div className={`ds-display ds-money ds-stamp shrink-0 text-xl font-semibold ${msg.undone ? 'line-through' : ''}`} style={{ color: accent }}>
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
                        animationDelay: `${i * 55}ms`,
                        background: isDue ? 'var(--due-soft)' : 'var(--surface-2)',
                        borderColor: isDue ? 'var(--due)' : 'var(--line)',
                        color: isDue ? 'var(--due)' : 'var(--ink)',
                      }}
                    >
                      {methodIcon(sp.method)}
                      <span>
                        {methodLabel(sp.method)} ₹{Math.round(sp.amount).toLocaleString('en-IN')}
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
              <span className="truncate">{meta}</span>
              {!msg.undone && isLatestActive && (
                <UndoRing
                  savedAt={msg.savedAt}
                  onUndo={requestUndo}
                  onExpire={() => {
                    if (allowAutoCollapse) setCollapsed(true);
                  }}
                />
              )}
            </div>
          </div>
        </Surface>
      </div>
    </div>
  );
}
