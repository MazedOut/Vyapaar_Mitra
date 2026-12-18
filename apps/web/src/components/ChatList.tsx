// OWNER: Tirth (apps/web). Chat bubbles; Mitra's saved entries render as ConfirmCard.
import type { Msg } from '../state/store';
import { ConfirmCard } from './ConfirmCard';

export function ChatList({ msgs }: { msgs: Msg[] }) {
  return (
    <div className="space-y-2 p-3">
      {msgs.map((m, i) => m.saved ? <ConfirmCard key={i} msg={m} /> : (
        <div key={i} className={`rounded-xl p-3 ${m.who === 'me' ? 'ml-10 bg-white' : 'mr-10 bg-orange-100'}`}>
          {m.text}
          {m.link && <a className="mt-2 block font-semibold text-green-700" href={m.link} target="_blank" rel="noreferrer">WhatsApp pe bhejo</a>}
        </div>
      ))}
    </div>
  );
}
