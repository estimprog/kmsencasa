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
      useAppStore.getState().toast(`No se pudo conectar: ${(err as Error).message}`, 'error');
    } finally {
      setPairing(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sensores y hardware"
      subtitle="Conexiones Bluetooth simultáneas · Web Bluetooth"
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="text-[0.6875rem] text-slate-500">
            El emparejamiento requiere Chrome/Edge (HTTPS o localhost).
          </div>
          <Button size="sm" variant="ghost" disabled={!anyConnected} onClick={() => void bleManager.disconnectAll()}>
            Desconectar todo
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {!supported ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" />
            Este navegador no soporta Web Bluetooth. Puedes usar la app sin sensores (modo demo) o abrirla en
            Chrome/Edge en escritorio o Android.
          </div>
        ) : null}

        <div className="flex flex-col gap-2 rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-slate-400">Estado rápido</span>
          <SensorStatusPills onSelect={kind => void pair(kind)} busyKind={pairing} showManager={false} />
        </div>

        <div className="space-y-2">
          <h3 className="label flex items-center gap-1">
            Rodillo inteligente
            <HelpTip
              align="left"
              text="Se conecta por FTMS. El control point permite ERG, simulación y resistencia; la calibración (spindown) depende del fabricante."
            />
          </h3>
          <SensorRow
            kind="trainer"
            title="Rodillo FTMS"
            description="Fitness Machine Service · control ERG, simulación y resistencia"
            icon={Bike}
            connectLabel="Conectar rodillo"
            onConnect={() => bleManager.connectTrainer()}
            onDisconnect={() => bleManager.disconnect('trainer')}
          />
          {trainerConnected ? (
            <div className="flex flex-wrap gap-2 pl-1">
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'calibrate' })}>
                <Wrench size={13} /> Calibración (spindown)
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'start' })}>
                <PlugZap size={13} /> Reanudar control
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void bleManager.sendTrainer({ mode: 'stop' })}>
                <RotateCcw size={13} /> Detener rodillo
              </Button>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="label">Pulsómetro</h3>
            <SensorRow
              kind="hr"
              title="Pulsómetro BLE"
              description="Heart Rate Service · BPM en tiempo real"
              icon={HeartPulse}
              connectLabel="Conectar pulsómetro"
              onConnect={() => bleManager.connectHeartRate()}
              onDisconnect={() => bleManager.disconnect('hr')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label flex items-center gap-1">
              Potenciómetro
              <HelpTip
                align="left"
                text="El potenciómetro externo se usa para PowerMatch y como fuente de potencia. La cadencia puede venir del rodillo, del potenciómetro o de un sensor CSC."
              />
            </h3>
            <SensorRow
              kind="power"
              title="Potenciómetro externo"
              description="Cycling Power Service · bielas, pedales o medidor de rueda"
              icon={Zap}
              connectLabel="Conectar potenciómetro"
              onConnect={() => bleManager.connectPower()}
              onDisconnect={() => bleManager.disconnect('power')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label">Cadencia</h3>
            <SensorRow
              kind="cadence"
              title="Sensor de cadencia"
              description="Cycling Speed & Cadence · rpm"
              icon={RefreshCw}
              connectLabel="Conectar cadencia"
              onConnect={() => bleManager.connectCadence()}
              onDisconnect={() => bleManager.disconnect('cadence')}
            />
          </div>

          <div className="space-y-2">
            <h3 className="label flex items-center gap-1">
              Mandos y controladores
              <HelpTip
                align="left"
                text="Conecta un Zwift Click/Play o cualquier mando BLE con notificaciones. Luego pulsa cada botón y asígnalo a una acción en el asistente."
              />
            </h3>
            <SensorRow
              kind="controller"
              title="Mando BLE (Zwift Click / Play u otros)"
              description="Captura de botones y mapeo a acciones de la sesión"
              icon={Gamepad2}
              connectLabel="Conectar Zwift"
              onConnect={() => bleManager.connectController(false)}
              onDisconnect={() => bleManager.disconnect('controller')}
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={() => void bleManager.connectController(true)}>
                <Bluetooth size={13} /> Buscar cualquier mando BLE
              </Button>
              <Button size="sm" variant="ghost" onClick={() => openModal('button-mapper')}>
                <Gamepad2 size={13} /> Asistente de mapeo de botones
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
                ? 'Ajusta dinámicamente la resistencia del rodillo para igualar la lectura del potenciómetro externo.'
                : samePowerDevice
                  ? 'El potenciómetro conectado parece ser el mismo rodillo. Conecta un potenciómetro independiente (bielas, pedales…) para usar PowerMatch.'
                  : 'Conecta el rodillo y un potenciómetro externo para activarlo.'
            }
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="label">Registro BLE</h3>
            <Button size="sm" variant="ghost" onClick={clearLogs}>
              <Trash2 size={12} /> Limpiar
            </Button>
          </div>
          <div className="max-h-40 overflow-y-auto rounded-xl border border-cockpit-700/60 bg-cockpit-950/60 p-2 font-mono text-[0.625rem] leading-relaxed">
            {logs.length === 0 ? (
              <p className="p-2 text-slate-500">Sin actividad todavía.</p>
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
