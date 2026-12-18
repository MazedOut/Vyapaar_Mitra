// OWNER: Tirth (apps/web). Web Speech API wrapper (Chrome, Android Chrome).
import { useRef, useState } from 'react';

export type Lang = 'hi-IN' | 'gu-IN' | 'en-IN';

export function useSpeech(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const rec = useRef<any>(null);
  const supported = typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);

  function start(lang: Lang) {
    if (!supported) return;
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    const r = new SR();
    r.lang = lang; r.interimResults = true; r.continuous = false;
    r.onresult = (e: any) => {
      let text = '';
      for (const res of e.results) text += res[0].transcript;
      setInterim(text);
      if (e.results[e.results.length - 1].isFinal) { setInterim(''); onFinal(text); }
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; r.start(); setListening(true);
  }
  const stop = () => rec.current?.stop();
  return { supported, listening, interim, start, stop };
}
