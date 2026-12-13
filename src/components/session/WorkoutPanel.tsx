import { SkipForward, Volume2, VolumeX } from 'lucide-react';
import { ProgressBar } from '@/components/ui';
import { useSessionStore } from '@/store/useSessionStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { blockTargetEndWatts, blockTargetWatts, workoutDuration, workoutSteps } from '@/data/workouts';
import { formatDuration } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { BLOCK_COLORS } from '@/lib/colors';
import { useI18n, type MessageKey } from '@/i18n';

const TYPE_NAME_KEYS: Record<string, MessageKey> = {
  warmup: 'block.warmup',
  interval: 'block.interval',
  recovery: 'block.recovery',
  ramp: 'block.ramp',
  cooldown: 'block.cooldown',
  steady: 'block.steady',
};

/** Panel del bloque actual del entrenamiento estructurado. */
export function WorkoutPanel() {
  const { t } = useI18n();
  const typeName = (type: string) => {
    const key = TYPE_NAME_KEYS[type];
    return key ? t(key) : type;
  };
  const workout = useSessionStore(s => s.workout);
  const currentStepIndex = useSessionStore(s => s.currentStepIndex);
  const stepRemaining = useSessionStore(s => s.stepRemaining);
  const stepTarget = useSessionStore(s => s.stepTarget);
  const stepCadence = useSessionStore(s => s.stepCadence);
  const workoutAdvance = useSessionStore(s => s.workoutAdvance);
  const elapsed = useSessionStore(s => s.elapsed);
  const skipInterval = useSessionStore(s => s.skipInterval);
  const ftp = useProfileStore(s => s.profile.ftp);
  const voiceEnabled = useSettingsStore(s => s.settings.voiceEnabled);

  if (!workout) return null;
  const steps = workoutSteps(workout);
  const total = workoutDuration(workout);
  const workoutTime = Math.max(0, elapsed + workoutAdvance);
  const current = steps[currentStepIndex];
  const next = steps[currentStepIndex + 1];

  return (
    <div className="panel flex min-h-0 flex-col p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="label">{t('workout.title')}</div>
          <p className="truncate text-xs font-medium text-slate-200">{workout.name}</p>
        </div>
        <span className="shrink-0 font-mono text-[0.625rem] text-slate-500">
          {formatDuration(workoutTime)} / {formatDuration(total)}
        </span>
      </div>
      <ProgressBar
        className="mt-2"
        value={workoutTime}
        max={total}
        height={5}
        color="#f97316"
        label="Progreso del entrenamiento"
      />

      {current ? (
        <div className="mt-3 rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[0.625rem] uppercase tracking-wider text-slate-500">
                {t('workout.block', { n: currentStepIndex + 1, total: steps.length })}
              </div>
              <div className="text-sm font-semibold text-slate-100">
                {current.block.label ?? typeName(current.block.type)}
              </div>
            </div>
            <span
              className="rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
              style={{ background: `${BLOCK_COLORS[current.block.type]}22`, color: BLOCK_COLORS[current.block.type] }}
            >
              {typeName(current.block.type)}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="label">{current.block.freeEffort ? t('workout.freeEffort') : t('workout.target')}</div>
              {current.block.freeEffort ? (
                <>
                  <div className="numeric text-xl font-bold text-violet-300">{t('workout.free')}</div>
                  <div className="text-[0.625rem] text-slate-500">{t('workout.freeRef', { w: stepTarget })}</div>
                </>
              ) : (
                <>
                  <div className="numeric text-xl font-bold text-accent-soft">
                    {stepTarget} W
                    {current.block.targetEndValue !== undefined ? (
                      <span className="text-xs font-medium text-slate-400">
                        {' '}
                        → {blockTargetEndWatts(current.block, ftp)} W
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[0.625rem] text-slate-500">
                    {t('workout.percentFtp', { pct: Math.round((stepTarget / Math.max(1, ftp)) * 100) })}
                  </div>
                </>
              )}
            </div>
            <div>
              <div className="label">{t('workout.remaining')}</div>
              <div className="numeric text-xl font-bold text-slate-100">{formatDuration(stepRemaining)}</div>
              <div className="text-[0.625rem] text-slate-500">{t('workout.ofBlock')}</div>
            </div>
            <div>
              <div className="label">{t('session.cadence')}</div>
              <div className="numeric text-xl font-bold text-slate-100">{stepCadence ?? '--'}</div>
              <div className="text-[0.625rem] text-slate-500">{t('workout.cadenceTarget')}</div>
            </div>
          </div>
          {next ? (
            <div className="mt-2 flex items-center justify-between border-t border-cockpit-700/50 pt-2 text-[0.625rem] text-slate-500">
              <span>
                {t('workout.next', {
                  label: next.block.label ?? typeName(next.block.type),
                  w: blockTargetWatts(next.block, ftp),
                })}
              </span>
              <button onClick={skipInterval} className="flex items-center gap-1 text-accent hover:underline">
                <SkipForward size={11} /> {t('workout.skip')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
        <ul className="space-y-1 pr-1">
          {steps.map((step, i) => {
            const done = i < currentStepIndex;
            const active = i === currentStepIndex;
            return (
              <li
                key={`${step.block.id}-${i}`}
                className={cn(
                  'flex items-center gap-2 rounded-lg px-2 py-1.5 text-[0.6875rem]',
                  active ? 'bg-cockpit-800 text-slate-100' : done ? 'text-slate-600' : 'text-slate-500',
                )}
              >
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: done ? '#334155' : BLOCK_COLORS[step.block.type] }}
                />
                <span className="w-10 shrink-0 font-mono text-[0.625rem] text-slate-600">
                  {formatDuration(step.startSec)}
                </span>
                <span className="flex-1 truncate">{step.block.label ?? typeName(step.block.type)}</span>
                <span className="shrink-0 font-mono text-[0.625rem]">{blockTargetWatts(step.block, ftp)} W</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-cockpit-700/50 pt-2 text-[0.625rem] text-slate-500">
        <span className="flex items-center gap-1">
          {voiceEnabled ? <Volume2 size={11} /> : <VolumeX size={11} />}
          {voiceEnabled ? t('workout.voiceOn') : t('workout.voiceOff')}
        </span>
        <span>{Math.round((workoutTime / total) * 100)}%</span>
      </div>
    </div>
  );
}
