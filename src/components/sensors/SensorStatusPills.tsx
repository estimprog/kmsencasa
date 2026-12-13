import { Bike, Gamepad2, HeartPulse, Loader2, Radio, RefreshCw, Zap } from 'lucide-react';
import { useSensorStore } from '@/store/useSensorStore';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';
import { useI18n, type MessageKey } from '@/i18n';
import type { SensorKind } from '@/types';

const ICONS: Record<SensorKind, typeof Bike> = {
  trainer: Bike,
  hr: HeartPulse,
  power: Zap,
  cadence: RefreshCw,
  controller: Gamepad2,
};

const LABEL_KEYS: Record<SensorKind, MessageKey> = {
  trainer: 'sensor.trainer',
  hr: 'sensor.hr',
  power: 'sensor.power',
  cadence: 'sensor.cadence',
  controller: 'sensor.controller',
};

/**
 * Cápsulas de estado de sensores.
 * Si se pasa `onSelect`, cada cápsula lanza el emparejamiento de ese sensor
 * (y muestra "Buscando…" mientras `busyKind` coincide). Sin `onSelect` abren
 * el gestor de sensores.
 */
export function SensorStatusPills({
  compact = false,
  onSelect,
  busyKind = null,
  showManager = true,
}: {
  compact?: boolean;
  onSelect?: (kind: SensorKind) => void;
  busyKind?: SensorKind | null;
  showManager?: boolean;
}) {
  const { t } = useI18n();
  const statuses = useSensorStore(s => s.statuses);
  const openModal = useAppStore(s => s.openModal);
  const kinds: SensorKind[] = ['trainer', 'hr', 'power', 'cadence', 'controller'];
  const interactive = !!onSelect;

  const handle = (kind: SensorKind) => {
    if (onSelect) onSelect(kind);
    else openModal('sensors');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {kinds.map(kind => {
        const status = statuses[kind];
        const Icon = ICONS[kind];
        const busy = busyKind === kind;
        const disabled = interactive && (status.connected || (busyKind !== null && !busy));
        return (
          <button
            key={kind}
            onClick={() => handle(kind)}
            disabled={disabled}
            title={`${t(LABEL_KEYS[kind])}: ${
              status.connected ? (status.name ?? t('sensor.connected')) : t('sensor.disconnected')
            }${status.battery !== undefined ? ` · ${status.battery}%` : ''}`}
            aria-label={`${t(LABEL_KEYS[kind])}: ${
              status.connected
                ? `${t('sensor.connected')}${status.name ? ` (${status.name})` : ''}`
                : t('sensor.disconnected')
            }`}
            className={cn(
              'focus-ring touch-target relative flex items-center gap-1.5 rounded-full border px-2 py-1 text-[0.625rem] font-medium transition-colors',
              status.connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-slate-200',
              busy && 'border-accent/50 bg-accent/10 text-accent-soft',
              disabled && !busy && 'cursor-default opacity-70',
            )}
          >
            {busy ? (
              <>
                <Loader2 size={12} className="animate-spin" />
                <span>Buscando…</span>
              </>
            ) : (
              <>
                <Icon size={12} />
                {!compact ? <span className="hidden sm:inline">{t(LABEL_KEYS[kind])}</span> : null}
                <span
                  className={cn('h-1.5 w-1.5 rounded-full', status.connected ? 'bg-emerald-400' : 'bg-slate-600')}
                />
              </>
            )}
          </button>
        );
      })}
      {showManager ? (
        <button
          onClick={() => openModal('sensors')}
          className="focus-ring touch-target flex h-7 w-7 items-center justify-center rounded-full border border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-accent"
          title={t('sensor.manage')}
          aria-label={t('sensor.manage')}
        >
          <Radio size={12} />
        </button>
      ) : null}
    </div>
  );
}
