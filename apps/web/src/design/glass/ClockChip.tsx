// OWNER: Tirth (apps/web). ClockChip: live local time + real-time city (GPS watchPosition -> IP city -> device TZ fallback).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../app/Providers';

const GEO_CACHE_KEY = 'vyapaar-mitra:geo-city:v1';
const GEO_TTL_MS = 10 * 60 * 1000;
const MOVE_THRESHOLD_DEG = 0.01; // ~1.1 km

interface GeoCache {
  city: string;
  ts: number;
  lat?: number;
  lon?: number;
  source: 'gps' | 'ip';
}

interface BigDataCloudResponse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
}

function readCache(): GeoCache | null {
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoCache>;
    if (typeof parsed.city !== 'string' || !parsed.city.trim() || typeof parsed.ts !== 'number') return null;
    return {
      city: parsed.city.trim(),
      ts: parsed.ts,
      lat: typeof parsed.lat === 'number' ? parsed.lat : undefined,
      lon: typeof parsed.lon === 'number' ? parsed.lon : undefined,
      source: parsed.source === 'gps' ? 'gps' : 'ip',
    };
  } catch {
    return null;
  }
}

function writeCache(entry: GeoCache): void {
  try {
    window.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Storage full or disabled.
  }
}

function tzFallback(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const leaf = tz.split('/').pop();
    return leaf ? leaf.replace(/_/g, ' ') : '';
  } catch {
    return '';
  }
}

function formatNow(): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return '';
  }
}

async function fetchCityName(lat?: number, lon?: number): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return '';
  const url =
    lat !== undefined && lon !== undefined
      ? `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=en`
      : 'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en';

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 6000) : 0;
  try {
    const res = await fetch(url, { signal: ctrl?.signal });
    if (!res.ok) return '';
    const data = (await res.json()) as BigDataCloudResponse;
    const city = data.city?.trim() || data.locality?.trim() || data.principalSubdivision?.trim() || '';
    return city;
  } catch {
    return '';
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

export function ClockChip({ city }: { city?: string }) {
  const { strings: s } = useApp();
  const [time, setTime] = useState(formatNow);
  const [liveCity, setLiveCity] = useState<string>(() => readCache()?.city || '');
  const lastCoordsRef = useRef<{ lat: number; lon: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const stopWatch = useCallback(() => {
    if (watchIdRef.current === null) return;
    try {
      navigator.geolocation.clearWatch(watchIdRef.current);
    } catch {
      // Ignore cleanup errors.
    }
    watchIdRef.current = null;
  }, []);

  const applyCity = useCallback((next: string, source: 'gps' | 'ip', lat?: number, lon?: number) => {
    const cleaned = next.trim();
    if (!cleaned || !mountedRef.current) return;
    setLiveCity(cleaned);
    writeCache({ city: cleaned, ts: Date.now(), lat, lon, source });
  }, []);

  const lookupByIp = useCallback(async () => {
    const ipCity = await fetchCityName();
    if (ipCity) applyCity(ipCity, 'ip');
  }, [applyCity]);

  const handleCoords = useCallback(
    async (lat: number, lon: number, force = false) => {
      const prev = lastCoordsRef.current;
      if (!force && prev && Math.abs(lat - prev.lat) < MOVE_THRESHOLD_DEG && Math.abs(lon - prev.lon) < MOVE_THRESHOLD_DEG) {
        return;
      }
      lastCoordsRef.current = { lat, lon };
      const gpsCity = await fetchCityName(lat, lon);
      if (gpsCity) applyCity(gpsCity, 'gps', lat, lon);
    },
    [applyCity],
  );

  const startWatch = useCallback(() => {
    if (watchIdRef.current !== null) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (document.hidden) return;
          void handleCoords(pos.coords.latitude, pos.coords.longitude, false);
        },
        () => {
          stopWatch();
        },
        { enableHighAccuracy: false, maximumAge: 300_000, timeout: 15_000 },
      );
    } catch {
      watchIdRef.current = null;
    }
  }, [handleCoords, stopWatch]);

  const refreshLocation = useCallback(
    (force = false) => {
      if (city?.trim()) return;
      const hasGeo = typeof navigator !== 'undefined' && 'geolocation' in navigator;
      if (!hasGeo) {
        void lookupByIp();
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void handleCoords(pos.coords.latitude, pos.coords.longitude, force);
          startWatch();
        },
        () => {
          // Permission denied or GPS unavailable: fall back to IP city (still better than Asia/Calcutta).
          void lookupByIp();
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: force ? 0 : 300_000 },
      );
    },
    [city, handleCoords, lookupByIp, startWatch],
  );

  useEffect(() => {
    mountedRef.current = true;
    const update = () => {
      if (!document.hidden) setTime(formatNow());
    };
    const id = window.setInterval(update, 10_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      mountedRef.current = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (city?.trim()) return;
    const cached = readCache();
    if (cached?.lat !== undefined && cached?.lon !== undefined) {
      lastCoordsRef.current = { lat: cached.lat, lon: cached.lon };
    }
    const fresh = cached && Date.now() - cached.ts < GEO_TTL_MS && cached.source === 'gps';
    if (fresh) {
      startWatch();
    } else {
      refreshLocation(false);
    }
    return stopWatch;
  }, [city, refreshLocation, startWatch, stopWatch]);

  const place = city?.trim() || liveCity || tzFallback();
  if (!time) return null;

  return (
    <button
      type="button"
      onClick={() => refreshLocation(true)}
      aria-label={s.locationRefreshLabel}
      title={s.locationRefreshLabel}
      className="kj-glass-nav kj-clock-chip hidden cursor-pointer transition-transform active:scale-[0.98] lg:inline-flex"
      aria-live="off"
    >
      <span className="tabular-nums">{time}</span>
      {place && (
        <>
          <span aria-hidden="true">·</span>
          <span>{place}</span>
        </>
      )}
    </button>
  );
}
