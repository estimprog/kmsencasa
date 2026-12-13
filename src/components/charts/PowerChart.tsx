import { useMemo } from 'react';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TelemetrySample } from '@/types';
import { formatDuration } from '@/lib/utils';
import { ACCENT } from '@/lib/colors';

function downsample(samples: TelemetrySample[], max = 600): TelemetrySample[] {
  if (samples.length <= max) return samples;
  const step = Math.ceil(samples.length / max);
  return samples.filter((_, i) => i % step === 0 || i === samples.length - 1);
}

/** Gráfica de potencia y pulso de una sesión (Recharts). */
export function PowerChart({ samples, height = 260 }: { samples: TelemetrySample[]; height?: number }) {
  const data = useMemo(
    () =>
      downsample(samples).map(s => ({
        t: s.t,
        time: formatDuration(s.t),
        power: Math.round(s.power),
        hr: s.hr > 0 ? Math.round(s.hr) : null,
      })),
    [samples],
  );

  // Tabla de datos alternativa (el SVG de Recharts no es navegable).
  const tableRows = useMemo(() => {
    const step = Math.max(1, Math.ceil(samples.length / 40));
    return samples
      .filter((_, i) => i % step === 0 || i === samples.length - 1)
      .map(s => ({ t: s.t, power: Math.round(s.power), hr: s.hr > 0 ? Math.round(s.hr) : null }));
  }, [samples]);

  // Resumen textual para lectores de pantalla (el SVG de Recharts no lo es).
  const summary = useMemo(() => {
    if (!samples.length) return '';
    const powers = samples.map(s => s.power);
    const avg = Math.round(powers.reduce((a, b) => a + b, 0) / powers.length);
    const max = Math.max(...powers);
    const hrs = samples.filter(s => s.hr > 0).map(s => s.hr);
    const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null;
    return `Potencia y pulso durante ${formatDuration(samples[samples.length - 1].t)}: potencia media ${avg} W, máxima ${max} W${
      avgHr !== null ? `, pulso medio ${avgHr} bpm` : ''
    }.`;
  }, [samples]);

  if (!data.length) {
    return <div className="flex h-40 items-center justify-center text-xs text-slate-500">Sin datos de telemetría.</div>;
  }

  return (
    <figure style={{ height }} className="m-0 w-full">
      <figcaption className="sr-only">{summary}</figcaption>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <defs>
            <linearGradient id="powerFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.35} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1b2432" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="time"
            tick={{ fill: '#64748b', fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: '#243041' }}
            minTickGap={40}
          />
          <YAxis
            yAxisId="power"
            tick={{ fill: '#64748b', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <YAxis
            yAxisId="hr"
            orientation="right"
            tick={{ fill: '#64748b', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            width={36}
            domain={[60, 200]}
          />
          <Tooltip
            contentStyle={{ background: '#0f141d', border: '1px solid #243041', borderRadius: 12, fontSize: 12 }}
            labelStyle={{ color: '#94a3b8' }}
            itemStyle={{ color: '#e2e8f0' }}
          />
          <Area
            yAxisId="power"
            type="monotone"
            dataKey="power"
            name="Potencia (W)"
            stroke={ACCENT}
            strokeWidth={1.6}
            fill="url(#powerFill)"
            dot={false}
          />
          <Line
            yAxisId="hr"
            type="monotone"
            dataKey="hr"
            name="Pulso (bpm)"
            stroke="#f97316"
            strokeWidth={1.4}
            dot={false}
            connectNulls
          />
          <Legend wrapperStyle={{ fontSize: 10, color: '#94a3b8' }} iconType="circle" iconSize={7} />
        </ComposedChart>
      </ResponsiveContainer>
      <details className="mt-1 rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 px-3 py-2 text-[0.6875rem] text-slate-400">
        <summary className="cursor-pointer select-none">Ver datos de la gráfica</summary>
        <div className="mt-2 max-h-48 overflow-y-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-1">Tiempo</th>
                <th className="py-1">Potencia</th>
                <th className="py-1">Pulso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-700/40">
              {tableRows.map(row => (
                <tr key={row.t}>
                  <td className="py-0.5 font-mono">{formatDuration(row.t)}</td>
                  <td className="py-0.5">{row.power} W</td>
                  <td className="py-0.5">{row.hr ?? '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
