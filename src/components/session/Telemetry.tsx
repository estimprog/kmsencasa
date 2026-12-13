import { useMemo } from 'react';
import { Activity, Gauge, HeartPulse, Mountain, Timer, Zap } from 'lucide-react';
import { Metric } from '@/components/ui';
import { useSessionStore } from '@/store/useSessionStore';
import { useSensorStore } from '@/store/useSensorStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { zoneForHr, zoneForPower } from '@/lib/zones';
import { formatDistance, formatDuration, formatSpeed } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { labelKey } from '@/i18n/labels';

function LivePowerSparkline({ powers, ftp }: { powers: number[]; ftp: number }) {
  const geometry = useMemo(() => {
    if (powers.length < 2) return null;
    const max = Math.max(ftp * 1.3, 100, ...powers);
    const points = powers
      .map((p, i) => `${((i / (powers.length - 1)) * 100).toFixed(2)},${(100 - (p / max) * 94 - 3).toFixed(2)}`)
      .join(' ');
    return { points, max };
  }, [powers, ftp]);

  if (!geometry) {
    return <div className="h-10 rounded-lg bg-cockpit-800/40" />;
  }
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-10 w-full" aria-label="Potencia reciente">
      <polygon points={`0,100 ${geometry.points} 100,100`} fill="rgba(34,211,238,0.14)" />
      <polyline
        points={geometry.points}
        fill="none"
        stroke="#22d3ee"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Panel principal del HUD: potencia, pulso, cadencia, velocidad, distancia... */
export function SessionHud() {
  const { t } = useI18n();
  const zoneText = (name: string) => {
    const key = labelKey(name);
    return key ? t(key) : name;
  };
  const rawPower = useSessionStore(s => s.power);
  const smoothedPower = useSessionStore(s => s.smoothedPower);
  const avgPower = useSessionStore(s => s.avgPower);
  const np = useSessionStore(s => s.normalizedPower);
  const maxPower = useSessionStore(s => s.maxPower);
  const cadence = useSessionStore(s => s.cadence);
  const hr = useSessionStore(s => s.heartRate);
  const speed = useSessionStore(s => s.speed);
  const distance = useSessionStore(s => s.distance);
  const elapsed = useSessionStore(s => s.elapsed);
  const gearIndex = useSessionStore(s => s.gearIndex);
  const gearCount = useSessionStore(s => s.gearCount);
  const grade = useSessionStore(s => s.grade);
  const powerTrace = useSessionStore(s => s.powerTrace);
  const simulatedPower = useSessionStore(s => s.simulatedPower);
  const profile = useProfileStore(s => s.profile);
  const settings = useSettingsStore(s => s.settings);
  const units = settings.units;
  const trainerConnected = useSensorStore(s => s.statuses.trainer.connected);
  const externalPower = useSensorStore(s => s.externalPower);
  const powerSource = externalPower !== null ? 'potenciómetro externo' : trainerConnected ? 'rodillo FTMS' : 'simulada';

  const smoothing = settings.powerSmoothingSec ?? 3;
  const power = smoothing > 0 ? smoothedPower : rawPower;
  const powerZone = zoneForPower(profile.ftp, power);
  const hrZone = hr > 0 ? zoneForHr(profile.maxHr, profile.restHr, hr) : null;
  const wkg = profile.weightKg > 0 ? power / profile.weightKg : 0;
  const markerPct = Math.min(130, (power / Math.max(1, profile.ftp)) * 100);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div className="panel relative col-span-full overflow-hidden p-4 xl:col-span-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="label flex items-center gap-1.5">
              <Zap size={12} /> {t('session.power')}
            </div>
            <div className="numeric mt-1 text-7xl font-bold leading-none text-slate-50">
              {power}
              <span className="ml-2 text-lg font-medium text-slate-500">W</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold"
                style={{ background: `${powerZone.color}22`, color: powerZone.color }}
              >
                Z{powerZone.zone} · {zoneText(powerZone.name)}
              </span>
              {simulatedPower ? (
                <span className="text-[0.625rem] text-amber-300/80">{t('session.simulatedPower')}</span>
              ) : null}
            </div>
          </div>
          <div className="text-right">
            <div className="label">{t('session.wkg')}</div>
            <div className="numeric text-3xl font-semibold text-slate-100">{wkg.toFixed(2)}</div>
            <div className="mt-1 text-[0.625rem] text-slate-500">FTP {profile.ftp} W</div>
          </div>
        </div>

        <div className="mt-4">
          <div className="relative h-2.5 overflow-hidden rounded-full bg-gradient-to-r from-slate-500 via-emerald-500 via-40% to-red-500">
            <div className="absolute inset-y-0 w-px bg-white/80" style={{ left: `${Math.min(99, markerPct)}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[0.625rem] text-slate-500">
            <span>0%</span>
            <span>FTP</span>
            <span>130%</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-cockpit-700/60 pt-3">
          <Metric label={t('session.metricAvg')} value={avgPower} unit="W" size="sm" />
          <Metric label={t('session.metricNp')} value={np || '--'} unit={np ? 'W' : undefined} size="sm" />
          <Metric label={t('session.metricMax')} value={maxPower} unit="W" size="sm" />
        </div>
        <div className="mt-3 border-t border-cockpit-700/60 pt-2">
          <div className="label mb-1">{t('session.last5')}</div>
          <LivePowerSparkline powers={powerTrace} ftp={profile.ftp} />
        </div>
      </div>

      <div className="panel p-3">
        <div className="label flex items-center gap-1.5">
          <HeartPulse size={12} /> {t('session.hr')}
        </div>
        <div className="numeric mt-1 text-4xl font-semibold" style={{ color: hrZone?.color ?? '#e2e8f0' }}>
          {hr || '--'}
          <span className="ml-1 text-sm text-slate-500">bpm</span>
        </div>
        {hrZone ? (
          <span
            className="mt-1 inline-block rounded-full px-2 py-0.5 text-[0.625rem] font-medium"
            style={{ background: `${hrZone.color}22`, color: hrZone.color }}
          >
            Z{hrZone.zone} · {zoneText(hrZone.name)}
          </span>
        ) : (
          <p className="mt-1 text-[0.625rem] text-slate-500">{t('session.connectHr')}</p>
        )}
        <div className="mt-4 space-y-3 border-t border-cockpit-700/60 pt-3">
          <Metric label={t('session.cadence')} value={cadence || '--'} unit="rpm" size="sm" />
        </div>
      </div>

      <div className="panel p-3">
        <div className="label flex items-center gap-1.5">
          <Gauge size={12} /> {t('session.speed')}
        </div>
        <div className="numeric mt-1 text-4xl font-semibold text-slate-100">
          {(units === 'imperial' ? speed * 0.621371 : speed).toFixed(1)}
          <span className="ml-1 text-sm text-slate-500">{units === 'imperial' ? 'mph' : 'km/h'}</span>
        </div>
        <div className="mt-4 space-y-3 border-t border-cockpit-700/60 pt-3">
          <Metric label={t('session.distance')} value={formatDistance(distance, units)} size="sm" />
          <Metric
            label={t('session.gradeShort')}
            value={`${grade > 0 ? '+' : ''}${grade.toFixed(1)}`}
            unit="%"
            size="sm"
          />
        </div>
        <div className="mt-3 flex items-center gap-2 border-t border-cockpit-700/60 pt-3 text-[0.6875rem] text-slate-500">
          <Timer size={12} /> {formatDuration(elapsed)}
          <span className="ml-auto flex items-center gap-1">
            <Mountain size={12} /> {formatSpeed(speed, units)}
          </span>
        </div>
      </div>

      <div className="panel col-span-full flex items-center gap-4 overflow-hidden p-3 xl:col-span-4">
        <Activity size={16} className="shrink-0 text-accent" />
        <p className="truncate text-xs text-slate-500">
          {simulatedPower
            ? 'Sin sensores conectados: se muestra una potencia simulada para que puedas probar la app.'
            : `Fuente de potencia: ${powerSource} · Marcha ${gearIndex}/${gearCount} · Pendiente ${grade.toFixed(1)}%`}
        </p>
      </div>
    </div>
  );
}
