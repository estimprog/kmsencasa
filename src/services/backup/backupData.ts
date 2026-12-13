import type { AchievementState, BackupPayload, GhostTrack, LocalProfile, SessionRecord, Workout } from '@/types';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import {
  getDb,
  getAllAchievements,
  getAllGhosts,
  getAllProfiles,
  getAllRoutes,
  getAllSessionSamples,
  getAllSessions,
  getAllWorkouts,
} from '@/services/storage/db';
import { packSamples } from '@/services/storage/samples';
import { ACTIVE_PROFILE_KEY, DEFAULT_PROFILE, PROFILE_COLORS } from '@/data/defaultProfile';

export type BackupScope = 'profile' | 'device';

/** Reúne los datos persistidos en el formato de backup cifrado. */
export async function currentBackupPayload(scope: BackupScope = 'device'): Promise<BackupPayload> {
  const profileState = useProfileStore.getState();
  const activeId = profileState.activeProfileId;
  const settings = useSettingsStore.getState().settings;
  const [profiles, routes, workouts, sessions, samplesBySession, achievements, ghosts] = await Promise.all([
    getAllProfiles(),
    getAllRoutes(),
    getAllWorkouts(),
    getAllSessions(),
    getAllSessionSamples(),
    getAllAchievements(),
    getAllGhosts(),
  ]);
  const active = profiles.find(p => p.id === activeId) ?? profiles[0];
  const scopedProfiles = scope === 'device' ? profiles : profiles.filter(p => p.id === activeId);
  return {
    version: 1,
    exportedAt: Date.now(),
    app: 'KmsEnCasa',
    scope,
    profiles: scopedProfiles,
    activeProfileId: activeId,
    profile: active ?? DEFAULT_PROFILE,
    settings,
    routes,
    workouts: scope === 'device' ? workouts : workouts.filter(w => w.builtin || w.profileId === activeId),
    // La telemetría se guarda aparte en IndexedDB pero el formato del backup la
    // mantiene dentro de cada sesión (compatible con backups antiguos).
    sessions: (scope === 'device' ? sessions : sessions.filter(s => s.profileId === activeId)).map(s => ({
      ...s,
      samples: samplesBySession.get(s.id) ?? [],
    })),
    achievements: scope === 'device' ? achievements : achievements.filter(a => a.profileId === activeId),
    ghosts: scope === 'device' ? ghosts : ghosts.filter(g => g.profileId === activeId),
  };
}

function legacyProfile(payload: BackupPayload): LocalProfile {
  const base = payload.profile ?? DEFAULT_PROFILE;
  return {
    ...DEFAULT_PROFILE,
    ...base,
    bike: { ...DEFAULT_PROFILE.bike, ...base.bike },
    id: 'default',
    color: PROFILE_COLORS[0],
    createdAt: Date.now(),
  };
}

function normalizeAchievement(achievement: AchievementState, profileId: string): AchievementState {
  if (achievement.profileId) return achievement;
  const baseId = achievement.achievementId ?? achievement.id;
  return { ...achievement, id: `${profileId}:${baseId}`, achievementId: baseId, profileId };
}

function normalizeGhost(ghost: GhostTrack, profileId: string): GhostTrack {
  if (ghost.profileId) return ghost;
  const real = ghost.realRouteId ?? ghost.routeId;
  return { ...ghost, routeId: `${profileId}:${real}`, realRouteId: real, profileId };
}

function normalizeSession(session: SessionRecord, profileId: string): SessionRecord {
  return session.profileId ? session : { ...session, profileId };
}

function normalizeWorkout(workout: Workout, profileId: string): Workout {
  if (workout.builtin || workout.profileId) return workout;
  return { ...workout, profileId };
}

function ownedSession(session: SessionRecord, profileId: string): SessionRecord {
  return { ...session, profileId };
}

function ownedWorkout(workout: Workout, profileId: string): Workout {
  return workout.builtin ? workout : { ...workout, profileId };
}

function ownedAchievement(achievement: AchievementState, profileId: string): AchievementState {
  const base =
    achievement.achievementId ??
    (achievement.id.includes(':') ? achievement.id.split(':').slice(1).join(':') : achievement.id);
  return { ...achievement, id: `${profileId}:${base}`, achievementId: base, profileId };
}

function ownedGhost(ghost: GhostTrack, profileId: string): GhostTrack {
  const real =
    ghost.realRouteId ?? (ghost.routeId.includes(':') ? ghost.routeId.split(':').slice(1).join(':') : ghost.routeId);
  return { ...ghost, routeId: `${profileId}:${real}`, realRouteId: real, profileId };
}

/** Restaura un backup completo del dispositivo o sólo del perfil incluido (atómico por transacción). */
export async function applyBackupPayload(payload: BackupPayload): Promise<{ scope: BackupScope; profiles: number }> {
  const scope: BackupScope = payload.scope ?? 'device';
  const profiles: LocalProfile[] = payload.profiles?.length ? payload.profiles : [legacyProfile(payload)];
  const activeId = profiles.some(p => p.id === payload.activeProfileId)
    ? (payload.activeProfileId as string)
    : profiles[0].id;
  const db = await getDb();

  if (scope === 'device') {
    const tx = db.transaction(
      ['kv', 'profiles', 'routes', 'workouts', 'sessions', 'sessionSamples', 'achievements', 'ghosts'],
      'readwrite',
    );
    await tx.objectStore('profiles').clear();
    await tx.objectStore('routes').clear();
    await tx.objectStore('workouts').clear();
    await tx.objectStore('sessions').clear();
    await tx.objectStore('sessionSamples').clear();
    await tx.objectStore('achievements').clear();
    await tx.objectStore('ghosts').clear();
    for (const profile of profiles) await tx.objectStore('profiles').put(profile);
    for (const route of payload.routes ?? []) await tx.objectStore('routes').put(route);
    for (const workout of payload.workouts ?? [])
      await tx.objectStore('workouts').put(normalizeWorkout(workout, activeId));
    for (const session of payload.sessions ?? []) {
      const normalized = normalizeSession(session, activeId);
      const { samples, ghost: _ghost, ...meta } = normalized;
      await tx.objectStore('sessions').put(meta);
      if (samples?.length) await tx.objectStore('sessionSamples').put(packSamples(samples), normalized.id);
    }
    for (const achievement of payload.achievements ?? []) {
      await tx.objectStore('achievements').put(normalizeAchievement(achievement, activeId));
    }
    for (const ghost of payload.ghosts ?? []) await tx.objectStore('ghosts').put(normalizeGhost(ghost, activeId));
    if (payload.settings) await tx.objectStore('kv').put(payload.settings, 'settings');
    await tx.done;
    if (payload.settings) useSettingsStore.getState().update(payload.settings);
    localStorage.setItem(ACTIVE_PROFILE_KEY, activeId);
    await useProfileStore.getState().reloadFromDb();
    await useLibraryStore.getState().reloadForActiveProfile();
    return { scope, profiles: profiles.length };
  }

  // Restauración de un único perfil: conserva los demás perfiles del dispositivo.
  const restored = profiles[0];
  const tx = db.transaction(
    ['profiles', 'routes', 'workouts', 'sessions', 'sessionSamples', 'achievements', 'ghosts'],
    'readwrite',
  );
  await tx.objectStore('profiles').put(restored);
  for (const route of payload.routes ?? []) await tx.objectStore('routes').put(route);

  const existingWorkouts = await tx.objectStore('workouts').getAll();
  for (const workout of existingWorkouts) {
    if (!workout.builtin && workout.profileId === restored.id) await tx.objectStore('workouts').delete(workout.id);
  }
  for (const workout of payload.workouts ?? []) {
    await tx.objectStore('workouts').put(ownedWorkout(workout, restored.id));
  }

  const existingSessions = await tx.objectStore('sessions').getAll();
  for (const session of existingSessions) {
    if (session.profileId === restored.id) {
      await tx.objectStore('sessions').delete(session.id);
      await tx.objectStore('sessionSamples').delete(session.id);
    }
  }
  for (const session of payload.sessions ?? []) {
    const owned = ownedSession(session, restored.id);
    const { samples, ghost: _ghost, ...meta } = owned;
    await tx.objectStore('sessions').put(meta);
    if (samples?.length) await tx.objectStore('sessionSamples').put(packSamples(samples), owned.id);
  }

  const existingAchievements = await tx.objectStore('achievements').getAll();
  for (const achievement of existingAchievements) {
    if (achievement.profileId === restored.id) await tx.objectStore('achievements').delete(achievement.id);
  }
  for (const achievement of payload.achievements ?? []) {
    await tx.objectStore('achievements').put(ownedAchievement(achievement, restored.id));
  }

  const existingGhosts = await tx.objectStore('ghosts').getAll();
  for (const ghost of existingGhosts) {
    if (ghost.profileId === restored.id) await tx.objectStore('ghosts').delete(ghost.routeId);
  }
  for (const ghost of payload.ghosts ?? []) await tx.objectStore('ghosts').put(ownedGhost(ghost, restored.id));
  await tx.done;

  localStorage.setItem(ACTIVE_PROFILE_KEY, restored.id);
  await useProfileStore.getState().reloadFromDb();
  await useLibraryStore.getState().reloadForActiveProfile();
  return { scope, profiles: 1 };
}
