// OWNER: Tirth (apps/web). Basic Daily Summary card with speechSynthesis (hi-IN) and WhatsApp share button.
import { useEffect, useState } from 'react';
import { MessageCircle, Square, Volume2, X } from 'lucide-react';
import type { DailySummaryResponse } from '@vyapaar/api-client';
import { formatInr } from '../../i18n/strings';

function pickHindiVoice(): SpeechSynthesisVoice | undefined {
  try {
    const voices = window.speechSynthesis.getVoices();
    return (
      voices.find((v) => v.lang.toLowerCase() === 'hi-in') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('hi'))
    );
  } catch {
    return undefined;
  }
}

export function DailySummaryCard({
  data,
  onClose,
}: {
  data: DailySummaryResponse;
  onClose?: () => void;
}) {
  const { summary } = data;
  const [speaking, setSpeaking] = useState(false);
  const ttsSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  useEffect(() => {
    return () => {
      if (ttsSupported) window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  const toggleSpeak = () => {
    if (!ttsSupported) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(data.summaryText.replace(/₹/g, 'rupaye '));
    u.lang = 'hi-IN';
    const voice = pickHindiVoice();
    if (voice) u.voice = voice;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <section
      aria-label="Daily summary"
      className="rounded-xl border p-4 space-y-3"
      style={{ background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--ink)' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Daily Summary — {summary.date}</h2>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {summary.entries} entries · source: {data.storage ?? 'demo'}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full border"
            style={{ borderColor: 'var(--line)' }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>Total collected</div>
          <div className="text-lg font-semibold">{formatInr(summary.total)}</div>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Cash {formatInr(summary.cash)} · UPI {formatInr(summary.upi)}
            {summary.card > 0 ? ` · Card ${formatInr(summary.card)}` : ''}
          </div>
        </div>

        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>Udhaar</div>
          <div className="text-sm font-medium">Given: {formatInr(summary.udhaarGiven)}</div>
          <div className="text-sm font-medium">Collected: {formatInr(summary.udhaarCollected)}</div>
        </div>

        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>Supplier payments</div>
          <div className="text-base font-semibold">{formatInr(summary.supplierPayments)}</div>
        </div>

        <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--line-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>Purchases received</div>
          <div className="text-base font-semibold">{formatInr(summary.purchasesTotal)}</div>
        </div>
      </div>

      <div className="space-y-1 text-xs">
        <div className="font-semibold">Items due for reorder ({summary.reorderDue.length})</div>
        {summary.reorderDue.length === 0 ? (
          <p style={{ color: 'var(--ink-muted)' }}>Abhi koi item due nahi hai.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {summary.reorderDue.map((item) => (
              <span
                key={item.itemId ?? item.name}
                className="rounded border px-2 py-0.5"
                style={{ borderColor: 'var(--due)', background: 'var(--due-soft)', color: 'var(--due)' }}
              >
                {item.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1 text-xs">
        <div className="font-semibold">Buy-price rises ({summary.buyPriceRises.length})</div>
        {summary.buyPriceRises.length === 0 ? (
          <p style={{ color: 'var(--ink-muted)' }}>Koi buy-price rise nahi.</p>
        ) : (
          <ul className="space-y-0.5">
            {summary.buyPriceRises.map((rise) => (
              <li key={rise.itemId} style={{ color: 'var(--due)' }}>
                {rise.itemName}: {formatInr(rise.previousPrice)} → {formatInr(rise.newPrice)}/{rise.unit} (+{rise.changePct}%)
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {ttsSupported && (
          <button
            type="button"
            onClick={toggleSpeak}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium"
            style={{ borderColor: 'var(--line)', color: 'var(--ink)' }}
          >
            {speaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {speaking ? 'Roko' : 'Sunao (hi-IN)'}
          </button>
        )}
        <a
          href={data.whatsappShareUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold"
          style={{ background: 'var(--received)', color: 'var(--ink-inverse)' }}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp share
        </a>
      </div>
    </section>
  );
}
