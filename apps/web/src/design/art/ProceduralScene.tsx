// OWNER: Tirth (apps/web). Procedural layered SVG fallback art (pol-style lane, flower band, pixel marigold field).

export type SceneMood = 'dawn' | 'day' | 'dusk' | 'night';

export function ProceduralHeroScene({
  mood = 'dusk',
  className = '',
}: {
  mood?: SceneMood;
  className?: string;
}) {
  const skyA =
    mood === 'night'
      ? 'var(--art-night-sky-a)'
      : mood === 'day'
        ? 'var(--art-day-sky-a)'
        : 'var(--art-dusk-sky-a)';
  const skyB =
    mood === 'night'
      ? 'var(--art-night-sky-b)'
      : mood === 'day'
        ? 'var(--art-day-sky-b)'
        : 'var(--art-dusk-sky-b)';

  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className={`h-full w-full ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`kj-sky-${mood}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyA} />
          <stop offset="68%" stopColor={skyB} />
          <stop offset="100%" stopColor="var(--canvas)" stopOpacity="0.92" />
        </linearGradient>
        <radialGradient id={`kj-sun-${mood}`} cx="0.68" cy="0.34" r="0.36">
          <stop offset="0%" stopColor="var(--art-lantern)" stopOpacity={mood === 'night' ? '0.45' : '0.78'} />
          <stop offset="100%" stopColor="var(--art-lantern)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1600" height="900" fill={`url(#kj-sky-${mood})`} />
      <rect width="1600" height="900" fill={`url(#kj-sun-${mood})`} />

      {/* Distant haveli silhouettes */}
      <g fill="var(--art-haveli)" opacity={mood === 'night' ? '0.45' : '0.72'}>
        <path d="M0 540h180v-90h45v-40h90v40h75v90h120v-120h85v-35h60v35h95v120h170v-85h70v-50h100v50h120v85h145v-110h165v110h80v360H0z" />
      </g>

      {/* Midground lane & kirana awning */}
      <g fill="var(--art-silhouette)" opacity={mood === 'night' ? '0.72' : '0.32'}>
        <path d="M0 640h280v-210h180v210h680v-230h210v230h250v260H0z" />
        {/* Striped awning */}
        <path d="M1040 535h320l-28 58h-264z" fill="var(--vivid-surface)" opacity="0.82" />
      </g>

      {/* Glowing brass lanterns */}
      <g fill="var(--art-lantern)" opacity={mood === 'day' ? '0.5' : '0.92'}>
        <circle cx="1090" cy="602" r="9" />
        <circle cx="1180" cy="604" r="10" />
        <circle cx="1270" cy="602" r="9" />
        <circle cx="1180" cy="604" r="34" opacity="0.22" />
      </g>

      {/* Hanging marigold garland */}
      <path
        d="M1038 548 Q1110 578 1180 550 Q1250 578 1322 548"
        fill="none"
        stroke="var(--art-petal-1)"
        strokeWidth="6"
        strokeDasharray="10 5"
        strokeLinecap="round"
        opacity="0.88"
      />

      {/* Framing foliage corners */}
      <g fill="var(--art-leaf)" opacity={mood === 'night' ? '0.55' : '0.68'}>
        <path d="M-20 -20 Q160 40 240 160 Q110 175 0 280z" />
        <path d="M1620 -20 Q1430 50 1350 190 Q1490 195 1620 310z" />
      </g>
      <g fill="var(--art-petal-2)" opacity="0.82">
        <circle cx="88" cy="112" r="8" />
        <circle cx="152" cy="84" r="6" />
        <circle cx="1450" cy="128" r="8" />
        <circle cx="1518" cy="96" r="6" />
      </g>
    </svg>
  );
}

export function ProceduralFlowerBand({ className = '' }: { className?: string }) {
  const stems = Array.from({ length: 24 }, (_, i) => ({
    x: 34 + i * 66,
    h: 48 + ((i * 29) % 44),
    r: 10 + ((i * 13) % 10),
    alt: i % 3 === 0,
  }));
  return (
    <svg
      viewBox="0 0 1600 180"
      preserveAspectRatio="xMidYMax slice"
      className={`h-full w-full ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kj-band-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--canvas)" stopOpacity="1" />
          <stop offset="60%" stopColor="var(--canvas)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1600" height="180" fill="var(--canvas)" />
      {stems.map((s) => (
        <g key={s.x}>
          <path d={`M ${s.x} 180 Q ${s.x + (s.alt ? -8 : 8)} ${180 - s.h * 0.5} ${s.x} ${180 - s.h}`} stroke="var(--art-stem)" strokeWidth="3.5" fill="none" opacity="0.72" />
          <ellipse cx={s.x - 10} cy={180 - s.h * 0.35} rx="12" ry="5" fill="var(--art-leaf)" opacity="0.65" transform={`rotate(-28 ${s.x - 10} ${180 - s.h * 0.35})`} />
          <circle cx={s.x} cy={180 - s.h} r={s.r} fill={s.alt ? 'var(--art-petal-2)' : 'var(--art-petal-1)'} opacity="0.88" />
          <circle cx={s.x} cy={180 - s.h} r={s.r * 0.48} fill="var(--art-petal-3)" opacity="0.75" />
        </g>
      ))}
      <rect width="1600" height="180" fill="url(#kj-band-fade)" />
    </svg>
  );
}

export function ProceduralClosingField({ className = '' }: { className?: string }) {
  const blocks = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 39) % 1600,
    y: 520 + ((i * 53) % 340),
    s: 16 + ((i * 7) % 14),
    c: i % 3 === 0 ? 'var(--art-petal-2)' : i % 3 === 1 ? 'var(--art-petal-1)' : 'var(--art-petal-3)',
  }));
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className={`h-full w-full ${className}`}
      aria-hidden="true"
    >
      <rect width="1600" height="900" fill="var(--vivid-surface)" />
      {/* Blocky pixel clouds */}
      <g fill="var(--vivid-ink)" opacity="0.28">
        <rect x="120" y="130" width="180" height="28" />
        <rect x="150" y="102" width="110" height="28" />
        <rect x="1120" y="170" width="220" height="32" />
        <rect x="1170" y="138" width="120" height="32" />
      </g>
      {/* Rolling pixel hills */}
      <rect x="0" y="540" width="1600" height="360" fill="var(--art-leaf)" opacity="0.9" />
      <rect x="0" y="610" width="1600" height="290" fill="var(--art-stem)" opacity="0.82" />
      {blocks.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.s} height={b.s} fill={b.c} opacity="0.92" />
      ))}
    </svg>
  );
}
