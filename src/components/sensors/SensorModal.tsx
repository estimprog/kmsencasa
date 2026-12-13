import { useState } from 'react';
import {
  BatteryMedium,
  Bike,
  Bluetooth,
  Gamepad2,
  HeartPulse,
  PlugZap,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { Badge, Button, Modal, Toggle } from '@/components/ui';
import { Spinner } from '@/components/ui/Spinner';
import { HelpTip } from '@/components/ui/HelpTip';
import { SensorStatusPills } from './SensorStatusPills';
import { bleManager } from '@/services/ble/manager';
import { useI18n } from '@/i18n';
import { useSensorStore } from '@/store/useSensorStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useAppStore } from '@/store/useAppStore';
import { powerMatch } from '@/services/ble/powermatch';
import type { SensorKind } from '@/types';
import { cn } from '@/lib/utils';

function SensorRow({
  kind,
  title,
  description,
  icon: Icon,
  connectLabel,
  onConnect,
  onDisconnect,
}: {
  kind: SensorKind;
  title: string;
  description: string;
  icon: typeof Bike;
  connectLabel: string;
  onConnect: () => Promise<unknown>;
  onDisconnect: () => void;
}) {
  const status = useSensorStore(s => s.statuses[kind]);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 p-3 sm:flex-row sm:items-center">
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
          status.connected ? 'bg-emerald-500/10 text-emerald-300' : 'bg-cockpit-800 text-slate-500',
        )}
      >
        <Icon size={17} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-200">{title}</span>
          {status.connected ? <Badge tone="success">Conectado</Badge> : <Badge>Desconectado</Badge>}
          {status.battery !== undefined ? (
            <span className="flex items-center gap-1 text-[0.625rem] text-slate-500">
              <BatteryMedium size={11} /> {status.battery}%
            </span>
          ) : null}
        </div>
        <p className="truncate text-[0.6875rem] text-slate-500">
          {status.connected ? (status.name ?? description) : description}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        {status.connected ? (
          <Button size="sm" variant="danger" onClick={onDisconnect}>
            Desconectar
          </Button>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConnect();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <Spinner size={13} /> : <Bluetooth size={13} />} {busy ? 'Buscando…' : connectLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Modal de conexión de sensores. Nunca contiene anuncios. */
export function SensorModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const settings = useSettingsStore(s => s.settings);
  const update = useSettingsStore(s => s.update);
  const logs = useSensorStore(s => s.logs);
  const clearLogs = useSensorStore(s => s.clearLogs);
  const statuses = useSensorStore(s => s.statuses);
  const openModal = useAppStore(s => s.openModal);
  const supported = bleManager.isSupported();
  const [pairing, setPairing] = useState<SensorKind | null>(null);

  const trainerConnected = statuses.trainer.connected;
  const powerConnected = statuses.power.connected;
  const anyConnected = Object.values(statuses).some(s => s.connected);
  const samePowerDevice =
    trainerConnected &&
    powerConnected &&
    !!statuses.trainer.name &&
    !!statuses.power.name &&
    statuses.trainer.name.toLowerCase() === statuses.power.name.toLowerCase();
  const powerMatchReady = trainerConnected && powerConnected && !samePowerDevice;

  const pair = async (kind: SensorKind) => {
    if (pairing || statuses[kind].connected) return;
    if (!supported) {
      useAppStore.getState().toast('Web Bluetooth no está disponible en este navegador.', 'warning');
      return;
    }
    setPairing(kind);
    try {
      switch (kind) {
        case 'trainer':
          await bleManager.connectTrainer();
          break;
        case 'hr':
          await bleManager.connectHeartRate();
          break;
        case 'power':
          await bleManager.connectPower();
          break;
        case 'cadence':
          await bleManager.connectCadence();
          break;
        case 'controller':
          await bleManager.connectController(false);
          break;
      }
    } catch (err) {
      useAppStore.getState().toast(t('sensors.connectFailed', { message: (err as Error).message }), 'error');
    } finally {
      setPairing(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('sensors.title')}
      subtitle={t('sensors.subtitle')}
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-[0.6875rem] text-slate-500">{t('sensors.pairingRequires')}</div>
          <Button size="sm" variant="ghost" disabled={!anyConnected} onClick={() => void bleManager.disconnectAll()}>
            {t('sensors.disconnectAll')}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!supported ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            {t('sensors.unsupported')}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-slate-400">{t('sensors.quickStatus')}</span>
          <SensorStatusPills onSelect={kind => void pair(kind)} busyKind={pairing} showManager={false} />
        </div>

        <div className="space-y-2">
          <h3 className="label flex items-center gap-1">
            {t('sensors.trainerSection')}
            <HelpTip align="left" text={t('sensors.trainerTip')} />
          </h3>
          <SensorRow
            kind="trainer"
            title={t('sensors.trainerTitle')}
            description={t('sensors.trainerDesc')}
            icon={Bike}
            connectLabel={t('sensors.connectTrainer')}
            onConnect={() => bleManager.connectTrainer()}
            onDisconnect={() => bleManager.disconnect('trainer')}
          />
          {trainerConnected ? (
            <div className="flex flex-wrap gap-2 pl-1">
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'calibrate' })}>
                <Wrench size={13} /> {t('sensors.calibration')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'start' })}>
                <PlugZap size={13} /> {t('sensors.resumeControl')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'stop' })}>
                <RotateCcw size={13} /> {t('sensors.stopTrainer')}
              </Button>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="label">{t('sensors.hrSection')}</h3>
            <SensorRow
              kind="hr"
              title={t('sensors.hrTitle')}
              description={t('sensors.hrDesc')}
              icon={HeartPulse}
              connectLabel={t('sensors.connectHr')}
              onConnect={() => bleManager.connectHeartRate()}
              onDisconnect={() => bleManager.disconnect('hr')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label flex items-center gap-1">
              {t('sensors.powerSection')}
              <HelpTip align="left" text={t('sensors.powerTip')} />
            </h3>
            <SensorRow
              kind="power"
              title={t('sensors.powerTitle')}
              description={t('sensors.powerDesc')}
              icon={Zap}
              connectLabel={t('sensors.connectPower')}
              onConnect={() => bleManager.connectPower()}
              onDisconnect={() => bleManager.disconnect('power')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label">{t('sensors.cadenceSection')}</h3>
            <SensorRow
              kind="cadence"
              title={t('sensors.cadenceTitle')}
              description={t('sensors.cadenceDesc')}
              icon={RefreshCw}
              connectLabel={t('sensors.connectCadence')}
              onConnect={() => bleManager.connectCadence()}
              onDisconnect={() => bleManager.disconnect('cadence')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label flex items-center gap-1">
              {t('sensors.controllerSection')}
              <HelpTip align="left" text={t('sensors.controllerTip')} />
            </h3>
            <SensorRow
              kind="controller"
              title={t('sensors.controllerTitle')}
              description={t('sensors.controllerDesc')}
              icon={Gamepad2}
              connectLabel={t('sensors.connectZwift')}
              onConnect={() => bleManager.connectController(false)}
              onDisconnect={() => bleManager.disconnect('controller')}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => void bleManager.connectController(true)}>
                <Bluetooth size={13} /> {t('sensors.searchAny')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => openModal('button-mapper')}>
                <Gamepad2 size={13} /> {t('sensors.mapper')}
              </Button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 p-3">
          <Toggle
            checked={settings.powerMatchEnabled}
            disabled={!powerMatchReady}
            onChange={checked => {
              update({ powerMatchEnabled: checked });
              powerMatch.setEnabled(checked);
            }}
            label="PowerMatch"
            description={
              powerMatchReady
                ? t('sensors.powerMatchReady')
                : samePowerDevice
                  ? t('sensors.powerMatchSame')
                  : t('sensors.powerMatchConnect')
            }
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="label">{t('sensors.log')}</h3>
            <Button size="sm" variant="ghost" onClick={clearLogs}>
              <Trash2 size={12} /> {t('sensors.clear')}
            </Button>
          </div>
          <div className="max-h-40 overflow-y-auto rounded-xl border border-cockpit-700/60 bg-cockpit-950/60 p-2 font-mono text-[0.625rem] leading-relaxed">
            {logs.length === 0 ? (
              <p className="p-2 text-slate-500">{t('sensors.noLogs')}</p>
            ) : (
              logs
                .slice()
                .reverse()
                .map((log, i) => (
                  <div key={`${log.at}-${i}`} className="flex gap-2 px-1 py-0.5">
                    <span className="shrink-0 text-slate-500">{new Date(log.at).toLocaleTimeString()}</span>
                    <span
                      className={cn(
                        log.level === 'error'
                          ? 'text-red-300'
                          : log.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-slate-300',
                      )}
                    >
                      {log.message}
                    </span>
                  </div>
                ))
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
