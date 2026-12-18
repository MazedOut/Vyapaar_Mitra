// OWNER: Tirth (apps/web). "Pakka?" confirmation before risky saves.
import { confirmQuestion, type Envelope } from '@vyapaar/core';
import { store } from '../state/store';
import { act } from '../hooks/useEngine';
import { t } from '../i18n/strings';

export function PakkaDialog({ env }: { env: Envelope }) {
  return (
    <div className="m-3 rounded-xl border-2 border-orange-500 bg-white p-4">
      <p className="font-semibold">{confirmQuestion(env)}</p>
      <div className="mt-3 flex gap-3">
        <button className="flex-1 rounded bg-green-600 p-3 text-white" onClick={() => { store.set({ pending: undefined }); act(env); }}>{t.yes}</button>
        <button className="flex-1 rounded bg-gray-200 p-3" onClick={() => store.set({ pending: undefined })}>{t.no}</button>
      </div>
    </div>
  );
}
