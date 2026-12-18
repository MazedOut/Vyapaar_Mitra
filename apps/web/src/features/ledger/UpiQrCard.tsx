// OWNER: Tirth (apps/web). Lazy-loaded UPI QR card using qrcode.react and core upiLink().
import { QRCodeSVG } from 'qrcode.react';
import { upiLink, type ShopMemory } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Amount, Surface } from '../../design/primitives';

export default function UpiQrCard({
  memory,
  partyName,
  amount,
}: {
  memory: ShopMemory;
  partyName: string;
  amount: number;
}) {
  const { strings: s } = useApp();
  if (!memory.upiId) {
    return (
      <Surface variant="paper" className="p-4 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
        {s.upiQrMissing}
      </Surface>
    );
  }
  const href = upiLink(memory, amount, partyName);
  return (
    <Surface variant="frost" className="ds-reveal flex flex-col items-center gap-3 p-5 text-center">
      <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
        {s.upiQrTitle}
      </div>
      <div className="rounded-[var(--radius-md)] border p-3" style={{ background: 'var(--qr-paper)', borderColor: 'var(--line)' }}>
        <QRCodeSVG value={href} size={172} level="M" fgColor="var(--qr-ink)" bgColor="var(--qr-paper)" />
      </div>
      <Amount value={amount} size="xl" />
      <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
        {memory.upiId}
      </div>
    </Surface>
  );
}
