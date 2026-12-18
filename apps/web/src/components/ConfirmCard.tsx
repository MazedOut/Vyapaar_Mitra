// OWNER: Tirth (apps/web). Confirmation card with time, layer, speed and Undo.
import type { Msg } from '../state/store';
import { act } from '../hooks/useEngine';
import { t } from '../i18n/strings';

export function ConfirmCard({ msg }: { msg: Msg }) {
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return (
    <div className="mr-10 rounded-xl border-l-4 border-green-600 bg-white p-3 shadow">
      <div>{msg.text}</div>
      <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
        <span>{time} · {msg.env?.layer}{msg.ms !== undefined ? ` · ${msg.ms} ms` : ''}</span>
        <button className="font-semibold text-orange-700 underline" onClick={() => act({ ...msg.env!, action: { intent: 'undo' } })}>{t.undo}</button>
      </div>
    </div>
  );
}
