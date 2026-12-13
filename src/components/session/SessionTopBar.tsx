import { useState } from 'react';
import {
  Clapperboard,
  Flag,
  Layers,
  LayoutDashboard,
  Map as MapIcon,
  Mountain,
  Pause,
  Play,
  Radio,
  Square,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui';
import { SensorStatusPills } from '@/components/sensors/SensorStatusPills';
import { useSessionStore, type SessionView as SessionViewMode } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useAppStore } from '@/store/useAppStore';
import { finalizeSession } from '@/hooks/useSessionEngine';
import { clearActiveSession } from '@/services/session/recovery';
import { bleManager } from '@/services/ble/manager';
import { sendFanState } from '@/services/ble/fan';
import { formatDistance, formatDuration } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { useI18n, type MessageKey } from '@/i18n';

const VIEW_TABS: Array<{ id: SessionViewMode; labelKey: MessageKey; icon: typeof MapIcon }> = [
  { id: 'all', labelKey: 'session.tabAll', icon: Layers },
  { id: 'hud', labelKey: 'session.tabHud', icon: LayoutDashboard },
  { id: 'map', labelKey: 'session.tabMap', icon: MapIcon },
  { id: 'profile', labelKey: 'session.tabProfile', icon: Mountain },
  { id: 'video', labelKey: 'session.tabVideo', icon: Clapperboard },
];

/** Barra superior de la sesión: título, tiempo, pausa, vistas y finalizar. */
export function SessionTopBar() {
  const { t } = useI18n();
  const route = useSessionStore(s => s.route);
  const workout = useSessionStore(s => s.workout);
  const mode = useSessionStore(s => s.mode);
  const elapsed = useSessionStore(s => s.elapsed);
  const distance = useSessionStore(s => s.distance);
  const paused = useSessionStore(s => s.paused);
  const togglePause = useSessionStore(s => s.togglePause);
  const view = useSessionStore(s => s.view);
  const setView = useSessionStore(s => s.setView);
  const resetSession = useSessionStore(s => s.resetSession);
  const setAppView = useAppStore(s => s.setView);
  const units = useSettingsStore(s => s.settings.units);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false);

  const title = route?.name ?? workout?.name ?? t('preview.freeSession');
  const modeLabel =
    mode === 'route' ? t('session.modeRoute') : mode === 'workout' ? t('session.modeWorkout') : t('session.modeFree');

  const confirmDiscard = () => {
    setDiscardConfirm(false);
    setFinishOpen(false);
    if (bleManager.isConnected('trainer')) void bleManager.sendTrainer({ mode: 'stop' });
    const state = useSessionStore.getState();
    const fan = useSettingsStore.getState().settings.fan;
    if (state.fanOn) void sendFanState(false, fan, { hr: state.heartRate, power: state.power });
    // Se descarta de verdad: no debe reaparecer el aviso de reanudar.
    void clearActiveSession().catch(() => undefined);
    resetSession();
    setAppView('dashboard');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-cockpit-700/60 bg-cockpit-950/90 backdrop-blur">
      <div className="flex flex-wrap items-center gap-3 px-3 py-2.5 md:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Badge tone={mode === 'route' ? 'accent' : mode === 'workout' ? 'warning' : 'neutral'}>{modeLabel}</Badge>
            <span className="truncate text-sm font-semibold text-slate-100">{title}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-slate-500">
            <span className="numeric text-xl font-bold leading-none text-slate-100">{formatDuration(elapsed)}</span>
            <span className="font-mono">{formatDistance(distance, units)}</span>
            <span className={cn('flex items-center gap-1', paused ? 'text-amber-300' : 'text-emerald-400')}>
              <span
                className={cn('h-1.5 w-1.5 rounded-full', paused ? 'bg-amber-400' : 'animate-pulse bg-emerald-400')}
              />
              {paused ? t('session.paused') : t('session.running')}
            </span>
            <button
              onClick={togglePause}
              className="touch-target flex items-center gap-1 rounded-md border border-cockpit-600 bg-cockpit-800 px-1.5 py-0.5 text-[0.625rem] text-slate-300 hover:border-accent/50 hover:text-white"
              aria-label={paused ? t('session.resume') : t('session.pause')}
            >
              {paused ? <Play size={10} /> : <Pause size={10} />}
              {paused ? t('session.resume') : t('session.pause')}
            </button>
          </div>
        </div>

        <div className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:ml-auto md:w-auto">
          {VIEW_TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setView(tab.id)}
                aria-pressed={view === tab.id}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors',
                  view === tab.id
                    ? 'bg-accent/15 text-accent-soft'
                    : 'text-slate-500 hover:bg-cockpit-800 hover:text-slate-300',
                )}
              >
                <Icon size={13} /> {t(tab.labelKey)}
              </button>
            );
          })}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <SensorStatusPills compact />
          <button
            onClick={() => useAppStore.getState().openModal('sensors')}
            className="touch-target flex h-7 w-7 items-center justify-center rounded-full border border-cockpit-700 bg-cockpit-850 text-slate-500 hover:text-accent"
            title={t('session.sensors')}
            aria-label={t('sensor.manage')}
          >
            <Radio size={12} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button variant="danger" size="sm" onClick={() => setFinishOpen(true)} aria-label={t('session.finishAria')}>
            <Square size={13} /> <span className="hidden sm:inline">{t('session.finish')}</span>
          </Button>
        </div>
      </div>

      <Modal
        open={finishOpen}
        onClose={() => {
          setFinishOpen(false);
          setDiscardConfirm(false);
        }}
        title={discardConfirm ? t('session.discardTitle') : t('session.finishTitle')}
        subtitle={discardConfirm ? t('session.discardSubtitle') : t('session.finishQuestion')}
        size="sm"
      >
        {discardConfirm ? (
          <div className="space-y-2">
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs leading-relaxed text-red-200">
              {t('session.discardWarning', {
                time: formatDuration(elapsed),
                distance: formatDistance(distance, units),
              })}
            </div>
            <Button variant="danger" className="w-full justify-start" onClick={confirmDiscard}>
              <Square size={15} /> {t('session.discardYes')}
            </Button>
            <div className="flex gap-2">
              <Button
                variant="primary"
                className="flex-1 justify-center"
                onClick={() => {
                  setFinishOpen(false);
                  setDiscardConfirm(false);
                  finalizeSession(false);
                }}
              >
                <Flag size={14} /> {t('session.saveExit')}
              </Button>
              <Button variant="ghost" className="flex-1 justify-center" onClick={() => setDiscardConfirm(false)}>
                {t('common.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Button
              variant="primary"
              className="w-full justify-start"
              onClick={() => {
                setFinishOpen(false);
                finalizeSession(false);
              }}
            >
              <Flag size={15} /> {t('session.saveSummary')}
            </Button>
            <Button variant="secondary" className="w-full justify-start" onClick={() => setFinishOpen(false)}>
              <Play size={15} /> {t('session.keepGoing')}
            </Button>
            <Button variant="danger" className="w-full justify-start" onClick={() => setDiscardConfirm(true)}>
              <Square size={15} /> {t('session.discard')}
            </Button>
          </div>
        )}
      </Modal>
    </header>
  );
}
