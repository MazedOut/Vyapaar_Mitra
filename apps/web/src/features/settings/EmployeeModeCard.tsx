// OWNER: Tirth (apps/web). Basic Employee Mode toggle + Owner PIN (4-6 digits) card for Settings.
import { useCallback, useEffect, useState } from 'react';
import { api, SHOP_ID } from '../../config';
import { Surface } from '../../design/primitives';

export function EmployeeModeCard() {
  const [employeeMode, setEmployeeMode] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [persisted, setPersisted] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [oldPin, setOldPin] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const st = await api.getSettings({ shopId: SHOP_ID });
      setEmployeeMode(st.employeeMode);
      setHasPin(st.hasPin);
      setPersisted(st.persisted);
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleEmployeeMode = async () => {
    setMsg(null);
    setErr(null);
    setBusy(true);
    try {
      const next = !employeeMode;
      const res = await api.saveSettings({
        shopId: SHOP_ID,
        employeeMode: next,
        ...(next === false && hasPin ? { pin: pinInput } : {}),
      });
      setEmployeeMode(res.settings.employeeMode);
      setHasPin(res.settings.hasPin);
      setPinInput('');
      setMsg(next ? 'Employee mode ON (no undo, no totals, ₹1,000 limit).' : 'Owner mode ON.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Mode update nahi hua.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPin = async () => {
    setMsg(null);
    setErr(null);
    setBusy(true);
    try {
      const res = await api.setOwnerPin({
        shopId: SHOP_ID,
        ...(hasPin ? { oldPin } : {}),
        newPin,
      });
      setHasPin(res.settings.hasPin);
      setOldPin('');
      setNewPin('');
      setMsg('Owner PIN save ho gaya.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'PIN save nahi hua.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Surface variant="solid" className="space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          Employee mode & Owner PIN
        </h2>
        <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          {persisted ? 'DB' : 'server memory'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div>
          <div className="font-medium">Status: {employeeMode ? 'Employee mode ON' : 'Owner mode'}</div>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            Employee mode ON karne ke liye PIN nahi chahiye; OFF karne ke liye Owner PIN chahiye (agar set ho).
          </div>
        </div>
        <div className="flex items-center gap-2">
          {employeeMode && hasPin && (
            <input
              type="password"
              inputMode="numeric"
              placeholder="Owner PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="w-24 rounded border px-2 py-1 text-xs"
              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
            />
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleEmployeeMode()}
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{
              background: employeeMode ? 'var(--due-soft)' : 'var(--surface-2)',
              borderColor: employeeMode ? 'var(--due)' : 'var(--line)',
              color: employeeMode ? 'var(--due)' : 'var(--ink)',
            }}
          >
            {employeeMode ? 'Switch to Owner' : 'Enable Employee mode'}
          </button>
        </div>
      </div>

      <div className="border-t pt-3 space-y-2" style={{ borderColor: 'var(--line-subtle)' }}>
        <div className="text-xs font-medium">
          {hasPin ? 'Owner PIN change karo (4–6 digits)' : 'Owner PIN set karo (4–6 digits)'}
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPin && (
            <input
              type="password"
              inputMode="numeric"
              placeholder="Old PIN"
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
              className="w-28 rounded border px-2 py-1.5 text-xs"
              style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
            />
          )}
          <input
            type="password"
            inputMode="numeric"
            placeholder="New PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            className="w-28 rounded border px-2 py-1.5 text-xs"
            style={{ borderColor: 'var(--line)', background: 'transparent', color: 'var(--ink)' }}
          />
          <button
            type="button"
            disabled={busy || newPin.length < 4}
            onClick={() => void handleSetPin()}
            className="rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ background: 'var(--accent-fill)', color: 'var(--accent-on-fill)' }}
          >
            Save PIN
          </button>
        </div>
      </div>

      {msg && <p className="text-xs" style={{ color: 'var(--received)' }}>{msg}</p>}
      {err && <p role="alert" className="text-xs" style={{ color: 'var(--due)' }}>{err}</p>}
    </Surface>
  );
}
