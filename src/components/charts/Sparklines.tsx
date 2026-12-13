import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { ACCENT, BLOCK_COLORS } from '@/lib/colors';

interface Point {
  distance: number;
  ele: number;
}

/** Mini perfil de altitud en SVG (ligero, para tarjetas). */
export function ElevationSparkline({
  points,
  color = ACCENT,
  height = 52,
  className,
  markerDistance,
}: {
  points: Point[];
  color?: string;
  height?: number;
  className?: string;
  markerDistance?: number;
}) {
  const geometry = useMemo(() => {
    if (points.length < 2) return null;
    const total = points[points.length - 1].distance || 1;
    let min = Infinity;
    let max = -Infinity;
    for (const p of points) {
      if (p.ele < min) min = p.ele;
      if (p.ele > max) max = p.ele;
    }
    const span = Math.max(1, max - min);
    const step = Math.max(1, Math.ceil(points.length / 400));
    const sampled = points.filter((_, i) => i % step === 0 || i === points.length - 1);
    const coords = sampled.map(p => {
      const x = (p.distance / total) * 100;
      const y = 100 - ((p.ele - min) / span) * 92 - 4;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    let marker: { x: number; y: number } | null = null;
    if (markerDistance !== undefined) {
      const d = Math.max(0, Math.min(markerDistance, total));
      let closest = sampled[0];
      for (const p of sampled) if (Math.abs(p.distance - d) < Math.abs(closest.distance - d)) closest = p;
      marker = {
        x: (d / total) * 100,
        y: 100 - ((closest.ele - min) / span) * 92 - 4,
      };
    }
    return { coords, marker, min, max };
  }, [points, markerDistance]);

  if (!geometry) {
    return <div className={cn('rounded-lg bg-cockpit-800/60', className)} style={{ height }} />;
  }
  const line = geometry.coords.join(' ');
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={cn('w-full overflow-visible', className)}
      style={{ height }}
      role="img"
      aria-label={`Perfil de altitud de ${Math.round(geometry.min)} a ${Math.round(geometry.max)} m`}
    >
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={`0,100 ${line} 100,100`} fill={`url(#spark-${color.replace('#', '')})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
      {geometry.marker ? (
        <g>
          <line
            x1={geometry.marker.x}
            y1={0}
            x2={geometry.marker.x}
            y2={100}
            stroke="#f8fafc"
            strokeWidth="1"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
            opacity="0.7"
          />
          <circle cx={geometry.marker.x} cy={geometry.marker.y} r="2.4" fill="#f8fafc" />
        </g>
      ) : null}
    </svg>
  );
}

/** Perfil de un entrenamiento por bloques, con colores por tipo. */
export function WorkoutSparkline({
  blocks,
  ftp,
  height = 52,
  activeIndex,
}: {
  blocks: Array<{
    id: string;
    type: string;
    duration: number;
    targetMode: 'ftp' | 'watts';
    targetValue: number;
    targetEndValue?: number;
  }>;
  ftp: number;
  height?: number;
  activeIndex?: number;
}) {
  const total = blocks.reduce((a, b) => a + b.duration, 0) || 1;
  const watts = (mode: 'ftp' | 'watts', value: number) => (mode === 'watts' ? value : (value / 100) * ftp);
  const maxW =
    Math.max(
      120,
      ...blocks.map(b => watts(b.targetMode, b.targetValue)),
      ...blocks.map(b => watts(b.targetMode, b.targetEndValue ?? b.targetValue)),
    ) * 1.15;
  let x = 0;
  const shapes = blocks.map((b, i) => {
    const w = (b.duration / total) * 100;
    const startH = (watts(b.targetMode, b.targetValue) / maxW) * 100;
    const endH = (watts(b.targetMode, b.targetEndValue ?? b.targetValue) / maxW) * 100;
    const shape = {
      x,
      w,
      startH,
      endH,
      color: BLOCK_COLORS[b.type] ?? ACCENT,
      active: activeIndex === i,
    };
    x += w;
    return shape;
  });
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{ height }}
      className="w-full"
      role="img"
      aria-label={`Perfil del entrenamiento: ${blocks.length} bloques`}
    >
      {shapes.map((s, i) => (
        <polygon
          key={i}
          points={`${s.x},100 ${s.x},${100 - s.startH} ${s.x + Math.max(s.w - 0.3, 0.4)},${100 - s.endH} ${s.x + Math.max(s.w - 0.3, 0.4)},100`}
          fill={s.color}
          opacity={activeIndex === undefined || s.active ? 0.9 : 0.35}
        />
      ))}
    </svg>
  );
}
