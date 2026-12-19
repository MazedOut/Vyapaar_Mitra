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

export const SILENCE_COMMIT_MS = 1500;
const INITIAL_SILENCE_MS = 9000;

export function useSpeech(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<SpeechError | null>(null);
  const [level, setLevel] = useState(0);
  const recRef = useRef<RecognitionLike | null>(null);
  const silenceRef = useRef<number | null>(null);
  const commitTimerRef = useRef<number | null>(null);
  const heardRef = useRef(false);
  const fullTextRef = useRef('');
  const submittedRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const supported = getCtor() !== null;

  const clearTimers = useCallback(() => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
  }, []);

  const flushTranscript = useCallback(
    (rec?: RecognitionLike | null) => {
      clearTimers();
      const text = fullTextRef.current.trim();
      fullTextRef.current = '';
      setInterim('');
      setLevel(0);
      setListening(false);
      if (rec) {
        try {
          rec.stop();
        } catch {
          // Already stopped.
        }
      }
      if (text && !submittedRef.current) {
        submittedRef.current = true;
        onFinalRef.current(text);
      }
    },
    [clearTimers],
  );

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (fullTextRef.current.trim() && !submittedRef.current) {
      flushTranscript(rec);
      return;
    }
    clearTimers();
    try {
      rec?.stop();
    } catch {
      // Already stopped.
    }
  }, [clearTimers, flushTranscript]);

  const clearError = useCallback(() => setError(null), []);

  const start = useCallback(
    (lang: SpeechLang) => {
      const Ctor = getCtor();
      if (!Ctor) return;
      clearTimers();
      setError(null);
      setInterim('');
      setLevel(0.25);
      heardRef.current = false;
      fullTextRef.current = '';
      submittedRef.current = false;

      try {
        recRef.current?.abort();
      } catch {
        // Ignore stale abort errors.
      }

      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      // Keep listening across short pauses; we commit after SILENCE_COMMIT_MS (1.5s) of no speech.
      rec.continuous = true;

      silenceRef.current = window.setTimeout(() => {
        if (!heardRef.current) {
          setError('silence');
          try {
            rec.stop();
          } catch {
            // Ignore.
          }
        }
      }, INITIAL_SILENCE_MS);

      rec.onresult = (ev) => {
        if (recRef.current !== rec) return;
        let text = '';
        for (let i = 0; i < ev.results.length; i++) {
          const part = ev.results[i][0]?.transcript ?? '';
          if (part) text += (text ? ' ' : '') + part.trim();
        }
        if (!text.trim()) return;
        heardRef.current = true;
        if (silenceRef.current !== null) {
          window.clearTimeout(silenceRef.current);
          silenceRef.current = null;
        }
        fullTextRef.current = text.trim();
        setInterim(fullTextRef.current);
        setLevel(Math.min(1, 0.35 + (fullTextRef.current.length % 18) / 24));

        // Reset the 1.5s silence timer on every detected speech update.
        if (commitTimerRef.current !== null) {
          window.clearTimeout(commitTimerRef.current);
        }
        commitTimerRef.current = window.setTimeout(() => {
          flushTranscript(rec);
        }, SILENCE_COMMIT_MS);
      };

      rec.onerror = (ev) => {
        if (recRef.current !== rec) return;
        clearTimers();
        const mapped = mapErr(ev.error);
        if (mapped) setError(mapped);
        fullTextRef.current = '';
        setInterim('');
        setLevel(0);
        setListening(false);
      };

      rec.onend = () => {
        if (recRef.current !== rec) return;
        if (fullTextRef.current.trim() && !submittedRef.current) {
          flushTranscript(null);
          return;
        }
        clearTimers();
        setInterim('');
        setLevel(0);
        setListening(false);
      };

      recRef.current = rec;
      try {
        rec.start();
        setListening(true);
      } catch {
        clearTimers();
        setError('generic');
        setLevel(0);
        setListening(false);
      }
    },
    [clearTimers, flushTranscript],
  );

  useEffect(() => {
    return () => {
      clearTimers();
      try {
        recRef.current?.abort();
      } catch {
        // Cleanup safe.
      }
    };
  }, [clearTimers]);

  return { supported, listening, interim, error, level, start, stop, clearError };
}
