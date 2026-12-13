import { create } from 'zustand';
import type { AchievementState, GhostTrack, RouteData, SessionRecord, Workout } from '@/types';
import { createSampleRoutes } from '@/data/routes';
import { BUILTIN_WORKOUT_VERSION, createBuiltInWorkouts } from '@/data/workouts';
import { evaluateAchievements } from '@/data/achievements';
import { ACTIVE_PROFILE_KEY } from '@/data/defaultProfile';
import { useProfileStore } from './useProfileStore';
import { useSensorStore } from './useSensorStore';
import {
  deleteGhostsForRoute,
  deleteRoute,
  deleteSession,
  deleteWorkout,
  getAllAchievements,
  getAllGhosts,
  getAllRoutes,
  getAllSessions,
  getAllWorkouts,
  kvGet,
  kvSet,
  putAchievements,
  putGhost,
  putRoute,
  putSession,
  putWorkout,
} from '@/services/storage/db';
import { notifyDataChanged } from '@/services/storage/sync';

/** Contexto del ciclista que no se puede deducir del historial de sesiones. */
function achievementContext() {
  const profile = useProfileStore.getState().profile;
  const statuses = useSensorStore.getState().statuses;
  return {
    weightKg: profile.weightKg,
    profileConfigured: !!profile.configuredAt && profile.ftp > 0 && profile.weightKg > 0,
    sensorConnected: Object.values(statuses).some(s => s.connected),
  };
}

function activeProfileId(): string {
  const fromStore = useProfileStore.getState().activeProfileId;
  if (fromStore) return fromStore;
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY) ?? 'default';
  } catch {
    return 'default';
  }
}

function baseAchievementId(achievement: AchievementState): string {
  if (achievement.achievementId) return achievement.achievementId;
  const idx = achievement.id.indexOf(':');
  return idx >= 0 ? achievement.id.slice(idx + 1) : achievement.id;
}

function mapAchievement(achievement: AchievementState): AchievementState {
  return { id: baseAchievementId(achievement), progress: achievement.progress, unlockedAt: achievement.unlockedAt };
}

function storedAchievement(achievement: AchievementState, profileId: string): AchievementState {
  return {
    ...achievement,
    id: `${profileId}:${achievement.id}`,
    achievementId: achievement.id,
    profileId,
  };
}

function realRouteId(ghost: GhostTrack): string {
  if (ghost.realRouteId) return ghost.realRouteId;
  const idx = ghost.routeId.indexOf(':');
  return idx >= 0 ? ghost.routeId.slice(idx + 1) : ghost.routeId;
}

function mapGhost(ghost: GhostTrack): GhostTrack {
  return { ...ghost, routeId: realRouteId(ghost) };
}

function storedGhost(ghost: GhostTrack, profileId: string): GhostTrack {
  return { ...ghost, routeId: `${profileId}:${ghost.routeId}`, realRouteId: ghost.routeId, profileId };
}

function belongsTo(recordProfileId: string | undefined, profileId: string): boolean {
  return (recordProfileId ?? 'default') === profileId;
}

async function loadScopedData(profileId: string) {
  const [workoutsRaw, sessionsRaw, achievementsRaw, ghostsRaw] = await Promise.all([
    getAllWorkouts(),
    getAllSessions(),
    getAllAchievements(),
    getAllGhosts(),
  ]);
  return {
    workouts: workoutsRaw
      .filter(w => w.builtin || belongsTo(w.profileId, profileId))
      .sort((a, b) => Number(!!b.builtin) - Number(!!a.builtin) || a.name.localeCompare(b.name)),
    sessions: sessionsRaw.filter(s => belongsTo(s.profileId, profileId)).sort((a, b) => b.date - a.date),
    achievements: achievementsRaw.filter(a => belongsTo(a.profileId, profileId)).map(mapAchievement),
    ghosts: ghostsRaw.filter(g => belongsTo(g.profileId, profileId)).map(mapGhost),
  };
}

async function persistAchievements(list: AchievementState[], profileId: string): Promise<void> {
  await putAchievements(list.map(a => storedAchievement(a, profileId)));
}

interface LibraryState {
  routes: RouteData[];
  workouts: Workout[];
  sessions: SessionRecord[];
  achievements: AchievementState[];
  ghosts: GhostTrack[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  reloadForActiveProfile: () => Promise<void>;
  addRoute: (route: RouteData) => Promise<void>;
  removeRoute: (id: string) => Promise<void>;
  addWorkout: (workout: Workout) => Promise<void>;
  removeWorkout: (id: string) => Promise<void>;
  addSession: (session: SessionRecord) => Promise<void>;
  removeSession: (id: string) => Promise<void>;
  saveGhost: (ghost: GhostTrack) => Promise<void>;
  ghostForRoute: (routeId: string) => GhostTrack | undefined;
  refreshAchievements: () => Promise<AchievementState[]>;
}

export const useLibraryStore = create<LibraryState>()((set, get) => ({
  routes: [],
  workouts: [],
  sessions: [],
  achievements: [],
  ghosts: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    let routes = await getAllRoutes();
    if (!routes.length) {
      routes = createSampleRoutes();
      await Promise.all(routes.map(r => putRoute(r)));
    }
    const workouts = await getAllWorkouts();
    const builtinVersion = (await kvGet<number>('builtinWorkoutVersion')) ?? 0;
    if (!workouts.some(w => w.builtin) || builtinVersion !== BUILTIN_WORKOUT_VERSION) {
      const builtins = createBuiltInWorkouts();
      await Promise.all(builtins.map(w => putWorkout(w)));
      await kvSet('builtinWorkoutVersion', BUILTIN_WORKOUT_VERSION);
    }
    const profileId = activeProfileId();
    const data = await loadScopedData(profileId);
    const achievements = evaluateAchievements(data.sessions, data.achievements, achievementContext());
    await persistAchievements(achievements, profileId);
    set({
      routes: routes.sort((a, b) => a.name.localeCompare(b.name)),
      ...data,
      achievements,
      hydrated: true,
    });
  },

  reloadForActiveProfile: async () => {
    const profileId = activeProfileId();
    const data = await loadScopedData(profileId);
    const achievements = evaluateAchievements(data.sessions, data.achievements, achievementContext());
    await persistAchievements(achievements, profileId);
    set({ ...data, achievements });
  },

  addRoute: async route => {
    await putRoute(route);
    notifyDataChanged('library');
    set({
      routes: [...get().routes.filter(r => r.id !== route.id), route].sort((a, b) => a.name.localeCompare(b.name)),
    });
  },

  removeRoute: async id => {
    await deleteRoute(id);
    await deleteGhostsForRoute(id);
    notifyDataChanged('library');
    set({
      routes: get().routes.filter(r => r.id !== id),
      ghosts: get().ghosts.filter(g => g.routeId !== id),
    });
  },

  addWorkout: async workout => {
    const profileId = activeProfileId();
    const stored: Workout = workout.builtin ? workout : { ...workout, profileId };
    await putWorkout(stored);
    notifyDataChanged('library');
    set({
      workouts: [...get().workouts.filter(w => w.id !== stored.id), stored].sort(
        (a, b) => Number(!!b.builtin) - Number(!!a.builtin) || a.name.localeCompare(b.name),
      ),
    });
  },

  removeWorkout: async id => {
    await deleteWorkout(id);
    notifyDataChanged('library');
    set({ workouts: get().workouts.filter(w => w.id !== id) });
  },

  addSession: async session => {
    const profileId = activeProfileId();
    await putSession({ ...session, profileId });
    notifyDataChanged('library');
    // En memoria sólo metadatos: la telemetría se relee del store dedicado.
    const { samples: _samples, ghost: _ghost, ...stored }: SessionRecord = { ...session, profileId };
    const sessions = [stored, ...get().sessions].sort((a, b) => b.date - a.date);
    const achievements = evaluateAchievements(sessions, get().achievements, achievementContext());
    await persistAchievements(achievements, profileId);
    set({ sessions, achievements });
  },

  removeSession: async id => {
    await deleteSession(id);
    notifyDataChanged('library');
    set({ sessions: get().sessions.filter(s => s.id !== id) });
  },

  saveGhost: async ghost => {
    const profileId = activeProfileId();
    const stored = storedGhost(ghost, profileId);
    await putGhost(stored);
    notifyDataChanged('library');
    const existing = get().ghosts.find(g => g.routeId === ghost.routeId);
    if (existing && existing.duration <= ghost.duration) return;
    set({ ghosts: [...get().ghosts.filter(g => g.routeId !== ghost.routeId), ghost] });
  },

  ghostForRoute: routeId => get().ghosts.find(g => g.routeId === routeId),

  refreshAchievements: async () => {
    const profileId = activeProfileId();
    const achievements = evaluateAchievements(get().sessions, get().achievements, achievementContext());
    await persistAchievements(achievements, profileId);
    set({ achievements });
    return achievements;
  },
}));
