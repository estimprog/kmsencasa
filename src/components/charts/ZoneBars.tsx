import type { Zone } from '@/lib/zones';
import { formatDuration } from '@/lib/utils';

/** Distribución de tiempo en zonas (resumen post-sesión). */
export function ZoneBars({ data }: { data: Array<{ zone: Zone; seconds: number }> }) {
  const max = Math.max(1, ...data.map(d => d.seconds));
  if (!data.length || data.every(d => d.seconds === 0)) {
    return <p className="text-xs text-slate-500">Sin datos suficientes para calcular zonas.</p>;
  }
  return (
    <div className="space-y-2">
      {data.map(({ zone, seconds }) => (
        <div key={zone.zone} className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[0.6875rem] text-slate-500">
            Z{zone.zone} <span className="hidden sm:inline">{zone.name}</span>
          </span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-cockpit-800">
            <div
              className="h-full rounded-full"
              style={{ width: `${(seconds / max) * 100}%`, background: zone.color }}
            />
          </div>
          <span className="w-14 shrink-0 text-right font-mono text-[0.6875rem] text-slate-400">
            {formatDuration(seconds)}
          </span>
        </div>
      ))}
    </div>
  );
}
