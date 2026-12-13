import { create } from 'zustand';
import type { AppSettings, ButtonMapping } from '@/types';
import { DEFAULT_GEAR_CONFIG } from '@/config/app';
import { kvGet, kvSet } from '@/services/storage/db';
import { notifyDataChanged } from '@/services/storage/sync';

export const DEFAULT_SETTINGS: AppSettings = {
  units: 'metric',
  language: 'es',
  soundEnabled: true,
  voiceEnabled: true,
  voiceLanguage: 'es',
  keepScreenOn: true,
  gears: { ...DEFAULT_GEAR_CONFIG },
  fan: {
    enabled: false,
    webhookUrl: '',
    webhookToken: '',
    hrThreshold: 145,
    powerThreshold: 220,
    offDelaySec: 30,
    bleServiceUuid: '',
    bleCharacteristicUuid: '',
    bleOnValue: '01',
    bleOffValue: '00',
  },
  buttonMappings: [],
  googleClientId: '',
  adsenseClientId: '',
  adsenseSlotId: '',
  powerMatchEnabled: false,
  autoLapEverySec: 0,
  theme: 'dark',
  powerSmoothingSec: 3,
  uiScale: 1,
};

interface SettingsState {
  settings: AppSettings;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /** Relee los ajustes de IndexedDB (otra pestaña los cambió). */
  reloadFromDb: () => Promise<void>;
  update: (patch: Partial<AppSettings>) => void;
  updateGears: (patch: Partial<AppSettings['gears']>) => void;
  updateFan: (patch: Partial<AppSettings['fan']>) => void;
  setButtonMappings: (mappings: ButtonMapping[]) => void;
  upsertButtonMapping: (mapping: ButtonMapping) => void;
  removeButtonMapping: (deviceId: string, code: string) => void;
  reset: () => void;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    const stored = await kvGet<AppSettings>('settings');
    set({
      settings: stored
        ? {
            ...DEFAULT_SETTINGS,
            ...stored,
            gears: { ...DEFAULT_SETTINGS.gears, ...stored.gears },
            fan: { ...DEFAULT_SETTINGS.fan, ...stored.fan },
          }
        : DEFAULT_SETTINGS,
      hydrated: true,
    });
  },
  reloadFromDb: async () => {
    const stored = await kvGet<AppSettings>('settings');
    if (!stored) return;
    set({
      settings: {
        ...DEFAULT_SETTINGS,
        ...stored,
        gears: { ...DEFAULT_SETTINGS.gears, ...stored.gears },
        fan: { ...DEFAULT_SETTINGS.fan, ...stored.fan },
      },
    });
  },
  update: patch => {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    // Avisa al resto de pestañas cuando la escritura ya está en IndexedDB.
    void kvSet('settings', settings).then(() => notifyDataChanged('settings'));
  },
  updateGears: patch => {
    const settings = { ...get().settings, gears: { ...get().settings.gears, ...patch } };
    set({ settings });
    void kvSet('settings', settings).then(() => notifyDataChanged('settings'));
  },
  updateFan: patch => {
    const settings = { ...get().settings, fan: { ...get().settings.fan, ...patch } };
    set({ settings });
    void kvSet('settings', settings).then(() => notifyDataChanged('settings'));
  },
  setButtonMappings: mappings => {
    const settings = { ...get().settings, buttonMappings: mappings };
    set({ settings });
    void kvSet('settings', settings);
  },
  upsertButtonMapping: mapping => {
    const rest = get().settings.buttonMappings.filter(
      m => !(m.deviceId === mapping.deviceId && m.code === mapping.code),
    );
    const mappings = [...rest, mapping];
    get().setButtonMappings(mappings);
  },
  removeButtonMapping: (deviceId, code) => {
    get().setButtonMappings(get().settings.buttonMappings.filter(m => !(m.deviceId === deviceId && m.code === code)));
  },
  reset: () => {
    set({ settings: DEFAULT_SETTINGS });
    void kvSet('settings', DEFAULT_SETTINGS).then(() => notifyDataChanged('settings'));
  },
}));
