// OWNER: Tirth (apps/web). Sound toggle, volume slider, and live chime test.
import { Volume2, VolumeX } from 'lucide-react';
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { Button, Chip } from '../../design/primitives';

export function SoundSettings() {
  const { soundEnabled, setSoundEnabled, soundVolume, setSoundVolume, strings: s } = useApp();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">{s.soundLabel}</div>
          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>{s.soundHint}</div>
        </div>
        <div className="flex items-center gap-2">
          {soundEnabled && (
            <Button
              variant="outline"
              onClick={() => sound.play('success')}
              className="px-3 py-1.5 text-xs"
            >
              {s.soundTest}
            </Button>
          )}
          <Chip
            active={soundEnabled}
            tone="received"
            icon={soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            onClick={() => setSoundEnabled(!soundEnabled)}
          >
            {soundEnabled ? s.soundOn : s.soundOff}
          </Chip>
        </div>
      </div>

      {soundEnabled && (
        <label className="block">
          <span className="mb-1 flex justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>{s.volumeLabel}</span>
            <span className="ds-money">{Math.round(soundVolume * 100)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(soundVolume * 100)}
            onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
            className="w-full min-h-12"
            style={{ accentColor: 'var(--accent-fill)' }}
          />
        </label>
      )}
    </div>
  );
}
