import { useEffect, useMemo, useRef, useState } from 'react';
import { Flag, Ghost, Layers, Maximize2, Minimize2, Minus, Pause, Play, Plus, Target, ZoomIn } from 'lucide-react';
import { useSessionStore } from '@/store/useSessionStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { zoneForHr, zoneForPower } from '@/lib/zones';
import { formatDistance, formatDuration, formatSpeed } from '@/lib/utils';
import { ElevationSparkline } from '@/components/charts/Sparklines';
import { ProgressBar } from '@/components/ui';
import { SESSION_MAP_LAYERS, type SessionMapLayer } from '@/lib/mapLayers';
import { useI18n } from '@/i18n';
import { labelKey } from '@/i18n/labels';
import { cn } from '@/lib/utils';

function Stat({ label, value, unit, color }: { label: string; value: string | number; unit?: string; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-slate-400">{label}</div>
      <div className="numeric text-lg font-semibold leading-tight text-slate-100" style={color ? { color } : undefined}>
        {value}
        {unit ? <span className="ml-1 text-[0.625rem] font-medium text-slate-400">{unit}</span> : null}
      </div>
    </div>
  );
}

const overlayButton =
  'touch-target flex h-8 w-8 items-center justify-center rounded-lg border border-cockpit-600 bg-cockpit-800 text-slate-200 transition-colors hover:border-accent/50 hover:text-white disabled:opacity-30';

/**
 * Datos en vivo superpuestos al mapa (vista «All»). El contenedor no captura el
 * puntero para no bloquear el arrastre del mapa; sólo la barra de controles lo
 * hace. Los valores cambian a 4 Hz: no hay región aria-live (no se anuncian
 * solos) y se ofrece un resumen estable para lectores de pantalla.
 */
export function SessionLiveOverlay({
  hasMap = true,
  immersive,
  onToggleImmersive,
  mapLayer,
  onChangeLayer,
  dimmed,
}: {
  /** Sin mapa (sesiones libres/entreno): se ocultan sus controles. */
  hasMap?: boolean;
  immersive: boolean;
  onToggleImmersive: () => void;
  mapLayer: SessionMapLayer;
  onChangeLayer: (layer: SessionMapLayer) => void;
  dimmed: boolean;
}) {
  const { t } = useI18n();
  const zoneText = (name: string) => {
    const key = labelKey(name);
    return key ? t(key) : name;
  };
  const power = useSessionStore(s => s.power);
  const speed = useSessionStore(s => s.speed);
  const cadence = useSessionStore(s => s.cadence);
  const heartRate = useSessionStore(s => s.heartRate);
  const grade = useSessionStore(s => s.grade);
  const elapsed = useSessionStore(s => s.elapsed);
  const distance = useSessionStore(s => s.distance);
  const gearIndex = useSessionStore(s => s.gearIndex);
  const gearCount = useSessionStore(s => s.gearCount);
  const lap = useSessionStore(s => s.lap);
  const paused = useSessionStore(s => s.paused);
  const togglePause = useSessionStore(s => s.togglePause);
  const shiftGear = useSessionStore(s => s.shiftGear);
  const applyButtonAction = useSessionStore(s => s.applyButtonAction);
  const route = useSessionStore(s => s.route);
  const preview = useSessionStore(s => s.preview);
  const ghost = useSessionStore(s => s.ghost);
  const ghostDelta = useSessionStore(s => s.ghostDelta);
  const ghostTime = useSessionStore(s => s.ghostTime);
  const workout = useSessionStore(s => s.workout);
  const currentStepIndex = useSessionStore(s => s.currentStepIndex);
  const stepLabel = useSessionStore(s => s.stepLabel);
  const stepTarget = useSessionStore(s => s.stepTarget);
  const stepCadence = useSessionStore(s => s.stepCadence);
  const stepElapsed = useSessionStore(s => s.stepElapsed);
  const stepRemaining = useSessionStore(s => s.stepRemaining);
  const profile = useProfileStore(s => s.profile);
  const units = useSettingsStore(s => s.settings.units);

  // Modo minimal: sólo potencia, pulso y velocidad.
  const [compact, setCompact] = useState(false);
  const dimTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (dimTimer.current !== null) window.clearTimeout(dimTimer.current);
    },
    [],
  );

  const powerZone = zoneForPower(profile.ftp, power);
  const hrZone = heartRate > 0 ? zoneForHr(profile.maxHr, profile.restHr, heartRate) : null;
  const wkg = profile.weightKg > 0 ? power / profile.weightKg : 0;
  const ftpPct = profile.ftp > 0 ? Math.round((power / profile.ftp) * 100) : 0;
  const markerPct = Math.min(130, (power / Math.max(1, profile.ftp)) * 100);
  const blockTotal = stepElapsed + stepRemaining;
  const blockPct = blockTotal > 0 ? Math.min(100, (stepElapsed / blockTotal) * 100) : 0;

  const windowPoints = useMemo(() => {
    if (!route || !preview?.windowMeters) return [];
    const start = Math.max(0, distance);
    const end = Math.min(route.distance, start + preview.windowMeters);
    return route.points
      .filter(p => p.distance >= start && p.distance <= end)
      .map(p => ({ distance: p.distance - start, ele: p.ele }));
  }, [route, distance, preview?.windowMeters]);

  return (
    <div
      role="group"
      aria-label="Datos de la sesión sobre el mapa"
      className="pointer-events-none absolute inset-0 z-[1100] flex flex-col justify-between p-2.5 sm:p-3"
    >
      <p className="sr-only">{t('overlay.srSummary')}</p>

      <div className="flex items-start justify-between gap-2">
        {/* Potencia con barra de zonas y marcador de FTP */}
        <div
          className={cn(
            'rounded-2xl border border-cockpit-700/60 bg-cockpit-950/80 backdrop-blur transition-opacity duration-500',
            dimmed ? 'opacity-0' : 'opacity-100',
            compact ? 'px-3 py-1.5' : 'px-3 py-2',
          )}
        >
          {compact ? (
            <div className="flex items-center gap-2 text-xs">
              <span className="numeric font-bold text-slate-50">{power} W</span>
              <span style={{ color: hrZone?.color ?? '#e2e8f0' }}>{heartRate || '--'} bpm</span>
              <span className="text-slate-300">{formatSpeed(speed, units)}</span>
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {t('session.power')}
                </div>
                <span className="text-[0.625rem] text-slate-400">{t('session.ftpPercent', { pct: ftpPct })}</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="numeric text-4xl font-bold leading-none text-slate-50">{power}</span>
                <span className="text-xs text-slate-400">W</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.625rem]">
                <span
                  className="rounded-full px-2 py-0.5 font-semibold"
                  style={{ background: `${powerZone.color}22`, color: powerZone.color }}
                >
                  Z{powerZone.zone} · {zoneText(powerZone.name)}
                </span>
                <span className="text-slate-400">
                  {wkg.toFixed(2)} {t('session.wkg')}
                </span>
              </div>
              <div
                aria-hidden
                className="relative mt-2 h-1.5 w-full min-w-[140px] overflow-hidden rounded-full bg-gradient-to-r from-slate-500 via-emerald-500 via-40% to-red-500"
              >
                <div className="absolute inset-y-0 w-px bg-white/90" style={{ left: `${Math.min(99, markerPct)}%` }} />
              </div>
            </>
          )}
        </div>

        {!compact ? (
          <div
            className={cn(
              'rounded-2xl border border-cockpit-700/60 bg-cockpit-950/80 px-3 py-2 text-right backdrop-blur transition-opacity duration-500',
              dimmed ? 'opacity-0' : 'opacity-100',
            )}
          >
            <div className="numeric text-2xl font-bold leading-none text-slate-50">{formatDuration(elapsed)}</div>
            <div className="mt-1 font-mono text-[0.6875rem] text-slate-300">
              {formatDistance(distance, units)}
              {route ? ` / ${formatDistance(route.distance, units)}` : ''}
            </div>
            <div className="font-mono text-[0.6875rem] text-slate-400">{formatSpeed(speed, units)}</div>
          </div>
        ) : null}
      </div>

      {/* Bloque actual del entrenamiento con progreso y cadencia objetivo */}
      {workout && !compact ? (
        <div
          className={cn(
            'mx-auto w-full max-w-md rounded-2xl border border-cockpit-700/60 bg-cockpit-950/80 px-3 py-2 backdrop-blur transition-opacity duration-500',
            dimmed ? 'opacity-0' : 'opacity-100',
          )}
        >
          <div className="flex items-center justify-between gap-2 text-[0.625rem] text-slate-400">
            <span className="flex min-w-0 items-center gap-1">
              <Target size={11} className="shrink-0 text-accent" />
              <span className="truncate">{stepLabel}</span>
            </span>
            <span className="shrink-0 font-mono text-slate-300">
              {stepTarget} W · {formatDuration(stepRemaining)}
            </span>
          </div>
          <ProgressBar
            className="mt-1.5"
            value={blockPct}
            max={100}
            height={4}
            color="#f97316"
            label="Progreso del bloque"
          />
          <div className="mt-1 flex justify-between text-[0.625rem] text-slate-500">
            <span>{t('overlay.cadenceTarget', { rpm: stepCadence ?? '--' })}</span>
            <span>{t('overlay.block', { n: currentStepIndex + 1, total: workout.blocks.length })}</span>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        {ghost && !compact ? (
          <div className="flex justify-end">
            <div
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.6875rem] backdrop-blur transition-opacity duration-500',
                ghostDelta !== null && ghostDelta <= 0
                  ? 'border-emerald-500/30 bg-cockpit-950/80 text-emerald-300'
                  : 'border-amber-500/30 bg-cockpit-950/80 text-amber-300',
                dimmed ? 'opacity-0' : 'opacity-100',
              )}
            >
              <Ghost size={11} />
              <span>
                {ghostDelta === null
                  ? t('overlay.comparing')
                  : `${ghostDelta <= 0 ? '−' : '+'}${Math.abs(ghostDelta).toFixed(1)} s`}
              </span>
              <span className="text-slate-400">
                · {formatDuration(ghostTime ?? 0)} / {formatDuration(elapsed)} · {t('overlay.record')}{' '}
                {formatDuration(ghost.duration)}
              </span>
            </div>
          </div>
        ) : null}

        <div
          onPointerDown={e => e.stopPropagation()}
          className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-cockpit-700/60 bg-cockpit-950/85 px-3 py-2 backdrop-blur"
        >
          {!compact ? (
            <>
              <Stat label={t('session.cadence')} value={cadence || '--'} unit="rpm" />
              <Stat label={t('session.hr')} value={heartRate || '--'} unit="bpm" color={hrZone?.color} />
              <Stat label={t('session.gradeShort')} value={`${grade > 0 ? '+' : ''}${grade.toFixed(1)}`} unit="%" />
              <Stat label={t('session.gear')} value={`${gearIndex}/${gearCount}`} />
            </>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => applyButtonAction('lap')}
              className={overlayButton}
              aria-label={`Marcar vuelta (${lap})`}
            >
              <Flag size={14} />
            </button>
            <button
              onClick={() => applyButtonAction('zoom_map')}
              className={overlayButton}
              aria-label="Cambiar zoom del mapa"
            >
              <ZoomIn size={14} />
            </button>
            <button
              onClick={() => shiftGear(-1)}
              disabled={gearIndex <= 1}
              className={overlayButton}
              aria-label="Bajar marcha"
            >
              <Minus size={14} />
            </button>
            <button
              onClick={() => shiftGear(1)}
              disabled={gearIndex >= gearCount}
              className={overlayButton}
              aria-label="Subir marcha"
            >
              <Plus size={14} />
            </button>
            <button
              onClick={togglePause}
              className={overlayButton}
              aria-label={paused ? 'Reanudar la sesión' : 'Pausar la sesión'}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <button
              onClick={() => setCompact(v => !v)}
              className={overlayButton}
              aria-pressed={compact}
              aria-label={compact ? t('overlay.showAll') : t('overlay.minimal')}
            >
              <Layers size={14} />
            </button>
            {hasMap ? (
              <button
                onClick={onToggleImmersive}
                className={overlayButton}
                aria-label={immersive ? t('overlay.exitFullscreen') : t('overlay.fullscreen')}
              >
                {immersive ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            ) : null}
            {hasMap ? (
              <select
                value={mapLayer}
                onChange={e => onChangeLayer(e.target.value as SessionMapLayer)}
                aria-label={t('overlay.mapLayer')}
                className="touch-target h-8 rounded-lg border border-cockpit-600 bg-cockpit-800 px-1.5 text-[0.625rem] text-slate-200"
              >
                {SESSION_MAP_LAYERS.map(layer => (
                  <option key={layer.id} value={layer.id}>
                    {layer.label}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        {!compact && windowPoints.length > 1 ? (
          <div
            className={cn(
              'rounded-2xl border border-cockpit-700/60 bg-cockpit-950/80 p-2 backdrop-blur transition-opacity duration-500',
              dimmed ? 'opacity-0' : 'opacity-100',
            )}
          >
            <div className="mb-1 flex items-center justify-between text-[0.625rem] text-slate-400">
              <span>{t('preview.window', { m: Math.round(preview?.windowMeters ?? 0) })}</span>
              <span className="font-mono">
                {Math.round(windowPoints[0]?.ele ?? 0)} → {Math.round(windowPoints[windowPoints.length - 1]?.ele ?? 0)}{' '}
                m
              </span>
            </div>
            <ElevationSparkline points={windowPoints} height={34} color="#a855f7" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
