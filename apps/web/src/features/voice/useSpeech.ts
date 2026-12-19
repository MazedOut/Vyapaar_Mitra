// OWNER: Tirth (apps/web). Web Speech API hook with 1.5s silence commit + automatic cross-browser
// MediaRecorder -> /api/transcribe fallback (fixes Brave/Edge/Arc/Firefox/VPN "network" speech errors).
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../config';
import type { SpeechLang } from '../../i18n/strings';

export type SpeechError = 'permission' | 'network' | 'no_match' | 'silence' | 'generic';

export const SILENCE_COMMIT_MS = 1500;
const INITIAL_SILENCE_MS = 9000;
const MAX_RECORDING_MS = 30_000;
const SPEECH_RMS_THRESHOLD = 0.025;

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

function canRecordAudio(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'audio/webm';
  }
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid audio data')));
    reader.onerror = () => reject(reader.error ?? new Error('Audio read failed'));
    reader.readAsDataURL(blob);
  });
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
  const commitTimerRef = useRef<number | null>(null);
  const heardRef = useRef(false);
  const fullTextRef = useRef('');
  const submittedRef = useRef(false);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  // Fallback state (Brave/Edge/Arc/Firefox/VPN where Web Speech fails with "network").
  const forceFallbackRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef(false);
  const lastVoiceAtRef = useRef(0);
  const mountedRef = useRef(true);

  const hasWebSpeech = getCtor() !== null;
  const hasRecorder = canRecordAudio();
  const supported = hasWebSpeech || hasRecorder;

  const clearTimers = useCallback(() => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
    if (commitTimerRef.current !== null) {
      window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    clearTimers();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, [clearTimers]);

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

  const startFallback = useCallback(
    (lang: SpeechLang) => {
      if (!canRecordAudio()) {
        setError('network');
        setListening(false);
        return;
      }
      cleanupMedia();
      setError(null);
      setInterim('');
      setLevel(0.2);
      heardRef.current = false;
      submittedRef.current = false;
      cancelRecordingRef.current = false;
      chunksRef.current = [];
      lastVoiceAtRef.current = Date.now();

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (!mountedRef.current || cancelRecordingRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          const mimeType = pickMimeType();
          const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;

          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
          };

          recorder.onerror = () => {
            if (mediaRecorderRef.current !== recorder) return;
            mediaRecorderRef.current = null;
            cleanupMedia();
            if (mountedRef.current) {
              setError('generic');
              setInterim('');
              setLevel(0);
              setListening(false);
            }
          };

          recorder.onstop = () => {
            const wasCancelled = cancelRecordingRef.current;
            const gotVoice = heardRef.current;
            const finalMime = recorder.mimeType || mimeType || 'audio/webm';
            const blob = new Blob(chunksRef.current, { type: finalMime });
            chunksRef.current = [];
            if (mediaRecorderRef.current === recorder) mediaRecorderRef.current = null;
            cleanupMedia();

            if (!mountedRef.current) return;
            if (wasCancelled || (!gotVoice && blob.size < 1024)) {
              setInterim('');
              setLevel(0);
              setListening(false);
              return;
            }

            setListening(false);
            setLevel(0);
            setInterim('Transcribing…');

            blobToDataUrl(blob)
              .then((audio) => api.transcribeAudio({ audio, mimeType: finalMime, lang }))
              .then((res) => {
                if (!mountedRef.current) return;
                setInterim('');
                const text = res.text.trim();
                if (!text) {
                  setError('no_match');
                  return;
                }
                if (!submittedRef.current) {
                  submittedRef.current = true;
                  onFinalRef.current(text);
                }
              })
              .catch(() => {
                if (!mountedRef.current) return;
                setInterim('');
                setError('network');
              });
          };

          // Web Audio level meter + real 1.5s silence detection after speech starts.
          const AudioCtx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            try {
              const ctx = new AudioCtx();
              audioCtxRef.current = ctx;
              const source = ctx.createMediaStreamSource(stream);
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 512;
              source.connect(analyser);
              const data = new Uint8Array(analyser.fftSize);
              const startedAt = Date.now();

              meterTimerRef.current = window.setInterval(() => {
                if (mediaRecorderRef.current !== recorder || recorder.state !== 'recording') return;
                analyser.getByteTimeDomainData(data);
                let sumSq = 0;
                for (let i = 0; i < data.length; i++) {
                  const v = (data[i] - 128) / 128;
                  sumSq += v * v;
                }
                const rms = Math.sqrt(sumSq / data.length);
                setLevel(Math.min(1, Math.max(0.15, rms * 6)));

                const now = Date.now();
                if (rms >= SPEECH_RMS_THRESHOLD) {
                  heardRef.current = true;
                  lastVoiceAtRef.current = now;
                  return;
                }
                if (heardRef.current && now - lastVoiceAtRef.current >= SILENCE_COMMIT_MS) {
                  try {
                    recorder.stop();
                  } catch {
                    // Already stopped.
                  }
                } else if (!heardRef.current && now - startedAt >= INITIAL_SILENCE_MS) {
                  cancelRecordingRef.current = true;
                  setError('silence');
                  try {
                    recorder.stop();
                  } catch {
                    // Already stopped.
                  }
                }
              }, 80);
            } catch {
              // If AudioContext is unavailable, user can still tap Orb to stop manually.
            }
          }

          maxTimerRef.current = window.setTimeout(() => {
            if (mediaRecorderRef.current === recorder && recorder.state === 'recording') {
              try {
                recorder.stop();
              } catch {
                // Ignore.
              }
            }
          }, MAX_RECORDING_MS);

          recorder.start(250);
          setListening(true);
        })
        .catch((err: unknown) => {
          cleanupMedia();
          if (!mountedRef.current) return;
          const name = err instanceof Error ? err.name : '';
          setError(name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'permission' : 'generic');
          setInterim('');
          setLevel(0);
          setListening(false);
        });
    },
    [cleanupMedia],
  );

  const stop = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state === 'recording') {
      heardRef.current = true;
      cancelRecordingRef.current = false;
      clearTimers();
      try {
        mr.stop();
      } catch {
        // Already stopped.
      }
      return;
    }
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
      // Go straight to MediaRecorder backup if Web Speech is absent or already failed with "network".
      if (!Ctor || forceFallbackRef.current) {
        startFallback(lang);
        return;
      }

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
        if (recRef.current !== rec) return;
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
        recRef.current = null;
        fullTextRef.current = '';

        // Automatically switch to MediaRecorder -> Gemini /api/transcribe on Brave/Edge/Arc/VPN network errors.
        if ((ev.error === 'network' || ev.error === 'service-not-allowed') && canRecordAudio()) {
          forceFallbackRef.current = true;
          startFallback(lang);
          return;
        }

        const mapped = mapErr(ev.error);
        if (mapped) setError(mapped);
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
        recRef.current = null;
        if (canRecordAudio()) {
          forceFallbackRef.current = true;
          startFallback(lang);
          return;
        }
        setError('generic');
        setLevel(0);
        setListening(false);
      }
    },
    [clearTimers, flushTranscript, startFallback],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelRecordingRef.current = true;
      cleanupMedia();
      try {
        recRef.current?.abort();
      } catch {
        // Cleanup safe.
      }
      try {
        if (mediaRecorderRef.current?.state === 'recording') mediaRecorderRef.current.stop();
      } catch {
        // Cleanup safe.
      }
    };
  }, [cleanupMedia]);

  return { supported, listening, interim, error, level, start, stop, clearError };
}
