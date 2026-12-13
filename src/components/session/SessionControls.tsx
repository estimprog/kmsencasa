import { Flag, Gauge, Minus, Monitor, Mountain, Pause, Play, Plus, Target, Wind, ZoomIn } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSensorStore } from '@/store/useSensorStore';
import { formatGrade, gradeColor } from '@/lib/grade';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';

/** Controles de la sesión: modo de control, ERG/simulación/resistencia, pausa... */
export function SessionControls() {
  const { t } = useI18n();
  const controlMode = useSessionStore(s => s.controlMode);
  const setControlMode = useSessionStore(s => s.setControlMode);
  const targetPower = useSessionStore(s => s.targetPower);
  const nudgePower = useSessionStore(s => s.nudgePower);
  const setTargetPower = useSessionStore(s => s.setTargetPower);
  const resistance = useSessionStore(s => s.resistance);
  const setResistance = useSessionStore(s => s.setResistance);
  const manualGrade = useSessionStore(s => s.manualGrade);
  const setManualGrade = useSessionStore(s => s.setManualGrade);
  const grade = useSessionStore(s => s.grade);
  const paused = useSessionStore(s => s.paused);
  const togglePause = useSessionStore(s => s.togglePause);
  const lap = useSessionStore(s => s.lap);
  const applyButtonAction = useSessionStore(s => s.applyButtonAction);
  const fanOn = useSessionStore(s => s.fanOn);
  const wakeLockActive = useSessionStore(s => s.wakeLockActive);
  const mode = useSessionStore(s => s.mode);
  const route = useSessionStore(s => s.route);
  const powermatch = useSettingsStore(s => s.settings.powerMatchEnabled);
  const powerMatchAdj = useSensorStore(s => s.powerMatch);
  const fanEnabled = useSettingsStore(s => s.settings.fan.enabled);

  const modes: Array<{ id: 'erg' | 'sim' | 'resistance'; label: string; icon: typeof Target }> = [
    { id: 'erg', label: t('session.erg'), icon: Target },
    { id: 'sim', label: t('session.sim'), icon: Mountain },
    { id: 'resistance', label: t('session.resistance'), icon: Gauge },
  ];

  return (
    <div className="panel space-y-3 p-3">
      <div className="grid grid-cols-3 gap-1.5">
        {modes.map(m => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              onClick={() => setControlMode(m.id)}
              aria-pressed={controlMode === m.id}
              className={cn(
                'flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[0.625rem] font-medium transition-colors',
                controlMode === m.id
                  ? 'border-accent/50 bg-accent/10 text-accent-soft'
                  : 'border-cockpit-700 bg-cockpit-850 text-slate-500 hover:text-slate-300',
              )}
            >
              <Icon size={15} />
              {m.label}
            </button>
          );
        })}
      </div>

      {controlMode === 'erg' ? (
        <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/50 p-3">
          <div className="flex items-center justify-between">
            <span className="label">{t('session.targetPower')}</span>
            <span className="font-mono text-[0.625rem] text-slate-500">
              {powermatch ? `PM ${powerMatchAdj.erg >= 0 ? '+' : ''}${powerMatchAdj.erg} W` : 'ERG'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Button
              size="icon"
              variant="secondary"
              className="min-h-[48px] min-w-[48px]"
              onClick={() => nudgePower(-10)}
              aria-label={t('session.wattsDown')}
            >
              <Minus size={18} />
            </Button>
            <div className="numeric flex-1 text-center text-4xl font-bold text-slate-50">
              {targetPower}
              <span className="ml-1 text-sm font-medium text-slate-500">W</span>
            </div>
            <Button
              size="icon"
              variant="secondary"
              className="min-h-[48px] min-w-[48px]"
              onClick={() => nudgePower(10)}
              aria-label={t('session.wattsUp')}
            >
              <Plus size={18} />
            </Button>
          </div>
          <input
            type="range"
            min={40}
            max={600}
            step={5}
            value={targetPower}
            onChange={e => setTargetPower(Number(e.target.value))}
            className="mt-3"
            aria-label={t('session.targetPower')}
          />
        </div>
      ) : controlMode === 'sim' ? (
        <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/50 p-3">
          <div className="flex items-center justify-between">
            <span className="label">{t('session.grade')}</span>
            <span className="numeric text-lg font-semibold" style={{ color: gradeColor(grade) }}>
              {formatGrade(grade)}
            </span>
          </div>
          {mode === 'route' && route ? (
            <p className="mt-1 text-[0.625rem] leading-relaxed text-slate-500">
              {t('session.routeGradeInfo', { name: route.name })}
            </p>
          ) : (
            <>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="icon"
                  variant="secondary"
                  className="min-h-[48px] min-w-[48px]"
                  onClick={() => setManualGrade(manualGrade - 1)}
                  aria-label={`${t('session.grade')} -1%`}
                >
                  <Minus size={18} />
                </Button>
                <input
                  type="range"
                  min={-10}
                  max={20}
                  step={0.5}
                  value={manualGrade}
                  onChange={e => setManualGrade(Number(e.target.value))}
                  className="flex-1"
                  aria-label={t('session.grade')}
                />
                <Button
                  size="icon"
                  variant="secondary"
                  className="min-h-[48px] min-w-[48px]"
                  onClick={() => setManualGrade(manualGrade + 1)}
                  aria-label={`${t('session.grade')} +1%`}
                >
                  <Plus size={18} />
                </Button>
              </div>
              <div className="mt-1 flex justify-between text-[0.625rem] text-slate-500">
                <span>-10%</span>
                <span>0%</span>
                <span>+20%</span>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/50 p-3">
          <div className="flex items-center justify-between">
            <span className="label">{t('session.resistanceLevel')}</span>
            <span className="numeric text-lg font-semibold text-slate-100">{resistance}%</span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button
              size="icon"
              variant="secondary"
              className="min-h-[48px] min-w-[48px]"
              onClick={() => setResistance(resistance - 5)}
              aria-label={`${t('session.resistanceLevel')} -5%`}
            >
              <Minus size={18} />
            </Button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={resistance}
              onChange={e => setResistance(Number(e.target.value))}
              className="flex-1"
              aria-label={t('session.resistance')}
            />
            <Button
              size="icon"
              variant="secondary"
              className="min-h-[48px] min-w-[48px]"
              onClick={() => setResistance(resistance + 5)}
              aria-label={`${t('session.resistanceLevel')} +5%`}
            >
              <Plus size={18} />
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Button variant={paused ? 'success' : 'secondary'} className="flex-1" onClick={togglePause}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
          {paused ? t('session.resume') : t('session.pauseShort')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => applyButtonAction('lap')}
          title={t('session.lap')}
          aria-label={`${t('session.lap')} (${lap})`}
        >
          <Flag size={15} /> {lap}
        </Button>
        <Button
          variant="secondary"
          onClick={() => applyButtonAction('zoom_map')}
          title={t('session.zoomMap')}
          aria-label={t('session.zoomMap')}
        >
          <ZoomIn size={15} />
        </Button>
      </div>

      <div className="flex items-center justify-between border-t border-cockpit-700/50 pt-2 text-[0.625rem] text-slate-500">
        <span className="flex items-center gap-1">
          <Wind size={11} className={fanOn ? 'text-accent' : ''} /> {t('session.fan')}{' '}
          {fanEnabled ? (fanOn ? t('session.on') : t('session.standby')) : t('session.off')}
          <span className="text-slate-700">·</span>
          <Monitor size={11} className={wakeLockActive ? 'text-emerald-400' : 'text-slate-600'} />
          {wakeLockActive ? t('session.screenOn') : t('session.screenNormal')}
        </span>
        <Badge tone={powermatch ? 'success' : 'neutral'}>{powermatch ? 'PowerMatch' : t('session.noPowerMatch')}</Badge>
      </div>
    </div>
  );
}
