// OWNER: Tirth (apps/web). App providers: theme (4 themes + circular VT reveal + meta theme-color), i18n, sound, perf, onboarding, engine.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { sound } from '../audio/sound';
import { usePerfMode, type PerfPref } from '../design/motion/usePerfMode';
import { runCircularThemeReveal } from '../design/motion/useViewTransition';
import { EngineProvider } from '../features/engine/EngineProvider';
import { STRINGS, type SpeechLang, type Strings, type ThemeId, type UiLang } from '../i18n/strings';
import { ErrorBoundary } from './ErrorBoundary';

export const THEME_META_COLOR: Record<ThemeId, string> = {
  frosted: '#F3F8FB',
  midnight: '#0B1622',
  kesar: '#FBF3E4',
  mandi: '#EEF4EA',
};

const STORAGE_KEY = 'vyapaar-mitra:prefs:v2';
const ONBOARDING_KEY = 'vyapaar-mitra:onboarded:v1';

interface StoredPrefs {
  themeChoice: ThemeId | 'auto';
  uiLang: UiLang;
  speechLang: SpeechLang;
  soundEnabled: boolean;
  soundVolume: number;
  perfPref: PerfPref;
}

function defaultThemeFromSystem(): ThemeId {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'midnight';
  }
  return 'frosted';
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
    return true; // Do not repeatedly trap users when storage is blocked.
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
  meta.content = THEME_META_COLOR[theme];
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
  strings: Strings;
  onboardingDone: boolean;
  completeOnboarding: () => void;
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
      themeChoice:
        saved.themeChoice === 'frosted' ||
        saved.themeChoice === 'midnight' ||
        saved.themeChoice === 'kesar' ||
        saved.themeChoice === 'mandi'
          ? saved.themeChoice
          : 'auto',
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
    };
  });

  const [systemDark, setSystemDark] = useState<boolean>(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true,
  );
  const [onboardingDone, setOnboardingDone] = useState<boolean>(readOnboardingDone);

  const theme: ThemeId = prefs.themeChoice === 'auto' ? (systemDark ? 'midnight' : 'frosted') : prefs.themeChoice;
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

  // Unlock Web Audio cleanly on first pointer or key gesture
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

  const completeOnboarding = useCallback(() => {
    writeStorage(ONBOARDING_KEY, '1');
    setOnboardingDone(true);
  }, []);

  // Sync theme before first child render to prevent flash
  if (typeof document !== 'undefined' && !document.documentElement.getAttribute('data-theme')) {
    applyThemeToDom(defaultThemeFromSystem());
  }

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
      strings: STRINGS[prefs.uiLang],
      onboardingDone,
      completeOnboarding,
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
      onboardingDone,
      completeOnboarding,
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
