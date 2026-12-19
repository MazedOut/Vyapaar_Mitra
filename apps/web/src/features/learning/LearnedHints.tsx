// OWNER: Tirth (apps/web). Written by Yash's agent for the learning task (19 Dec 2026), logged in docs/qa/BUGS.md.
// On a card: "Sikh liya ✓ muna = Suresh Shah" when the parser used a trusted learned word, and one-tap
// suggestions ("muna" = Suresh Shah?) for words corrected once. Tapping one is the second correction.
import { editsFromSuggestion, type CardEdits, type Envelope } from '@vyapaar/core';
import { useApp } from '../../app/Providers';

export function LearnedHints({ env, onApply, disabled }: { env: Envelope; onApply?: (edits: CardEdits) => void; disabled?: boolean }) {
  const { strings: s } = useApp();
  const learned = env.learned ?? [];
  const suggestions = onApply ? env.suggestions ?? [] : [];
  if (!learned.length && !suggestions.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" data-testid="learned-hints">
      {learned.length > 0 && (
        <span className="font-semibold" style={{ color: 'var(--received)' }}>
          {s.learnedBadge} {learned.map(u => `${u.phrase} = ${u.label ?? u.value}`).join(', ')}
        </span>
      )}
      {suggestions.map(sg => (
        <button
          key={`${sg.field}-${sg.index ?? ''}-${sg.value}`}
          type="button"
          className="rounded-full border px-2.5 py-1 font-semibold"
          style={{ borderColor: 'var(--seal-rim)', color: 'var(--seal)' }}
          disabled={disabled}
          onClick={() => onApply?.(editsFromSuggestion(env, sg))}
        >
          {s.suggestionAsk(sg.phrase, sg.label ?? sg.value)}
        </button>
      ))}
    </div>
  );
}
