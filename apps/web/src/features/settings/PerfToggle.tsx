// OWNER: Tirth (apps/web). Performance mode toggle (Auto, Full, Lite).
import { useApp } from '../../app/Providers';
import type { PerfPref } from '../../design/motion/usePerfMode';
import { Chip } from '../../design/primitives';

export function PerfToggle() {
  const { perfPref, setPerfPref, litePerf, strings: s } = useApp();
  const options: { id: PerfPref; label: string }[] = [
    { id: 'auto', label: s.perfAuto },
    { id: 'full', label: s.perfFull },
    { id: 'lite', label: s.perfLite },
  ];

  return (
    <div>
      <div className="mb-2 text-sm font-semibold">{s.perfLabel}</div>
      <div className="grid grid-cols-3 gap-2">
        {options.map((opt) => (
          <Chip
            key={opt.id}
            active={perfPref === opt.id}
            onClick={() => setPerfPref(opt.id)}
            className="ds-tap justify-center"
          >
            {opt.label}
          </Chip>
        ))}
      </div>
      <p className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
        {litePerf ? s.perfLiteActive : s.perfFullActive}
      </p>
    </div>
  );
}
