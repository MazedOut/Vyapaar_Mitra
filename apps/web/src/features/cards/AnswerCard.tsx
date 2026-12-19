// OWNER: Tirth (apps/web). AnswerCard for balance replies, summaries, WhatsApp reminders, notes & errors.
import { ExternalLink } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Badge, Surface } from '../../design/primitives';
import { useEngineState, type EngineMsg } from '../engine/store';
import { pickNameOption } from '../engine/useEngine';

export function AnswerCard({ msg }: { msg: EngineMsg }) {
  const { strings: s } = useApp();
  const { busy } = useEngineState();
  const isError = msg.kind === 'error';
  const isNote = msg.kind === 'note';
  const meta = import.meta.env.DEV ? s.parsedMeta(msg.ms, msg.env?.layer) : '';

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
      {msg.options && msg.options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested names">
          {msg.options.map((opt) => (
            <button
              key={`${opt.partyId}-${opt.label}`}
              type="button"
              disabled={busy}
              onClick={() => void pickNameOption(opt)}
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
      {(() => {
        const wa = msg.links?.whatsapp ?? msg.link;
        const buttons = [
          wa && { href: wa, label: s.sendWhatsApp, bg: 'var(--received-soft)', fg: 'var(--received)' },
          msg.links?.upi && { href: msg.links.upi, label: s.payUpi, bg: 'var(--accent-soft, var(--seal-soft))', fg: 'var(--ink)' },
          msg.links?.khata && { href: msg.links.khata, label: s.openKhata, bg: 'var(--seal-soft)', fg: 'var(--seal)' },
        ].filter(Boolean) as { href: string; label: string; bg: string; fg: string }[];
        if (!buttons.length) return null;
        return (
          <div className="mt-3 flex flex-wrap gap-2">
            {buttons.map((b) => (
              <a
                key={b.label}
                href={b.href}
                target="_blank"
                rel="noreferrer"
                className="ds-tap inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
                style={{ background: b.bg, color: b.fg }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {b.label}
              </a>
            ))}
          </div>
        );
      })()}
    </Surface>
  );
}
