import { useMemo } from 'react';
import { Mountain, Route, Timer, TrendingDown, TrendingUp } from 'lucide-react';
import { ElevationSparkline } from '@/components/charts/Sparklines';
import { useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { formatDistance, formatDuration, formatSpeed } from '@/lib/utils';
import { formatGrade, gradeColor, gradeLabel } from '@/lib/grade';
import { ProgressBar } from '@/components/ui';
import { useI18n } from '@/i18n';
import { labelKey } from '@/i18n/labels';

/** Vista previa de los próximos 1.000 m: pendiente actual, siguiente, ETA... */
export function RoutePreviewPanel() {
  const { t } = useI18n();
  const gradeText = (grade: number) => {
    const key = labelKey(gradeLabel(grade));
    return key ? t(key) : gradeLabel(grade);
  };
  const route = useSessionStore(s => s.route);
  const distance = useSessionStore(s => s.distance);
  const preview = useSessionStore(s => s.preview);
  const speed = useSessionStore(s => s.speed);
  const power = useSessionStore(s => s.power);
  const cadence = useSessionStore(s => s.cadence);
  const units = useSettingsStore(s => s.settings.units);

  // Los hooks SIEMPRE van antes de cualquier return condicional.
  const startDistance = Math.max(0, distance);
  const windowMeters = preview?.windowMeters ?? 0;
  const windowEnd = route ? Math.min(route.distance, startDistance + windowMeters) : 0;
  const windowPoints = useMemo(() => {
    if (!route || !windowMeters) return [];
    return route.points
      .filter(p => p.distance >= startDistance && p.distance <= windowEnd)
      .map(p => ({ distance: p.distance - startDistance, ele: p.ele }));
  }, [route, startDistance, windowEnd, windowMeters]);

  if (!route) {
    return (
      <div className="panel p-4 text-xs text-slate-500">
        <div className="flex items-center gap-2 text-slate-300">
          <Route size={14} className="text-accent" /> {t('preview.freeSession')}
        </div>
        <p className="mt-1 leading-relaxed">{t('preview.freeHint')}</p>
      </div>
    );
  }

  if (!preview) {
    return <div className="panel animate-pulse p-4 text-xs text-slate-500">{t('preview.calculating')}</div>;
  }

  return (
    <div className="panel p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Route size={14} className="shrink-0 text-accent" />
          <span className="truncate text-xs font-medium text-slate-200">{route.name}</span>
        </div>
        <span className="shrink-0 font-mono text-[0.625rem] text-slate-500">
          {formatDistance(distance, units)} / {formatDistance(route.distance, units)}
        </span>
      </div>
      <ProgressBar className="mt-2" value={distance} max={route.distance} height={5} label="Progreso en la ruta" />

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <div className="label">{t('preview.currentGrade')}</div>
          <div className="numeric text-lg font-semibold" style={{ color: gradeColor(preview.currentGrade) }}>
            {formatGrade(preview.currentGrade)}
          </div>
          <div className="text-[0.625rem] text-slate-500">{gradeText(preview.currentGrade)}</div>
        </div>
        <div>
          <div className="label">{t('preview.next250')}</div>
          <div
            className="numeric flex items-center gap-1 text-lg font-semibold"
            style={{ color: gradeColor(preview.nextGrade) }}
          >
            {preview.nextGrade >= preview.currentGrade ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            {formatGrade(preview.nextGrade)}
          </div>
          <div className="text-[0.625rem] text-slate-500">{gradeText(preview.nextGrade)}</div>
        </div>
        <div>
          <div className="label">{t('preview.remaining')}</div>
          <div className="numeric text-lg font-semibold text-slate-200">{formatDistance(preview.remaining, units)}</div>
          <div className="flex items-center gap-1 text-[0.625rem] text-slate-500">
            <Mountain size={10} /> +{preview.elevationRemaining} m
          </div>
        </div>
        <div>
          <div className="label">ETA</div>
          <div className="numeric text-lg font-semibold text-slate-200">
            {Number.isFinite(preview.etaSec) ? formatDuration(preview.etaSec) : '--'}
          </div>
          <div className="flex items-center gap-1 text-[0.625rem] text-slate-500">
            <Timer size={10} /> {t('preview.speedAt', { speed: formatSpeed(speed, units) })}
          </div>
        </div>
      </div>

      {/* En vivo: en las vistas Mapa/Perfil no hay HUD completo, así que estos
          valores se muestran también aquí. */}
      <div className="mt-3 grid grid-cols-3 gap-3 border-t border-cockpit-700/60 pt-2">
        <div>
          <div className="label">{t('preview.speed')}</div>
          <div className="numeric text-lg font-semibold text-slate-200">{formatSpeed(speed, units)}</div>
        </div>
        <div>
          <div className="label">{t('preview.power')}</div>
          <div className="numeric text-lg font-semibold text-slate-200">
            {power}
            <span className="ml-1 text-[0.625rem] font-medium text-slate-500">W</span>
          </div>
        </div>
        <div>
          <div className="label">{t('preview.cadence')}</div>
          <div className="numeric text-lg font-semibold text-slate-200">
            {cadence || '--'}
            <span className="ml-1 text-[0.625rem] font-medium text-slate-500">rpm</span>
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-cockpit-700/60 pt-2">
        <div className="mb-1 flex items-center justify-between text-[0.625rem] text-slate-500">
          <span>{t('preview.window', { m: Math.round(preview.windowMeters) })}</span>
          <span className="font-mono">
            {Math.round(windowPoints[0]?.ele ?? 0)} → {Math.round(windowPoints[windowPoints.length - 1]?.ele ?? 0)} m
          </span>
        </div>
        <ElevationSparkline points={windowPoints} height={46} color="#a855f7" />
      </div>
    </div>
  );
}
