// OWNER: Tirth (apps/web). Mic + chat. The main screen.
import { useState } from 'react';
import { useStore } from '../state/store';
import { useEngine, handle } from '../hooks/useEngine';
import { ChatList } from '../components/ChatList';
import { PakkaDialog } from '../components/PakkaDialog';
import { MicButton } from '../components/MicButton';
import type { Lang } from '../hooks/useSpeech';

export default function Home() {
  const { msgs, pending } = useStore();
  const { ready } = useEngine();
  const [lang, setLang] = useState<Lang>('hi-IN');
  return (
    <div className="flex h-full flex-col">
      <div className="flex justify-end p-2">
        <select value={lang} onChange={e => setLang(e.target.value as Lang)} className="rounded border px-2">
          <option value="hi-IN">हिंदी</option><option value="gu-IN">ગુજરાતી</option><option value="en-IN">Hinglish</option>
        </select>
      </div>
      <div className="flex-1 overflow-y-auto"><ChatList msgs={msgs} /></div>
      {pending && <PakkaDialog env={pending} />}
      {ready ? <MicButton lang={lang} onText={handle} /> : <p className="p-4 text-center">Loading…</p>}
    </div>
  );
}
