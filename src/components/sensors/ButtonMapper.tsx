import { useEffect, useState } from 'react';
import { Bluetooth, Gamepad2, Keyboard, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, Modal, Select } from '@/components/ui';
import { bleManager } from '@/services/ble/manager';
import { CONTROLLER_ACTIONS, actionLabel } from '@/services/ble/zwift';
import { useSensorStore } from '@/store/useSensorStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useAppStore } from '@/store/useAppStore';
import { useI18n } from '@/i18n';
import type { ButtonAction } from '@/types';

interface Captured {
  code: string;
  deviceId: string;
  deviceName: string;
  at: number;
}

/**
 * Asistente interactivo: pulsa un botón del mando BLE, capturamos su código y
 * lo asignamos a una acción de la sesión.
 */
export function ButtonMapper({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const lastButton = useSensorStore(s => s.lastButton);
  const mappings = useSettingsStore(s => s.settings.buttonMappings);
  const upsert = useSettingsStore(s => s.upsertButtonMapping);
  const remove = useSettingsStore(s => s.removeButtonMapping);
  const controller = useSensorStore(s => s.statuses.controller);
  const toast = useAppStore(s => s.toast);
  const [captured, setCaptured] = useState<Captured[]>([]);
  const [selected, setSelected] = useState<Captured | null>(null);
  const [action, setAction] = useState<ButtonAction>('gear_up');

  useEffect(() => {
    if (!lastButton) return;
    setCaptured(prev => {
      const rest = prev.filter(c => !(c.code === lastButton.code && c.deviceId === lastButton.deviceId));
      return [{ ...lastButton }, ...rest].slice(0, 10);
    });
    setSelected({ ...lastButton });
  }, [lastButton]);

  const save = () => {
    if (!selected) return;
    upsert({
      deviceId: selected.deviceId,
      code: selected.code,
      action,
      label: `${selected.deviceName} · ${selected.code}`,
    });
    toast(t('mapper.assigned', { code: selected.code, label: actionLabel(action) }), 'success');
    setSelected(null);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('mapper.title')}
      subtitle={t('mapper.subtitle')}
      size="lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.6875rem] text-slate-500">
            Los mapeos se guardan localmente y se aplican en la sesión.
          </span>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void bleManager.connectController(false)}>
            <Bluetooth size={13} /> {t('mapper.connectZwift')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void bleManager.connectController(true)}>
            <Gamepad2 size={13} /> {t('mapper.anyController')}
          </Button>
          {controller.connected ? (
            <Badge tone="success">{controller.name ?? t('mapper.controllerConnected')}</Badge>
          ) : (
            <Badge>{t('mapper.noController')}</Badge>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 p-3">
            <h4 className="label mb-2">{t('mapper.captured')}</h4>
            {captured.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">{t('mapper.capturedEmpty')}</p>
            ) : (
              <ul className="space-y-1.5">
                {captured.map(c => (
                  <li key={`${c.deviceId}-${c.code}`}>
                    <button
                      onClick={() => setSelected(c)}
                      className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs ${
                        selected?.code === c.code && selected?.deviceId === c.deviceId
                          ? 'border-accent/50 bg-accent/10 text-accent-soft'
                          : 'border-cockpit-700 bg-cockpit-800/60 text-slate-300 hover:border-cockpit-500'
                      }`}
                    >
                      <span className="font-mono">{c.code}</span>
                      <span className="text-[0.625rem] text-slate-500">{c.deviceName}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/60 p-3">
            <h4 className="label mb-2">{t('mapper.assignAction')}</h4>
            {selected ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-cockpit-700 bg-cockpit-900 px-2.5 py-2 font-mono text-xs text-accent-soft">
                  {selected.code}
                </div>
                <Select
                  value={action}
                  onChange={e => setAction(e.target.value as ButtonAction)}
                  aria-label={t('mapper.action')}
                >
                  {CONTROLLER_ACTIONS.map(a => (
                    <option key={a.action} value={a.action}>
                      {a.label}
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="primary" className="w-full" onClick={save}>
                  <Plus size={13} /> {t('mapper.saveMapping')}
                </Button>
              </div>
            ) : (
              <p className="py-4 text-center text-xs text-slate-500">
                Selecciona un botón capturado para asignarle una acción.
              </p>
            )}
          </div>
        </div>

        <div>
          <h4 className="label mb-2">{t('mapper.saved')}</h4>
          {mappings.length === 0 ? (
            <EmptyState
              icon={<Gamepad2 size={22} />}
              title={t('mapper.noMappings')}
              description={t('mapper.noMappingsHint')}
            />
          ) : (
            <ul className="space-y-1.5">
              {mappings.map(m => (
                <li
                  key={`${m.deviceId}-${m.code}`}
                  className="flex items-center gap-3 rounded-lg border border-cockpit-700/60 bg-cockpit-850/60 px-3 py-2"
                >
                  <span className="font-mono text-xs text-slate-300">{m.code}</span>
                  <span className="flex-1 text-xs text-slate-400">{actionLabel(m.action)}</span>
                  <button
                    className="text-slate-500 hover:text-red-300"
                    onClick={() => remove(m.deviceId, m.code)}
                    aria-label={t('mapper.removeMapping')}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 p-3">
          <h4 className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-300">
            <Keyboard size={14} /> {t('mapper.keyboardEquivalents')}
          </h4>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[0.6875rem] text-slate-500 sm:grid-cols-3">
            {CONTROLLER_ACTIONS.map(a => (
              <div key={a.action} className="flex items-center justify-between gap-2">
                <span className="truncate">{a.label}</span>
                <kbd className="rounded border border-cockpit-600 bg-cockpit-800 px-1.5 py-0.5 font-mono text-[0.625rem] text-slate-300">
                  {a.key}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
