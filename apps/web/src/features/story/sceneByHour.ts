// OWNER: Tirth (apps/web). Picks painted lane illustration & atmospheric mood by local hour.
import type { SceneMood } from '../../design/art/ProceduralScene';

export interface HourScene {
  mood: SceneMood;
  src: string;
  overlayOpacity: number;
}

export function sceneByHour(date = new Date()): HourScene {
  const hour = date.getHours();
  if (hour >= 6 && hour < 16) {
    return { mood: 'day', src: '/art/hero-day.jpg', overlayOpacity: 0.12 };
  }
  if (hour >= 16 && hour < 20) {
    return { mood: 'dusk', src: '/art/hero-dusk.jpg', overlayOpacity: 0.18 };
  }
  if (hour >= 4 && hour < 6) {
    return { mood: 'dawn', src: '/art/hero-dusk.jpg', overlayOpacity: 0.24 };
  }
  return { mood: 'night', src: '/art/hero-night.jpg', overlayOpacity: 0.28 };
}
