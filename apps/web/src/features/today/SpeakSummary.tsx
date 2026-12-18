// OWNER: Tirth (apps/web). Feature-detected speechSynthesis "read aloud" control for Today summary.
import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import type { DaySummary } from '@vyapaar/core';
import { useApp } from '../../app/Providers';
import { Button } from '../../design/primitives';
import { formatInr } from '../../i18n/strings';

export function SpeakSummary({ summary }: { summary: DaySummary }) {
  const { strings: s, speechLang } = useApp();
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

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
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechLang;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  return (
    <Button variant={speaking ? 'due' : 'outline'} fullWidth onClick={toggle}>
      {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      {speaking ? s.stopSpeaking : s.speakSummary}
    </Button>
  );
}
