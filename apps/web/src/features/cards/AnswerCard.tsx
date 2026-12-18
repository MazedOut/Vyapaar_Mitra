// OWNER: Tirth (apps/web). AnswerCard for balance replies, summaries, WhatsApp reminders, notes & errors.
import { ExternalLink } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { Badge, Surface } from '../../design/primitives';
import type { EngineMsg } from '../engine/store';

export function AnswerCard({ msg }: { msg: EngineMsg }) {
  const { strings: s } = useApp();
  const isError = msg.kind === 'error';
  const isNote = msg.kind === 'note';
  const meta = s.parsedMeta(msg.ms, msg.env?.layer);

  return (
    <Surface
      variant={isError ? 'solid' : 'frost'}
      className="ds-reveal p-3.5"
      style={{
        borderColor: isError ? 'var(--due)' : 'var(--line)',
        background: isError ? 'var(--due-soft)' : undefined,
      }}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <Badge tone={isError ? 'due' : isNote ? 'seal' : 'accent'}>
          {isError ? s.mitraLabel : isNote ? s.notePrefix : s.answerPrefix}
        </Badge>
        {meta && (
          <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {meta}
          </span>
        )}
      </div>
      <p className="text-sm font-medium leading-relaxed" style={{ color: isError ? 'var(--due)' : 'var(--ink)' }}>
        {msg.text}
      </p>
      {msg.link && (
        <a
          href={msg.link}
          target="_blank"
          rel="noreferrer"
          className="ds-tap mt-3 inline-flex items-center gap-2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold transition-transform active:scale-95"
          style={{ background: 'var(--received)', color: 'var(--ink-inverse)' }}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {s.sendWhatsApp}
        </a>
      )}
    </Surface>
  );
}
