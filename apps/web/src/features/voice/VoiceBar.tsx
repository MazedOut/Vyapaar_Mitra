// OWNER: Tirth (apps/web). Unified frosted pill typed-input bar with keyboard icon, circular send button, IME safety & speech alerts.
import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { Keyboard, Loader2, Send, X } from 'lucide-react';
import { useApp } from '../../app/Providers';
import type { SpeechError } from './useSpeech';

export function VoiceBar({
  supported,
  error,
  onClearError,
  disabled = false,
  submitting = false,
  draft,
  onDraftChange,
  onSubmitText,
}: {
  supported: boolean;
  error: SpeechError | null;
  onClearError: () => void;
  disabled?: boolean;
  submitting?: boolean;
  draft?: string;
  onDraftChange?: (value: string) => void;
  onSubmitText: (text: string) => boolean | void | Promise<boolean | void>;
}) {
  const { strings: s } = useApp();
  const [localTyped, setLocalTyped] = useState('');
  const typed = draft !== undefined ? draft : localTyped;
  const setTyped = onDraftChange ?? setLocalTyped;
  const hasText = typed.trim().length > 0;

  const errText = (code: SpeechError) => {
    switch (code) {
      case 'permission': return s.micErrPermission;
      case 'network': return s.micErrNetwork;
      case 'no_match': return s.micErrNoMatch;
      case 'silence': return s.micErrSilence;
      default: return s.micErrGeneric;
    }
  };

  const submitValue = async () => {
    const cleaned = typed.trim();
    if (!cleaned || disabled || submitting) return;
    onClearError();
    try {
      const ok = await onSubmitText(cleaned);
      if (ok !== false) setTyped('');
    } catch {
      // Preserve typed text if submission fails.
    }
  };

  const handleSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    void submitValue();
  };

  const handleKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    // Respect IME composition for Hindi/Gujarati input; Enter submits cleanly otherwise.
    if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      void submitValue();
    }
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
        className="vm-input-pill flex h-[54px] w-full items-center gap-2 pl-4 pr-[6px] sm:h-[60px] sm:gap-2.5 sm:pl-5 sm:pr-[7px]"
      >
        <Keyboard
          className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5"
          strokeWidth={1.75}
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <input
          type="text"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={s.inputPlaceholder}
          aria-label={s.inputPlaceholder}
          disabled={disabled || submitting}
          autoComplete="off"
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14.5px] font-normal outline-none focus-visible:outline-none disabled:opacity-60 sm:text-[16px]"
          style={{ color: 'var(--text)' }}
        />
        <button
          type="submit"
          disabled={disabled || submitting || !hasText}
          aria-label={s.send}
          className="vm-input-send grid h-[44px] w-[44px] shrink-0 place-items-center disabled:opacity-45 sm:h-[46px] sm:w-[46px]"
        >
          {submitting ? (
            <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.9} aria-hidden="true" />
          ) : (
            <Send className="h-[19px] w-[19px]" strokeWidth={1.85} aria-hidden="true" />
          )}
        </button>
      </form>
    </div>
  );
}
