import { useEffect } from 'react';
import { bleManager } from '@/services/ble/manager';
import { matchButtonMapping } from '@/services/ble/zwift';
import { useSensorStore } from '@/store/useSensorStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';

/**
 * Puente entre el gestor BLE y los stores de React.
 * Se monta una sola vez en <App />.
 */
export function useBleEvents(): void {
  useEffect(() => {
    bleManager.setEvents({
      onTrainerMetrics: metrics => useSensorStore.getState().setTrainerMetrics(metrics),
      onHeartRate: bpm => useSensorStore.getState().setHeartRate(bpm),
      onPower: (power, cadence) => useSensorStore.getState().setExternalPower(power, cadence),
      onCadence: rpm => useSensorStore.getState().setExternalCadence(rpm),
      onControllerButton: (code, deviceId, deviceName) => {
        useSensorStore.getState().setLastButton({ code, deviceId, deviceName, at: Date.now() });
        const mappings = useSettingsStore.getState().settings.buttonMappings;
        const mapping = matchButtonMapping(mappings, deviceId, code);
        if (mapping) {
          useSessionStore.getState().applyButtonAction(mapping.action);
        } else {
          useAppStore.getState().toast(`Botón «${code}» sin asignar en ${deviceName}`, 'info');
        }
      },
      onSensorStatus: status => {
        const sensors = useSensorStore.getState();
        sensors.setStatus(status);
        if (!status.connected) {
          if (status.kind === 'trainer') sensors.setTrainerMetrics({ power: 0, cadence: 0, speedKmh: 0 });
          if (status.kind === 'power') sensors.setExternalPower(null);
          if (status.kind === 'cadence') sensors.setExternalCadence(0);
          if (status.kind === 'hr') sensors.setHeartRate(0);
        } else {
          // El logro «Conectado» depende de que haya un sensor emparejado.
          void useLibraryStore
            .getState()
            .refreshAchievements()
            .catch(() => undefined);
        }
      },
      onLog: entry => {
        useSensorStore.getState().addLog(entry);
        if (entry.level === 'error') useAppStore.getState().toast(entry.message, 'error');
      },
      onControlResponse: (opcode, resultCode, success) => {
        if (!success) {
          useAppStore
            .getState()
            .toast(`El rodillo rechazó el comando (0x${opcode.toString(16)}, código ${resultCode})`, 'warning');
        }
      },
    });
  }, []);
}
