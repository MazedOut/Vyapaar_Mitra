// OWNER: Tirth (apps/web). Feature-detected speechSynthesis "read aloud" control matching uiLang and available voices.
import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Button } from '../../design/primitives';
import { formatInr, type UiLang } from '../../i18n/strings';

function ttsLangFor(uiLang: UiLang): string {
  switch (uiLang) {
    case 'hi': return 'hi-IN';
    case 'gu': return 'gu-IN';
    case 'en': return 'en-IN';
    case 'hinglish': return 'en-IN';
  }
}

function pickVoice(targetLang: string): SpeechSynthesisVoice | undefined {
  try {
    const voices = window.speechSynthesis.getVoices();
    const prefix = targetLang.split('-')[0]?.toLowerCase() ?? '';
    return (
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix))
    );
  } catch {
    return undefined;
  }
}

export function SpeakSummary({ summary }: { summary: DaySummary }) {
  const { strings: s, uiLang } = useApp();
  const [speaking, setSpeaking] = useState(false);
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  if (!supported) {
    return (
      <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
        {s.speakUnsupported}
      </p>
    );
  }

  const toggle = () => {
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = s.summaryReply(
      formatInr(summary.total),
      formatInr(summary.upi),
      formatInr(summary.cash),
      formatInr(summary.udhaarGiven),
      formatInr(summary.udhaarBack),
    );
    const targetLang = ttsLangFor(uiLang);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = targetLang;
    const voice = pickVoice(targetLang);
    if (voice) u.voice = voice;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <Button variant={speaking ? 'due' : 'ghost'} fullWidth onClick={toggle}>
      {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      {speaking ? s.stopSpeaking : s.speakSummary}
    </Button>
  );
}
