// OWNER: Tirth (apps/web). CSS linear() spring easing presets & feature detection.

export const SPRING_SNAPPY =
  'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)';

export const SPRING_SOFT =
  'linear(0, 0.006, 0.025 2.8%, 0.101 6.1%, 0.539 18.9%, 0.721 25.3%, 0.849 31.5%, 0.937 38.1%, 0.992 45.2%, 1.018 52.8%, 1.023 61.1%, 1.011 76.2%, 1)';

export const FALLBACK_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function supportsCssLinear(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  return CSS.supports('transition-timing-function', 'linear(0, 1)');
}

export function springEasing(preset: 'snappy' | 'soft' = 'snappy'): string {
  if (!supportsCssLinear()) return FALLBACK_EASE;
  return preset === 'soft' ? SPRING_SOFT : SPRING_SNAPPY;
}
