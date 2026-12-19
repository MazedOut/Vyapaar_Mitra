// OWNER: Tirth (apps/web). AnswerCard for balance replies, summaries, WhatsApp reminders, notes & errors.
import { lazy, Suspense, useId, useState } from 'react';
import { Check, Copy, ExternalLink, QrCode, X } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Amount, Badge, Button, Sheet, Surface } from '../../design/primitives';
import type { EngineMsg } from '../engine/store';

const LazyQr = lazy(async () => ({ default: (await import('qrcode.react')).QRCodeSVG }));

function parseUpi(uri: string): { upiId: string; amount: number } {
  try {
    const u = new URL(uri);
    const amount = Number(u.searchParams.get('am') ?? '');
    return { upiId: u.searchParams.get('pa') ?? '', amount: Number.isFinite(amount) && amount > 0 ? amount : 0 };
  } catch {
    return { upiId: '', amount: 0 };
  }
}

export function AnswerCard({ msg }: { msg: EngineMsg }) {
  const { strings: s } = useApp();
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const titleId = useId();
  const isError = msg.kind === 'error';
  const isNote = msg.kind === 'note';
  const meta = import.meta.env.DEV ? s.parsedMeta(msg.ms, msg.env?.layer) : '';
  const upiHref = msg.links?.upi;
  const upiInfo = upiHref ? parseUpi(upiHref) : { upiId: '', amount: 0 };

  function copyUpi() {
    if (!upiInfo.upiId) return;
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    };
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = upiInfo.upiId;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch {
        // Ignore clipboard errors in restricted browsers.
      }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(upiInfo.upiId).then(done, fallback);
    } else {
      fallback();
    }
  }

  return (
    <Surface
      variant="solid"
      className="ds-reveal p-3.5"
      style={{
        borderColor: isError ? 'var(--due)' : 'var(--line)',
        background: isError ? 'var(--due-soft)' : undefined,
      }}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <Badge tone={isError ? 'due' : isNote || msg.isAdvice ? 'seal' : 'accent'}>
          {isError ? s.mitraLabel : msg.label ? msg.label : isNote ? s.notePrefix : msg.env?.action.intent === 'advice' ? 'Salah' : s.answerPrefix}
        </Badge>
        {meta && (
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            {meta}
          </span>
        )}
      </div>
      <p className="whitespace-pre-line text-sm font-medium leading-relaxed" style={{ color: isError ? 'var(--due)' : 'var(--ink)' }}>
        {msg.text}
      </p>
      {(() => {
        const wa = msg.links?.whatsapp ?? msg.link;
        const khata = msg.links?.khata;
        if (!wa && !upiHref && !khata) return null;
        return (
          <div className="mt-3 flex flex-wrap gap-2">
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="ds-tap inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ background: 'var(--received-soft)', color: 'var(--received)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {s.sendWhatsApp}
              </a>
            )}
            {upiHref && (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="ds-tap inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ background: 'var(--accent-soft, var(--seal-soft))', color: 'var(--ink)' }}
              >
                <QrCode className="h-3.5 w-3.5" />
                {s.payUpi}
              </button>
            )}
            {khata && (
              <a
                href={khata}
                target="_blank"
                rel="noreferrer"
                className="ds-tap inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ background: 'var(--seal-soft)', color: 'var(--seal)' }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {s.openKhata}
              </a>
            )}
          </div>
        );
      })()}

      {upiHref && (
        <Sheet open={qrOpen} onClose={() => setQrOpen(false)} labelledBy={titleId}>
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex w-full items-center justify-between gap-2">
              <h3 id={titleId} className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                {s.upiQrTitle}
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label={s.close}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full"
                style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className="rounded-[var(--radius-md)] border p-3"
              style={{ background: 'var(--qr-paper)', borderColor: 'var(--line)' }}
            >
              <Suspense fallback={<div className="flex h-[188px] w-[188px] items-center justify-center text-xs">{s.loading}</div>}>
                <LazyQr value={upiHref} size={188} marginSize={2} level="M" fgColor="var(--qr-ink)" bgColor="var(--qr-paper)" />
              </Suspense>
            </div>
            {upiInfo.amount > 0 && <Amount value={upiInfo.amount} size="xl" />}
            {upiInfo.upiId && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="rounded-lg border px-2.5 py-1.5 font-mono text-xs" style={{ borderColor: 'var(--line)', color: 'var(--ink-muted)' }}>
                  {upiInfo.upiId}
                </span>
                <Button variant="outline" className="min-h-[36px] px-3 py-1.5 text-xs" onClick={copyUpi}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? s.upiCopied : s.copyUpi}
                </Button>
              </div>
            )}
            <a
              href={upiHref}
              className="ds-tap inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-transform active:scale-95"
              style={{ background: 'var(--dark-fill)', color: 'var(--dark-on-fill)' }}
            >
              <ExternalLink className="h-4 w-4" />
              {s.openUpiApp}
            </a>
          </div>
        </Sheet>
      )}
    </Surface>
  );
}
