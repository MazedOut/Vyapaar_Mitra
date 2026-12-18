// OWNER: Tirth (apps/web). Speech language selector chips (hi-IN, gu-IN, en-IN).
import { useApp } from '../../app/Providers';
import { sound } from '../../audio/sound';
import { Chip } from '../../design/primitives';
import type { SpeechLang } from '../../i18n/strings';

export function LanguageChips() {
  const { speechLang, setSpeechLang, strings: s } = useApp();
  const options: { id: SpeechLang; label: string }[] = [
    { id: 'hi-IN', label: s.speechHi },
    { id: 'gu-IN', label: s.speechGu },
    { id: 'en-IN', label: s.speechEn },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={s.speechLangLabel}>
      {options.map((opt) => (
        <Chip
          key={opt.id}
          active={speechLang === opt.id}
          tone="accent"
          onClick={() => {
            sound.play('nav');
            setSpeechLang(opt.id);
          }}
        >
          {opt.label}
        </Chip>
      ))}
    </div>
  );
}
