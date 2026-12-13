import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { packSamples, unpackSamples, type StoredSamples } from './samples';
import type {
  AchievementState,
  GhostTrack,
  LocalProfile,
  RouteData,
  SessionRecord,
  TelemetrySample,
  Workout,
} from '@/types';

interface KmsDB extends DBSchema {
  kv: {
    key: 'profile' | 'settings' | 'missedWorkout' | 'builtinWorkoutVersion' | 'activeSession';
    value: unknown;
  };
  profiles: { key: string; value: LocalProfile };
  routes: { key: string; value: RouteData };
  workouts: { key: string; value: Workout };
  sessions: { key: string; value: SessionRecord; indexes: { 'by-date': number } };
  /** Telemetría de cada sesión, separada y empaquetada en arrays tipados. */
  sessionSamples: { key: string; value: StoredSamples };
  achievements: { key: string; value: AchievementState };
  ghosts: { key: string; value: GhostTrack };
}

let dbPromise: Promise<IDBPDatabase<KmsDB>> | null = null;

/**
 * Serializa escrituras entre pestañas cuando Web Locks está disponible:
 * evita transacciones entrelazadas sobre la misma base.
 */
async function withWriteLock<T>(operation: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (!locks) return operation();
  return locks.request('kmsencasa-write', operation);
}

export function getDb(): Promise<IDBPDatabase<KmsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KmsDB>('kmsencasa', 3, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('routes')) db.createObjectStore('routes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('workouts')) db.createObjectStore('workouts', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('by-date', 'date');
        }
        if (!db.objectStoreNames.contains('sessionSamples')) db.createObjectStore('sessionSamples');
        if (!db.objectStoreNames.contains('achievements')) db.createObjectStore('achievements', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('ghosts')) db.createObjectStore('ghosts', { keyPath: 'routeId' });

        // v2 -> v3: mover la telemetría de cada sesión a su propio store.
        if (oldVersion >= 1 && oldVersion < 3) {
          const sessions = tx.objectStore('sessions');
          const samplesStore = tx.objectStore('sessionSamples');
          for (const session of await sessions.getAll()) {
            const { samples, ghost: _ghost, ...meta } = session;
            if (samples?.length) await samplesStore.put(packSamples(samples), session.id);
            await sessions.put(meta);
          }
        }
      },
    }).catch(err => {
      // Permite reintentar si IndexedDB falló (modo privado, cuota, etc.).
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export type KvKey = 'profile' | 'settings' | 'builtinWorkoutVersion' | 'activeSession';

export async function kvGet<T>(key: KvKey): Promise<T | undefined> {
  const db = await getDb();
  return (await db.get('kv', key)) as T | undefined;
}

export async function kvSet(key: KvKey, value: unknown): Promise<void> {
  await withWriteLock(async () => {
    const db = await getDb();
    await db.put('kv', value, key);
  });
}

export async function kvDelete(key: KvKey): Promise<void> {
  const db = await getDb();
  await db.delete('kv', key);
}

/* ------------------------------------------------------------------ */
/* Perfiles locales                                                    */
/* ------------------------------------------------------------------ */

export async function getAllProfiles(): Promise<LocalProfile[]> {
  const db = await getDb();
  return db.getAll('profiles');
}

export async function putProfileRecord(profile: LocalProfile): Promise<void> {
  const db = await getDb();
  await db.put('profiles', profile);
}

export async function deleteProfileRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('profiles', id);
}

export async function clearProfiles(): Promise<void> {
  const db = await getDb();
  await db.clear('profiles');
}

/**
 * Borra un perfil y todos sus datos privados en una única transacción.
 * Las rutas (compartidas) y los entrenamientos oficiales se conservan.
 */
export async function deleteProfileData(profileId: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ['profiles', 'sessions', 'sessionSamples', 'workouts', 'achievements', 'ghosts'],
    'readwrite',
  );
  const owns = (recordProfileId: string | undefined, key?: string) =>
    (recordProfileId ?? 'default') === profileId || !!key?.startsWith(`${profileId}:`);

  const sessions = await tx.objectStore('sessions').getAll();
  for (const session of sessions) {
    if (owns(session.profileId, session.id)) {
      await tx.objectStore('sessions').delete(session.id);
      await tx.objectStore('sessionSamples').delete(session.id);
    }
  }
  const workouts = await tx.objectStore('workouts').getAll();
  for (const workout of workouts) {
    if (!workout.builtin && owns(workout.profileId, workout.id)) await tx.objectStore('workouts').delete(workout.id);
  }
  const achievements = await tx.objectStore('achievements').getAll();
  for (const achievement of achievements) {
    if (owns(achievement.profileId, achievement.id)) await tx.objectStore('achievements').delete(achievement.id);
  }
  const ghosts = await tx.objectStore('ghosts').getAll();
  for (const ghost of ghosts) {
    if (owns(ghost.profileId, ghost.routeId)) await tx.objectStore('ghosts').delete(ghost.routeId);
  }
  await tx.objectStore('profiles').delete(profileId);
  await tx.done;
}

export async function getAllRoutes(): Promise<RouteData[]> {
  const db = await getDb();
  return db.getAll('routes');
}

export async function putRoute(route: RouteData): Promise<void> {
  const db = await getDb();
  await db.put('routes', route);
}

export async function deleteRoute(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('routes', id);
}

export async function getAllWorkouts(): Promise<Workout[]> {
  const db = await getDb();
  return db.getAll('workouts');
}

export async function putWorkout(workout: Workout): Promise<void> {
  const db = await getDb();
  await db.put('workouts', workout);
}

export async function deleteWorkout(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('workouts', id);
}

/** Metadatos de todas las sesiones, sin telemetría (ordenadas por fecha). */
export async function getAllSessions(): Promise<SessionRecord[]> {
  const db = await getDb();
  const all = await db.getAll('sessions');
  // Se ordena en memoria (barato: sólo metadatos) en vez de usar el índice,
  // para no perder registros heredados sin `date` válido.
  return all.sort((a, b) => b.date - a.date);
}

/**
 * Guarda una sesión separando la telemetría: el registro ligero va a
 * `sessions` y las muestras a `sessionSamples`.
 */
export async function putSession(session: SessionRecord): Promise<void> {
  await withWriteLock(async () => {
    const db = await getDb();
    const tx = db.transaction(['sessions', 'sessionSamples'], 'readwrite');
    const { samples, ghost: _ghost, ...meta } = session;
    await tx.objectStore('sessions').put(meta);
    // Si la sesión llega sin telemetría (p. ej. un guardado parcial) se conserva
    // la que ya hubiera: nunca se borra por omisión.
    if (samples?.length) await tx.objectStore('sessionSamples').put(packSamples(samples), session.id);
    await tx.done;
  });
}

export async function deleteSession(id: string): Promise<void> {
  await withWriteLock(async () => {
    const db = await getDb();
    const tx = db.transaction(['sessions', 'sessionSamples'], 'readwrite');
    await tx.objectStore('sessions').delete(id);
    await tx.objectStore('sessionSamples').delete(id);
    await tx.done;
  });
}

/** Telemetría completa de una sesión (bajo demanda, desempaquetada). */
export async function getSessionSamples(id: string): Promise<TelemetrySample[] | undefined> {
  const db = await getDb();
  const stored = await db.get('sessionSamples', id);
  return stored ? unpackSamples(stored) : undefined;
}

/** Telemetría de todas las sesiones (para exportar un backup completo). */
export async function getAllSessionSamples(): Promise<Map<string, TelemetrySample[]>> {
  const db = await getDb();
  const keys = await db.getAllKeys('sessionSamples');
  const values = await db.getAll('sessionSamples');
  return new Map(keys.map((key, i) => [key, unpackSamples(values[i])]));
}

export async function getAllAchievements(): Promise<AchievementState[]> {
  const db = await getDb();
  return db.getAll('achievements');
}

export async function putAchievements(list: AchievementState[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('achievements', 'readwrite');
  await Promise.all([...list.map(a => tx.store.put(a)), tx.done]);
}

export async function getGhost(routeId: string): Promise<GhostTrack | undefined> {
  const db = await getDb();
  return db.get('ghosts', routeId);
}

export async function getAllGhosts(): Promise<GhostTrack[]> {
  const db = await getDb();
  return db.getAll('ghosts');
}

export async function putGhost(ghost: GhostTrack): Promise<void> {
  const db = await getDb();
  // Sólo guardamos el mejor tiempo histórico de cada ruta/perfil.
  const existing = await db.get('ghosts', ghost.routeId);
  if (existing && existing.duration <= ghost.duration) return;
  await db.put('ghosts', ghost);
}

/** Borra los fantasmas de una ruta en todos los perfiles. */
export async function deleteGhostsForRoute(realRouteId: string): Promise<void> {
  const db = await getDb();
  const ghosts = await db.getAll('ghosts');
  for (const ghost of ghosts) {
    const real =
      ghost.realRouteId ?? (ghost.routeId.includes(':') ? ghost.routeId.split(':').slice(1).join(':') : ghost.routeId);
    if (real === realRouteId) await db.delete('ghosts', ghost.routeId);
  }
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const stores = ['profiles', 'routes', 'workouts', 'sessions', 'sessionSamples', 'achievements', 'ghosts'] as const;
  for (const store of stores) await db.clear(store);
  await db.delete('kv', 'profile');
  await db.delete('kv', 'settings');
}

/** Borra sólo la biblioteca (rutas, entrenos, historial, logros y fantasmas). */
export async function clearLibrary(): Promise<void> {
  const db = await getDb();
  const stores = ['routes', 'workouts', 'sessions', 'sessionSamples', 'achievements', 'ghosts'] as const;
  for (const store of stores) await db.clear(store);
}
