// OWNER: Tirth (apps/web). App providers: theme (parchment/night + circular VT reveal + meta theme-color), i18n, sound, perf, toast, onboarding, engine.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import type { ToastItem } from '../design/glass/Toast';
import { usePerfMode, type PerfPref } from '../design/motion/usePerfMode';
import { runCircularThemeReveal } from '../design/motion/useViewTransition';
import { EngineProvider } from '../features/engine/EngineProvider';
import { STRINGS, type SpeechLang, type Strings, type ThemeId, type UiLang } from '../i18n/strings';
import { ErrorBoundary } from './ErrorBoundary';

const STORAGE_KEY = 'vyapaar-mitra:prefs:v2';
const ONBOARDING_KEY = 'vyapaar-mitra:onboarded:v1';

interface StoredPrefs {
  themeChoice: ThemeId | 'auto';
  uiLang: UiLang;
  speechLang: SpeechLang;
  soundEnabled: boolean;
  soundVolume: number;
  perfPref: PerfPref;
  closingTime: string;
}

function normalizeThemeChoice(raw: unknown): ThemeId | 'auto' {
  if (raw === 'parchment' || raw === 'night') return raw;
  if (raw === 'paper' || raw === 'kesar' || raw === 'mandi') return 'parchment';
  if (raw === 'onyx' || raw === 'midnight') return 'night';
  return 'auto';
}

function readJson<T>(key: string): Partial<T> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Partial<T>) : {};
  } catch {
    return {};
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or storage quota exceeded — ignore safely.
  }
}

function readOnboardingDone(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true;
  }
}

function applyThemeToDom(theme: ThemeId): void {
  document.documentElement.setAttribute('data-theme', theme);
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
}

export interface AppContextValue {
  theme: ThemeId;
  themeChoice: ThemeId | 'auto';
  setTheme: (next: ThemeId, origin?: { x: number; y: number }) => void;
  uiLang: UiLang;
  setUiLang: (lang: UiLang) => void;
  speechLang: SpeechLang;
  setSpeechLang: (lang: SpeechLang) => void;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  soundVolume: number;
  setSoundVolume: (v: number) => void;
  perfPref: PerfPref;
  setPerfPref: (p: PerfPref) => void;
  litePerf: boolean;
  hardwareLite: boolean;
  closingTime: string;
  setClosingTime: (hhmm: string) => void;
  strings: Strings;
  onboardingDone: boolean;
  completeOnboarding: () => void;
  toast: ToastItem | null;
  showToast: (text: string) => void;
  dismissToast: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside Providers');
  return ctx;
}

export function Providers({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<StoredPrefs>(() => {
    const saved = readJson<StoredPrefs>(STORAGE_KEY);
    return {
      themeChoice: normalizeThemeChoice(saved.themeChoice),
      uiLang:
        saved.uiLang === 'hinglish' || saved.uiLang === 'hi' || saved.uiLang === 'gu' || saved.uiLang === 'en'
          ? saved.uiLang
          : 'hinglish',
      speechLang:
        saved.speechLang === 'hi-IN' || saved.speechLang === 'gu-IN' || saved.speechLang === 'en-IN'
          ? saved.speechLang
          : 'hi-IN',
      soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true,
      soundVolume:
        typeof saved.soundVolume === 'number' && Number.isFinite(saved.soundVolume)
          ? Math.min(1, Math.max(0, saved.soundVolume))
          : 0.7,
      perfPref:
        saved.perfPref === 'auto' || saved.perfPref === 'full' || saved.perfPref === 'lite'
          ? saved.perfPref
          : 'auto',
      closingTime:
        typeof saved.closingTime === 'string' && /^\d{2}:\d{2}$/.test(saved.closingTime)
          ? saved.closingTime
          : '21:30',
    };
  });

  const [systemDark, setSystemDark] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true,
  );
  const [onboardingDone, setOnboardingDone] = useState<boolean>(readOnboardingDone);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastSeqRef = useRef(0);

  const theme: ThemeId = prefs.themeChoice === 'auto' ? (systemDark ? 'night' : 'parchment') : prefs.themeChoice;
  const { lite: litePerf, hardwareLite } = usePerfMode(prefs.perfPref);

  useEffect(() => {
    writeStorage(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    applyThemeToDom(theme);
    sound.configure({ enabled: prefs.soundEnabled, volume: prefs.soundVolume, theme });
  }, [theme, prefs.soundEnabled, prefs.soundVolume]);

  useEffect(() => {
    document.documentElement.setAttribute('data-perf', litePerf ? 'lite' : 'full');
  }, [litePerf]);

  useEffect(() => {
    document.documentElement.lang = prefs.uiLang === 'hi' ? 'hi' : prefs.uiLang === 'gu' ? 'gu' : 'en';
  }, [prefs.uiLang]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const onFirstGesture = () => {
      sound.unlock();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  const setTheme = useCallback((next: ThemeId, origin?: { x: number; y: number }) => {
    runCircularThemeReveal(() => {
      applyThemeToDom(next);
      setPrefs((p) => ({ ...p, themeChoice: next }));
    }, origin);
    sound.play('nav');
  }, []);

  const setUiLang = useCallback((uiLang: UiLang) => {
    setPrefs((p) => ({ ...p, uiLang }));
  }, []);

  const setSpeechLang = useCallback((speechLang: SpeechLang) => {
    setPrefs((p) => ({ ...p, speechLang }));
  }, []);

  const setSoundEnabled = useCallback((soundEnabled: boolean) => {
    setPrefs((p) => ({ ...p, soundEnabled }));
  }, []);

  const setSoundVolume = useCallback((soundVolume: number) => {
    setPrefs((p) => ({ ...p, soundVolume: Math.min(1, Math.max(0, soundVolume)) }));
  }, []);

  const setPerfPref = useCallback((perfPref: PerfPref) => {
    setPrefs((p) => ({ ...p, perfPref }));
  }, []);

  const setClosingTime = useCallback((closingTime: string) => {
    if (/^\d{2}:\d{2}$/.test(closingTime)) {
      setPrefs((p) => ({ ...p, closingTime }));
    }
  }, []);

  const completeOnboarding = useCallback(() => {
    writeStorage(ONBOARDING_KEY, '1');
    setOnboardingDone(true);
  }, []);

  const showToast = useCallback((text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    setToast({ id: ++toastSeqRef.current, text: cleaned });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      themeChoice: prefs.themeChoice,
      setTheme,
      uiLang: prefs.uiLang,
      setUiLang,
      speechLang: prefs.speechLang,
      setSpeechLang,
      soundEnabled: prefs.soundEnabled,
      setSoundEnabled,
      soundVolume: prefs.soundVolume,
      setSoundVolume,
      perfPref: prefs.perfPref,
      setPerfPref,
      litePerf,
      hardwareLite,
      closingTime: prefs.closingTime,
      setClosingTime,
      strings: STRINGS[prefs.uiLang],
      onboardingDone,
      completeOnboarding,
      toast,
      showToast,
      dismissToast,
    }),
    [
      theme,
      prefs,
      setTheme,
      setUiLang,
      setSpeechLang,
      setSoundEnabled,
      setSoundVolume,
      setPerfPref,
      litePerf,
      hardwareLite,
      setClosingTime,
      onboardingDone,
      completeOnboarding,
      toast,
      showToast,
      dismissToast,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      <ErrorBoundary uiLang={prefs.uiLang}>
        <EngineProvider uiLang={prefs.uiLang}>{children}</EngineProvider>
      </ErrorBoundary>
    </AppContext.Provider>
  );
}
