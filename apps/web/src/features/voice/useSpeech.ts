// OWNER: Tirth (apps/web). Feature-detected Web Speech API hook with error mapping & speech activity level.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpeechLang } from '../../i18n/strings';

export type SpeechError = 'permission' | 'network' | 'no_match' | 'silence' | 'generic';

interface RecognitionAlt { transcript: string }
interface RecognitionRes { isFinal: boolean; length: number; [i: number]: RecognitionAlt }
interface RecognitionEvent { results: { length: number; [i: number]: RecognitionRes } }
interface RecognitionErrEvent { error: string }
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: RecognitionEvent) => void) | null;
  onerror: ((ev: RecognitionErrEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => RecognitionLike;

function getCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function mapErr(code: string): SpeechError | null {
  if (code === 'aborted') return null;
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'permission';
  if (code === 'network') return 'network';
  if (code === 'no-match') return 'no_match';
  if (code === 'no-speech') return 'silence';
  return 'generic';
}

export function useSpeech(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<SpeechError | null>(null);
  const [level, setLevel] = useState(0);
  const recRef = useRef<RecognitionLike | null>(null);
  const silenceRef = useRef<number | null>(null);
  const heardRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const supported = getCtor() !== null;

  const clearSilence = useCallback(() => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearSilence();
    try {
      recRef.current?.stop();
    } catch {
      // Already stopped.
    }
  }, [clearSilence]);

  const clearError = useCallback(() => setError(null), []);

  const start = useCallback(
    (lang: SpeechLang) => {
      const Ctor = getCtor();
      if (!Ctor) return;
      clearSilence();
      setError(null);
      setInterim('');
      setLevel(0.25);
      heardRef.current = false;

      try {
        recRef.current?.abort();
      } catch {
        // Ignore stale abort errors.
      }

      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = false;

      silenceRef.current = window.setTimeout(() => {
        if (!heardRef.current) {
          setError('silence');
          try {
            rec.stop();
          } catch {
            // Ignore.
          }
        }
      }, 9000);

      rec.onresult = (ev) => {
        heardRef.current = true;
        clearSilence();
        let text = '';
        for (let i = 0; i < ev.results.length; i++) {
          text += ev.results[i][0]?.transcript ?? '';
        }
        setInterim(text);
        setLevel(Math.min(1, 0.35 + (text.length % 18) / 24));
        const last = ev.results[ev.results.length - 1];
        if (last?.isFinal && text.trim()) {
          setInterim('');
          setLevel(0);
          onFinalRef.current(text.trim());
        }
      };

      rec.onerror = (ev) => {
        clearSilence();
        const mapped = mapErr(ev.error);
        if (mapped) setError(mapped);
        setInterim('');
        setLevel(0);
        setListening(false);
      };

      rec.onend = () => {
        clearSilence();
        setInterim('');
        setLevel(0);
        setListening(false);
      };

      recRef.current = rec;
      try {
        rec.start();
        setListening(true);
      } catch {
        clearSilence();
        setError('generic');
        setLevel(0);
        setListening(false);
      }
    },
    [clearSilence],
  );

  useEffect(() => {
    return () => {
      clearSilence();
      try {
        recRef.current?.abort();
      } catch {
        // Cleanup safe.
      }
    };
  }, [clearSilence]);

  return { supported, listening, interim, error, level, start, stop, clearError };
}
