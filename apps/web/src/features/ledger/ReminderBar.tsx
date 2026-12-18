// OWNER: Tirth (apps/web). Sticky ReminderBar with WhatsApp link & lazy UPI QR toggle.
import { ExternalLink, QrCode } from 'lucide-react';
import { reminderFor } from '../parties/reminder';
import type { PartyBalance, ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Button, Surface } from '../../design/primitives';

export function ReminderBar({
  party,
  memory,
  showQr,
  onToggleQr,
}: {
  party: PartyBalance;
  memory: ShopMemory;
  showQr: boolean;
  onToggleQr: () => void;
}) {
  const { strings: s } = useApp();
  if (party.balance <= 0) return null;

  const waHref = reminderFor(party, memory, s);

  return (
    <div className="sticky reminder bottom-0 mx-auto w-full max-w-2xl z-10 px-3 pb-3 pt-2">
      <Surface variant="elevated" className="flex flex-wrap items-center gap-2 p-2.5">
        {waHref ? (
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="ds-tap inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2.5 text-xs font-semibold transition-transform active:scale-95 sm:text-sm"
            style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
          >
            <ExternalLink className="h-4 w-4 shrink-0" />
            {s.sendWhatsApp}
          </a>
        ) : (
          <span className="flex-1 px-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {s.missingPhoneHint}
          </span>
        )}

        <Button variant="outline" className="flex-1 whitespace-nowrap px-3 text-xs sm:text-sm" onClick={onToggleQr}>
          <QrCode className="h-4 w-4 shrink-0" />
          {showQr ? s.hideUpiQr : s.showUpiQr}
        </Button>
      </Surface>
    </div>
  );
}
