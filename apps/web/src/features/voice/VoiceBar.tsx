// OWNER: Tirth (apps/web). Slim frosted typed-input bar with lifted draft state and speech error alerts.
import { useState, type FormEvent } from 'react';
import { SendHorizontal, X } from 'lucide-react';
import { useApp } from '../../app/Providers';
import type { SpeechError } from './useSpeech';

export function VoiceBar({
  supported,
  error,
  onClearError,
  disabled = false,
  draft,
  onDraftChange,
  onSubmitText,
}: {
  supported: boolean;
  error: SpeechError | null;
  onClearError: () => void;
  disabled?: boolean;
  draft?: string;
  onDraftChange?: (value: string) => void;
  onSubmitText: (text: string) => void;
}) {
  const { strings: s } = useApp();
  const [localTyped, setLocalTyped] = useState('');
  const typed = draft !== undefined ? draft : localTyped;
  const setTyped = onDraftChange ?? setLocalTyped;

  const errText = (code: SpeechError) => {
    switch (code) {
      case 'permission': return s.micErrPermission;
      case 'network': return s.micErrNetwork;
      case 'no_match': return s.micErrNoMatch;
      case 'silence': return s.micErrSilence;
      default: return s.micErrGeneric;
    }
  };

  const handleSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    const cleaned = typed.trim();
    if (!cleaned || disabled) return;
    onClearError();
    onSubmitText(cleaned);
    setTyped('');
  };

  return (
    <div className="w-full space-y-2">
      {!supported && (
        <p
          className="rounded-[var(--radius-sm)] border px-3 py-2 text-center text-xs"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--line)', color: 'var(--ink-muted)' }}
        >
          {s.micUnsupported}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs"
          style={{ background: 'var(--due-soft)', borderColor: 'var(--due)', color: 'var(--due)' }}
        >
          <span>{errText(error)}</span>
          <button type="button" onClick={onClearError} aria-label={s.close} className="ds-tap grid shrink-0 place-items-center">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="ds-surface-frost flex items-center gap-2 rounded-full p-1.5 pl-4"
        style={{ borderRadius: 'var(--radius-pill)' }}
      >
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={s.typeHere}
          aria-label={s.typeHere}
          disabled={disabled}
          className="ds-tap min-w-0 flex-1 rounded-full bg-transparent text-base disabled:opacity-60"
          style={{ color: 'var(--ink)' }}
        />
        <button
          type="submit"
          disabled={disabled || typed.trim().length === 0}
          aria-label={s.send}
          className="ds-tap flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 disabled:cursor-default disabled:opacity-50"
          style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
        >
          <SendHorizontal className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
