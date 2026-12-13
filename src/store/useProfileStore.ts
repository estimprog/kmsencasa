import { create } from 'zustand';
import type { LocalProfile, RiderProfile } from '@/types';
import { deleteProfileData, getAllProfiles, putProfileRecord } from '@/services/storage/db';
import { ACTIVE_PROFILE_KEY, DEFAULT_PROFILE, PROFILE_COLORS, safeProfileColor } from '@/data/defaultProfile';
import { hashPin, verifyPin } from '@/services/profiles/pin';
import { notifyDataChanged } from '@/services/storage/sync';
import { uuid } from '@/lib/utils';

export interface NewProfileInput {
  name: string;
  weightKg: number;
  ftp: number;
  maxHr?: number;
  restHr?: number;
  color?: string;
}

interface ProfileState {
  profiles: LocalProfile[];
  activeProfileId: string;
  /** Perfil activo (compatibilidad con el resto de la app). */
  profile: RiderProfile;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reloadFromDb: () => Promise<void>;
  update: (patch: Partial<RiderProfile>) => void;
  updateBike: (patch: Partial<RiderProfile['bike']>) => void;
  addProfile: (input: NewProfileInput) => Promise<LocalProfile>;
  switchProfile: (id: string) => boolean;
  deleteProfile: (id: string) => Promise<boolean>;
  setPin: (id: string, pin: string | null) => Promise<void>;
  verifyPinFor: (id: string, pin: string) => Promise<boolean>;
  reset: () => void;
}

function pickActive(profiles: LocalProfile[], preferredId: string | null): LocalProfile | undefined {
  return profiles.find(p => p.id === preferredId) ?? profiles[0];
}

export const useProfileStore = create<ProfileState>()((set, get) => ({
  profiles: [],
  activeProfileId: '',
  profile: DEFAULT_PROFILE,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const profiles = (await getAllProfiles()).sort((a, b) => a.createdAt - b.createdAt);
    const preferred = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_PROFILE_KEY) : null;
    const active = pickActive(profiles, preferred);
    if (active) localStorage.setItem(ACTIVE_PROFILE_KEY, active.id);
    set({
      profiles,
      activeProfileId: active?.id ?? '',
      profile: active ?? DEFAULT_PROFILE,
      hydrated: true,
    });
  },

  reloadFromDb: async () => {
    const profiles = (await getAllProfiles()).sort((a, b) => a.createdAt - b.createdAt);
    const preferred = typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_PROFILE_KEY) : null;
    const active = pickActive(profiles, preferred);
    if (active) localStorage.setItem(ACTIVE_PROFILE_KEY, active.id);
    set({
      profiles,
      activeProfileId: active?.id ?? '',
      profile: active ?? DEFAULT_PROFILE,
    });
  },

  update: patch => {
    const state = get();
    const active = state.profiles.find(p => p.id === state.activeProfileId);
    if (!active) return;
    const updated: LocalProfile = { ...active, ...patch, updatedAt: Date.now() };
    void putProfileRecord(updated).then(() => notifyDataChanged('profiles'));
    set({
      profiles: state.profiles.map(p => (p.id === updated.id ? updated : p)),
      profile: updated,
    });
  },

  updateBike: patch => {
    const state = get();
    const active = state.profiles.find(p => p.id === state.activeProfileId);
    if (!active) return;
    const updated: LocalProfile = { ...active, bike: { ...active.bike, ...patch }, updatedAt: Date.now() };
    void putProfileRecord(updated).then(() => notifyDataChanged('profiles'));
    set({
      profiles: state.profiles.map(p => (p.id === updated.id ? updated : p)),
      profile: updated,
    });
  },

  addProfile: async input => {
    const state = get();
    const base = state.profiles.find(p => p.id === state.activeProfileId);
    const used = new Set(state.profiles.map(p => p.color));
    const color = safeProfileColor(
      input.color ??
        PROFILE_COLORS.find(c => !used.has(c)) ??
        PROFILE_COLORS[state.profiles.length % PROFILE_COLORS.length],
    );
    const created: LocalProfile = {
      ...DEFAULT_PROFILE,
      bike: { ...(base?.bike ?? DEFAULT_PROFILE.bike) },
      heightCm: base?.heightCm,
      bikeWeightKg: base?.bikeWeightKg ?? DEFAULT_PROFILE.bikeWeightKg,
      maxHr: input.maxHr ?? base?.maxHr ?? DEFAULT_PROFILE.maxHr,
      restHr: input.restHr ?? base?.restHr ?? DEFAULT_PROFILE.restHr,
      name: input.name.trim() || `Ciclista ${state.profiles.length + 1}`,
      weightKg: input.weightKg,
      ftp: input.ftp,
      id: uuid(),
      color,
      createdAt: Date.now(),
      configuredAt: Date.now(),
    };
    await putProfileRecord(created);
    notifyDataChanged('profiles');
    localStorage.setItem(ACTIVE_PROFILE_KEY, created.id);
    set({
      profiles: [...state.profiles, created],
      activeProfileId: created.id,
      profile: created,
    });
    return created;
  },

  switchProfile: id => {
    const target = get().profiles.find(p => p.id === id);
    if (!target) return false;
    localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    set({ activeProfileId: id, profile: target });
    return true;
  },

  deleteProfile: async id => {
    const state = get();
    if (state.profiles.length <= 1) return false;
    if (!state.profiles.some(p => p.id === id)) return false;
    await deleteProfileData(id);
    notifyDataChanged('profiles');
    notifyDataChanged('library');
    const profiles = state.profiles.filter(p => p.id !== id);
    let active = profiles.find(p => p.id === state.activeProfileId);
    if (!active) {
      active = profiles[0];
      localStorage.setItem(ACTIVE_PROFILE_KEY, active.id);
    }
    set({ profiles, activeProfileId: active.id, profile: active });
    return true;
  },

  setPin: async (id, pin) => {
    const state = get();
    const target = state.profiles.find(p => p.id === id);
    if (!target) return;
    let updated: LocalProfile;
    if (pin === null) {
      const { pinHash: _removed, ...rest } = target;
      updated = { ...rest, updatedAt: Date.now() };
    } else {
      updated = { ...target, pinHash: await hashPin(id, pin), updatedAt: Date.now() };
    }
    await putProfileRecord(updated);
    notifyDataChanged('profiles');
    set({
      profiles: state.profiles.map(p => (p.id === updated.id ? updated : p)),
      ...(state.activeProfileId === updated.id ? { profile: updated } : {}),
    });
  },

  verifyPinFor: async (id, pin) => {
    const target = get().profiles.find(p => p.id === id);
    if (!target?.pinHash) return true;
    return verifyPin(id, pin, target.pinHash);
  },

  reset: () => {
    const state = get();
    const active = state.profiles.find(p => p.id === state.activeProfileId);
    if (!active) return;
    const resetProfile: LocalProfile = {
      ...DEFAULT_PROFILE,
      id: active.id,
      color: active.color,
      createdAt: active.createdAt,
      updatedAt: Date.now(),
    };
    void putProfileRecord(resetProfile);
    set({
      profiles: state.profiles.map(p => (p.id === resetProfile.id ? resetProfile : p)),
      profile: resetProfile,
    });
  },
}));
