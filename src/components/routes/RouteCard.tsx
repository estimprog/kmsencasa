import { useMemo } from 'react';
import { Mountain, Play, Route as RouteIcon, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { ElevationSparkline } from '@/components/charts/Sparklines';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useProfileStore } from '@/store/useProfileStore';
import { estimateRouteDuration } from '@/lib/physics';
import { formatDistance, formatDuration } from '@/lib/utils';
import { useI18n } from '@/i18n';
import type { RouteData } from '@/types';

export function RouteCard({
  route,
  onStart,
  onDelete,
}: {
  route: RouteData;
  onStart: () => void;
  onDelete?: () => void;
}) {
  const { t } = useI18n();
  const units = useSettingsStore(s => s.settings.units);
  const profile = useProfileStore(s => s.profile);
  const eta = useMemo(
    () => estimateRouteDuration(route.points, Math.max(50, profile.ftp * 0.8), profile.weightKg + profile.bikeWeightKg),
    [route, profile.ftp, profile.weightKg, profile.bikeWeightKg],
  );
  return (
    <div className="panel flex min-w-0 flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <RouteIcon size={14} className="shrink-0 text-accent" />
            <h3 className="truncate text-sm font-semibold text-slate-100">{route.name}</h3>
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{route.description ?? t('card.importedRoute')}</p>
        </div>
        <Badge tone="neutral" className="shrink-0 uppercase">
          {route.source === 'sample' ? t('card.included') : route.source}
        </Badge>
      </div>

      <div className="my-3">
        <ElevationSparkline points={route.points} height={56} />
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-cockpit-700/60 pt-2 text-center sm:grid-cols-4">
        <div>
          <div className="label">{t('card.distance')}</div>
          <div className="numeric text-xs text-slate-200">{formatDistance(route.distance, units)}</div>
        </div>
        <div>
          <div className="label">{t('card.elevation')}</div>
          <div className="numeric flex items-center justify-center gap-0.5 text-xs text-slate-200">
            <Mountain size={10} className="text-slate-500" /> {route.elevationGain} m
          </div>
        </div>
        <div>
          <div className="label">{t('card.avgGrade')}</div>
          <div className="numeric text-xs text-slate-200">{route.avgGrade.toFixed(1)}%</div>
        </div>
        <div>
          <div className="label" title={t('card.etaHint')}>
            {t('card.eta')}
          </div>
          <div className="numeric text-xs text-slate-200">{eta > 0 ? formatDuration(eta) : '--'}</div>
        </div>
      </div>

      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="primary" className="flex-1" onClick={onStart}>
          <Play size={13} /> {t('card.train')}
        </Button>
        {onDelete ? (
          <Button size="sm" variant="danger" onClick={onDelete} aria-label={t('card.deleteRoute')}>
            <Trash2 size={13} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
