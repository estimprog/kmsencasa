import type { AchievementDef, AchievementState, SessionRecord } from '@/types';

/** Catálogo de medallas locales. */
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-100km',
    name: 'Primeros 100 km en casa',
    description: 'Acumula 100 km entre todas tus sesiones.',
    icon: '🚴',
    metric: 'totalDistanceKm',
    threshold: 100,
  },
  {
    id: 'climber-1000',
    name: 'Escalador',
    description: 'Acumula 1.000 m de desnivel positivo.',
    icon: '⛰️',
    metric: 'totalElevationM',
    threshold: 1000,
  },
  {
    id: 'streak-7',
    name: 'Constancia',
    description: 'Rueda 7 días seguidos.',
    icon: '🔥',
    metric: 'streakDays',
    threshold: 7,
  },
  {
    id: 'first-pass',
    name: 'Primer Puerto',
    description: 'Completa una ruta con más de 500 m de desnivel.',
    icon: '🏔️',
    metric: 'routeCompleted',
    threshold: 1,
  },
  {
    id: 'ten-sessions',
    name: 'Rutina',
    description: 'Completa 10 sesiones.',
    icon: '🎯',
    metric: 'sessions',
    threshold: 10,
  },
  {
    id: '500km',
    name: 'Medio millar',
    description: 'Acumula 500 km en casa.',
    icon: '🏅',
    metric: 'totalDistanceKm',
    threshold: 500,
  },
  {
    id: '10k-elevation',
    name: 'Everest doméstico',
    description: 'Acumula 10.000 m de desnivel positivo.',
    icon: '🏆',
    metric: 'totalElevationM',
    threshold: 10000,
  },
  {
    id: 'long-session',
    name: 'Fondo',
    description: 'Completa una sesión de más de 50 km.',
    icon: '⏱️',
    metric: 'maxDistanceKm',
    threshold: 50,
  },
  {
    id: 'strong-wkg',
    name: 'Motor diésel',
    description: 'Promedia más de 3,0 W/kg en una sesión.',
    icon: '⚡',
    metric: 'maxAvgWkg',
    threshold: 3,
  },
  {
    id: 'first-pedal',
    name: 'Primera pedalada',
    description: 'Completa tu primera sesión.',
    icon: '🚴‍♂️',
    metric: 'sessions',
    threshold: 1,
  },
  {
    id: 'profile-ready',
    name: 'A punto',
    description: 'Configura tu FTP y tu peso en el perfil.',
    icon: '⚙️',
    metric: 'profileConfigured',
    threshold: 1,
  },
  {
    id: 'first-sensor',
    name: 'Conectado',
    description: 'Empareja tu primer sensor BLE.',
    icon: '📡',
    metric: 'sensorConnected',
    threshold: 1,
  },
];

export interface AchievementContext {
  weightKg?: number;
  profileConfigured?: boolean;
  sensorConnected?: boolean;
}

export interface AchievementStats {
  totalDistanceKm: number;
  totalElevationM: number;
  streakDays: number;
  sessions: number;
  maxAvgPower: number;
  maxAvgWkg: number;
  routeCompleted: number;
  maxDistanceKm: number;
  profileConfigured: number;
  sensorConnected: number;
}

/** Calcula el progreso actual a partir del historial y del contexto del ciclista. */
export function computeAchievementStats(sessions: SessionRecord[], context: AchievementContext = {}): AchievementStats {
  const completed = sessions.filter(s => s.completed);
  const totalDistanceKm = completed.reduce((a, s) => a + s.distance, 0) / 1000;
  const totalElevationM = completed.reduce((a, s) => a + s.elevationGain, 0);
  const maxAvgPower = completed.reduce((a, s) => Math.max(a, s.avgPower), 0);
  const maxDistanceKm = completed.reduce((a, s) => Math.max(a, s.distance / 1000), 0);
  const routeCompleted = completed.filter(s => s.mode === 'route' && s.elevationGain > 500).length;
  const weight = context.weightKg && context.weightKg > 0 ? context.weightKg : 0;
  const maxAvgWkg = weight ? completed.reduce((a, s) => Math.max(a, s.avgPower / weight), 0) : 0;

  const days = new Set(completed.map(s => new Date(s.date).toDateString()));
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  // Si hoy todavía no has rodado, la racha se cuenta desde ayer.
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  while (days.has(cursor.toDateString())) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    totalElevationM: Math.round(totalElevationM),
    streakDays: streak,
    sessions: completed.length,
    maxAvgPower: Math.round(maxAvgPower),
    maxAvgWkg: Math.round(maxAvgWkg * 10) / 10,
    routeCompleted,
    maxDistanceKm: Math.round(maxDistanceKm * 10) / 10,
    profileConfigured: context.profileConfigured ? 1 : 0,
    sensorConnected: context.sensorConnected ? 1 : 0,
  };
}

/** Evalúa el catálogo y devuelve el estado (desbloqueado/progreso) de cada logro. */
export function evaluateAchievements(
  sessions: SessionRecord[],
  previous: AchievementState[] = [],
  context: AchievementContext = {},
): AchievementState[] {
  const stats = computeAchievementStats(sessions, context);
  const prevMap = new Map(previous.map(a => [a.id, a]));
  return ACHIEVEMENTS.map(def => {
    const prev = prevMap.get(def.id);
    const raw = stats[def.metric as keyof AchievementStats] ?? 0;
    const ratio = def.threshold > 0 ? raw / def.threshold : 0;
    const unlockedAt = prev?.unlockedAt ?? (ratio >= 1 ? Date.now() : undefined);
    // Una medalla ya conseguida permanece al 100 % aunque el contexto cambie
    // (por ejemplo, un sensor desconectado después).
    const progress = unlockedAt ? 1 : Math.min(1, Math.max(0, ratio));
    return { id: def.id, progress, unlockedAt };
  });
}

export function achievementDef(id: string): AchievementDef | undefined {
  return ACHIEVEMENTS.find(a => a.id === id);
}
