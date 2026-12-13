import { create } from 'zustand';
import type { BleLogEntry } from '@/services/ble/types';
import type { SensorKind, SensorStatus, TrainerMetrics } from '@/types';

interface SensorState {
  statuses: Record<SensorKind, SensorStatus>;
  logs: BleLogEntry[];
  trainerMetrics: TrainerMetrics;
  heartRate: number;
  externalPower: number | null;
  externalCadence: number | null;
  powerMatch: { erg: number; sim: number };
  lastButton: { code: string; deviceId: string; deviceName: string; at: number } | null;
  setStatus: (status: SensorStatus) => void;
  addLog: (entry: BleLogEntry) => void;
  clearLogs: () => void;
  setTrainerMetrics: (metrics: TrainerMetrics) => void;
  setHeartRate: (bpm: number) => void;
  setExternalPower: (watts: number | null, cadence?: number) => void;
  setExternalCadence: (rpm: number) => void;
  setPowerMatch: (adjustments: { erg: number; sim: number }) => void;
  setLastButton: (button: { code: string; deviceId: string; deviceName: string; at: number }) => void;
  connectedKinds: () => SensorKind[];
}

const emptyStatus = (kind: SensorKind): SensorStatus => ({ kind, connected: false });

export const useSensorStore = create<SensorState>()((set, get) => ({
  statuses: {
    trainer: emptyStatus('trainer'),
    hr: emptyStatus('hr'),
    power: emptyStatus('power'),
    cadence: emptyStatus('cadence'),
    controller: emptyStatus('controller'),
  },
  logs: [],
  trainerMetrics: { power: 0, cadence: 0, speedKmh: 0 },
  heartRate: 0,
  externalPower: null,
  externalCadence: null,
  powerMatch: { erg: 0, sim: 0 },
  lastButton: null,
  setStatus: status => set({ statuses: { ...get().statuses, [status.kind]: status } }),
  addLog: entry => set({ logs: [...get().logs.slice(-199), entry] }),
  clearLogs: () => set({ logs: [] }),
  setTrainerMetrics: metrics => set({ trainerMetrics: metrics }),
  setHeartRate: bpm => set({ heartRate: bpm }),
  setExternalPower: (watts, cadence) =>
    set({
      externalPower: watts,
      ...(cadence !== undefined ? { externalCadence: cadence } : {}),
    }),
  setExternalCadence: rpm => set({ externalCadence: rpm }),
  setPowerMatch: adjustments => set({ powerMatch: adjustments }),
  setLastButton: button => set({ lastButton: button }),
  connectedKinds: () =>
    Object.values(get().statuses)
      .filter(s => s.connected)
      .map(s => s.kind),
}));
