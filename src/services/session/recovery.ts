import type { ControlMode, SessionMode, TelemetrySample } from '@/types';
import { kvDelete, kvGet, kvSet } from '@/services/storage/db';
import { useSessionStore } from '@/store/useSessionStore';

const KEY = 'activeSession';
/** Una sesión guardada más antigua que esto se descarta sin preguntar. */
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

/** Foto mínima de la sesión en curso para poder reanudarla tras una recarga. */
export interface SavedSession {
  savedAt: number;
  mode: SessionMode;
  startedAt: number;
  elapsed: number;
  distance: number;
  speed: number;
  power: number;
  heartRate: number;
  cadence: number;
  grade: number;
  routeId?: string;
  workoutId?: string;
  gearIndex: number;
  controlMode: ControlMode;
  targetPower: number;
  resistance: number;
  manualGrade: number;
  workoutAdvance: number;
  lap: number;
  lapStarts: number[];
  samples: TelemetrySample[];
}

/** Guarda la sesión activa en IndexedDB (cada 30 s y al pausar/ocultar la pestaña). */
export async function saveActiveSession(): Promise<void> {
  const state = useSessionStore.getState();
  if (!state.active || state.finished) return;
  const payload: SavedSession = {
    savedAt: Date.now(),
    mode: state.mode,
    startedAt: state.startedAt ?? Date.now(),
    elapsed: state.elapsed,
    distance: state.distance,
    speed: state.speed,
    power: state.power,
    heartRate: state.heartRate,
    cadence: state.cadence,
    grade: state.grade,
    routeId: state.route?.id,
    workoutId: state.workout?.id,
    gearIndex: state.gearIndex,
    controlMode: state.controlMode,
    targetPower: state.targetPower,
    resistance: state.resistance,
    manualGrade: state.manualGrade,
    workoutAdvance: state.workoutAdvance,
    lap: state.lap,
    lapStarts: state.lapStarts,
    samples: state.samples,
  };
  await kvSet(KEY, payload);
}

/** Devuelve la sesión guardada si es reciente y válida. */
export async function loadActiveSession(): Promise<SavedSession | null> {
  const saved = await kvGet<SavedSession>(KEY);
  if (!saved) return null;
  const fresh = Date.now() - saved.savedAt < MAX_AGE_MS;
  const valid =
    typeof saved.elapsed === 'number' &&
    Array.isArray(saved.samples) &&
    typeof saved.startedAt === 'number' &&
    !!saved.controlMode;
  if (!fresh || !valid) {
    await clearActiveSession();
    return null;
  }
  return saved;
}

export async function clearActiveSession(): Promise<void> {
  await kvDelete(KEY);
}
