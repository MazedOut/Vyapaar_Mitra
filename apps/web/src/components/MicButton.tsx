// OWNER: Tirth (apps/web). Big mic button + typed fallback.
import { useState } from 'react';
import { useSpeech, type Lang } from '../hooks/useSpeech';
import { t } from '../i18n/strings';

export function MicButton({ lang, onText }: { lang: Lang; onText: (s: string) => void }) {
  const [typed, setTyped] = useState('');
  const speech = useSpeech(onText);
  return (
    <div>
      {speech.interim && <div className="px-4 italic text-gray-500">{speech.interim}…</div>}
      <form className="flex gap-2 p-3" onSubmit={e => { e.preventDefault(); onText(typed); setTyped(''); }}>
        <input value={typed} onChange={e => setTyped(e.target.value)} placeholder={t.typeHere} className="flex-1 rounded-full border px-4" />
        <button type="button" aria-label="mic" onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
          className={`h-16 w-16 rounded-full text-2xl text-white ${speech.listening ? 'animate-pulse bg-red-600' : 'bg-orange-600'}`}>🎤</button>
      </form>
    </div>
  );
}
