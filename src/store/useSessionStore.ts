import { create } from 'zustand';
import type {
  ButtonAction,
  ControlMode,
  GhostTrack,
  RouteData,
  RoutePreview,
  SessionMode,
  SessionRecord,
  TelemetrySample,
  Workout,
} from '@/types';
import type { RoutePosition } from '@/lib/geo';
import { clamp } from '@/lib/utils';
import { buildGears, gearAtIndex } from '@/lib/gears';
import { useSettingsStore } from './useSettingsStore';
import { useProfileStore } from './useProfileStore';
import { useLibraryStore } from './useLibraryStore';
import { blockTargetWatts, stepAtTime, workoutDuration, workoutSteps } from '@/data/workouts';
import type { SavedSession } from '@/services/session/recovery';

export type SessionView = 'all' | 'hud' | 'map' | 'profile' | 'video';

export interface StartSessionArgs {
  mode: SessionMode;
  route?: RouteData;
  workout?: Workout;
  ghost?: GhostTrack;
}

interface SessionState {
  active: boolean;
  paused: boolean;
  finished: boolean;
  mode: SessionMode;
  startedAt: number | null;
  elapsed: number;
  distance: number;
  speed: number;
  power: number;
  smoothedPower: number;
  cadence: number;
  heartRate: number;
  grade: number;
  routeGrade: number;
  manualGrade: number;
  targetPower: number;
  resistance: number;
  controlMode: ControlMode;
  gearIndex: number;
  gearCount: number;
  gearDevelopment: number;
  gearRatio: number;
  simulatedPower: boolean;
  route: RouteData | null;
  workout: Workout | null;
  currentStepIndex: number;
  stepElapsed: number;
  stepRemaining: number;
  stepLabel: string;
  stepTarget: number;
  stepCadence: number | null;
  workoutAdvance: number;
  /**
   * Telemetría de la sesión en curso. Se muta en sitio (append-only) para no
   * copiar el array completo cada segundo; los componentes no deben suscribirse
   * a este campo: para la gráfica en vivo está `powerTrace`.
   */
  samples: TelemetrySample[];
  /** Últimas potencias (máx. 300) para la sparkline del HUD. */
  powerTrace: number[];
  /** Acumuladores incrementales de potencia normalizada (ventana de 30 s). */
  npWindowSum: number;
  npSum4: number;
  powerSum: number;
  hrSum: number;
  hrCount: number;
  cadenceSum: number;
  cadenceCount: number;
  avgPower: number;
  normalizedPower: number;
  maxPower: number;
  avgHr: number;
  maxHr: number;
  avgCadence: number;
  lap: number;
  lapStarts: number[];
  view: SessionView;
  mapZoom: number;
  ghost: GhostTrack | null;
  ghostTime: number | null;
  ghostDistance: number | null;
  ghostDelta: number | null;
  fanOn: boolean;
  wakeLockActive: boolean;
  routePosition: RoutePosition | null;
  preview: RoutePreview | null;
  summary: SessionRecord | null;

  startSession: (args: StartSessionArgs) => void;
  /** Reanuda una sesión guardada tras una recarga; false si la ruta/entreno ya no existe. */
  resumeSession: (saved: SavedSession) => boolean;
  togglePause: () => void;
  setPaused: (paused: boolean) => void;
  finishSession: (summary: SessionRecord) => void;
  resetSession: () => void;
  shiftGear: (direction: 1 | -1) => void;
  setGear: (index: number) => void;
  setControlMode: (mode: ControlMode) => void;
  setTargetPower: (watts: number) => void;
  nudgePower: (delta: number) => void;
  setResistance: (level: number) => void;
  setManualGrade: (grade: number) => void;
  setView: (view: SessionView) => void;
  cycleView: () => void;
  setMapZoom: (zoom: number) => void;
  skipInterval: () => void;
  applyButtonAction: (action: ButtonAction) => void;
  markLap: () => void;
  patchLive: (patch: Partial<SessionState>) => void;
  addSample: (sample: TelemetrySample) => void;
  setFanOn: (on: boolean) => void;
}

const VIEWS: SessionView[] = ['all', 'hud', 'map', 'profile', 'video'];
const SESSION_VIEW_KEY = 'kmsencasa_session_view';

/** Última vista usada (preferencia de UI, no viaja en backups). */
function savedView(fallback: SessionView): SessionView {
  try {
    const saved = localStorage.getItem(SESSION_VIEW_KEY) as SessionView | null;
    if (saved && VIEWS.includes(saved)) return saved;
  } catch {
    /* sin localStorage */
  }
  return fallback;
}

function gearSnapshot(index: number) {
  const gears = buildGears(useSettingsStore.getState().settings.gears);
  const gear = gearAtIndex(gears, index);
  return { gearIndex: gear.index, gearCount: gears.length, gearDevelopment: gear.development, gearRatio: gear.ratio };
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  active: false,
  paused: false,
  finished: false,
  mode: 'free',
  startedAt: null,
  elapsed: 0,
  distance: 0,
  speed: 0,
  power: 0,
  smoothedPower: 0,
  cadence: 0,
  heartRate: 0,
  grade: 0,
  routeGrade: 0,
  manualGrade: 0,
  targetPower: 150,
  resistance: 30,
  controlMode: 'resistance',
  gearIndex: 12,
  gearCount: 24,
  gearDevelopment: 5.5,
  gearRatio: 2.6,
  simulatedPower: false,
  route: null,
  workout: null,
  currentStepIndex: 0,
  stepElapsed: 0,
  stepRemaining: 0,
  stepLabel: '',
  stepTarget: 0,
  stepCadence: null,
  workoutAdvance: 0,
  samples: [],
  powerTrace: [],
  npWindowSum: 0,
  npSum4: 0,
  powerSum: 0,
  hrSum: 0,
  hrCount: 0,
  cadenceSum: 0,
  cadenceCount: 0,
  avgPower: 0,
  normalizedPower: 0,
  maxPower: 0,
  avgHr: 0,
  maxHr: 0,
  avgCadence: 0,
  lap: 1,
  lapStarts: [0],
  view: 'hud',
  mapZoom: 15,
  ghost: null,
  ghostTime: null,
  ghostDistance: null,
  ghostDelta: null,
  fanOn: false,
  wakeLockActive: false,
  routePosition: null,
  preview: null,
  summary: null,

  startSession: args => {
    const profile = useProfileStore.getState().profile;
    const settings = useSettingsStore.getState().settings;
    const gears = buildGears(settings.gears);
    const startGear = Math.ceil(gears.length / 2);
    const gear = gearAtIndex(gears, startGear);
    const firstStep = args.workout ? workoutSteps(args.workout)[0] : null;
    const controlMode: ControlMode =
      args.mode === 'workout' ? 'erg' : args.mode === 'route' ? 'sim' : 'resistance';
    set({
      active: true,
      paused: false,
      finished: false,
      mode: args.mode,
      startedAt: Date.now(),
      elapsed: 0,
      distance: 0,
      speed: 0,
      power: 0,
      smoothedPower: 0,
      cadence: 0,
      heartRate: 0,
      grade: 0,
      routeGrade: 0,
      manualGrade: 0,
      targetPower: firstStep ? blockTargetWatts(firstStep.block, profile.ftp) : Math.round(profile.ftp * 0.7),
      resistance: 30,
      controlMode,
      gearIndex: gear.index,
      gearCount: gears.length,
      gearDevelopment: gear.development,
      gearRatio: gear.ratio,
      simulatedPower: false,
      route: args.route ?? null,
      workout: args.workout ?? null,
      currentStepIndex: 0,
      stepElapsed: 0,
      stepRemaining: firstStep ? firstStep.block.duration : 0,
      stepLabel: firstStep?.block.label ?? firstStep?.block.type ?? '',
      stepTarget: firstStep ? blockTargetWatts(firstStep.block, profile.ftp) : 0,
      stepCadence: firstStep?.block.cadence ?? null,
      workoutAdvance: 0,
      samples: [],
      powerTrace: [],
      npWindowSum: 0,
      npSum4: 0,
      powerSum: 0,
      hrSum: 0,
      hrCount: 0,
      cadenceSum: 0,
      cadenceCount: 0,
      avgPower: 0,
      normalizedPower: 0,
      maxPower: 0,
      avgHr: 0,
      maxHr: 0,
      avgCadence: 0,
      lap: 1,
      lapStarts: [0],
      // Respeta la última vista elegida; All sin ruta no tiene mapa, así que cae a HUD.
      view: (() => {
        const preferred = savedView(args.mode === 'route' ? 'map' : 'hud');
        return preferred === 'all' && !args.route ? 'hud' : preferred;
      })(),
      mapZoom: 15,
      ghost: args.ghost ?? null,
      ghostTime: args.ghost ? 0 : null,
      ghostDistance: args.ghost ? 0 : null,
      ghostDelta: null,
      fanOn: false,
      wakeLockActive: false,
      routePosition: null,
      preview: null,
      summary: null,
    });
  },

  resumeSession: saved => {
    const library = useLibraryStore.getState();
    const route = saved.routeId ? library.routes.find(r => r.id === saved.routeId) : undefined;
    const workout = saved.workoutId ? library.workouts.find(w => w.id === saved.workoutId) : undefined;
    if ((saved.routeId && !route) || (saved.workoutId && !workout)) return false;
    const ghost = route ? library.ghostForRoute(route.id) : undefined;

    // Se recalculan acumuladores y NP incremental desde las muestras guardadas.
    const samples = saved.samples;
    let powerSum = 0;
    let hrSum = 0;
    let hrCount = 0;
    let cadenceSum = 0;
    let cadenceCount = 0;
    let maxPower = 0;
    let maxHr = 0;
    let windowSum = 0;
    let sum4 = 0;
    const trace: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i];
      powerSum += sample.power;
      hrSum += sample.hr;
      if (sample.hr > 0) hrCount++;
      cadenceSum += sample.cadence;
      if (sample.cadence > 0) cadenceCount++;
      maxPower = Math.max(maxPower, sample.power);
      maxHr = Math.max(maxHr, sample.hr);
      windowSum += sample.power;
      if (i >= 30) windowSum -= samples[i - 30].power;
      sum4 += (windowSum / Math.min(i + 1, 30)) ** 4;
      if (trace.length >= 300) trace.shift();
      trace.push(sample.power);
    }

    const gears = buildGears(useSettingsStore.getState().settings.gears);
    const gear = gearAtIndex(gears, saved.gearIndex);
    set({
      active: true,
      paused: true,
      finished: false,
      mode: saved.mode,
      startedAt: saved.startedAt,
      elapsed: saved.elapsed,
      distance: saved.distance,
      speed: saved.speed,
      power: saved.power,
      smoothedPower: saved.power,
      heartRate: saved.heartRate,
      cadence: saved.cadence,
      grade: saved.grade,
      route: route ?? null,
      workout: workout ?? null,
      ghost: ghost ?? null,
      ghostTime: ghost ? 0 : null,
      ghostDistance: ghost ? 0 : null,
      ghostDelta: null,
      gearIndex: gear.index,
      gearCount: gears.length,
      gearDevelopment: gear.development,
      gearRatio: gear.ratio,
      controlMode: saved.controlMode,
      targetPower: saved.targetPower,
      resistance: saved.resistance,
      manualGrade: saved.manualGrade,
      workoutAdvance: saved.workoutAdvance,
      lap: saved.lap,
      lapStarts: saved.lapStarts,
      samples,
      powerTrace: trace,
      npWindowSum: windowSum,
      npSum4: sum4,
      powerSum,
      hrSum,
      hrCount,
      cadenceSum,
      cadenceCount,
      avgPower: samples.length ? Math.round(powerSum / samples.length) : 0,
      maxPower,
      avgHr: hrCount ? Math.round(hrSum / hrCount) : 0,
      maxHr,
      avgCadence: cadenceCount ? Math.round(cadenceSum / cadenceCount) : 0,
      normalizedPower: samples.length ? Math.round((sum4 / samples.length) ** 0.25) : 0,
      summary: null,
    });
    return true;
  },

  togglePause: () => set({ paused: !get().paused }),
  setPaused: paused => set({ paused }),

  finishSession: summary => set({ active: false, paused: true, finished: true, summary }),

  resetSession: () =>
    set({
      active: false,
      paused: false,
      finished: false,
      samples: [],
      powerTrace: [],
      npWindowSum: 0,
      npSum4: 0,
      summary: null,
      route: null,
      workout: null,
      ghost: null,
      elapsed: 0,
      distance: 0,
    }),

  shiftGear: direction => {
    const next = clamp(get().gearIndex + direction, 1, get().gearCount);
    set(gearSnapshot(next));
  },

  setGear: index => {
    set(gearSnapshot(clamp(index, 1, get().gearCount)));
  },

  setControlMode: mode => {
    set({ controlMode: mode });
    if (mode === 'erg' && get().targetPower <= 0) set({ targetPower: 150 });
  },

  setTargetPower: watts => set({ targetPower: clamp(Math.round(watts), 40, 2000) }),

  nudgePower: delta => set({ targetPower: clamp(Math.round(get().targetPower + delta), 40, 2000) }),

  setResistance: level => set({ resistance: clamp(Math.round(level), 0, 100) }),

  setManualGrade: grade => set({ manualGrade: clamp(Math.round(grade * 10) / 10, -10, 20) }),

  setView: view => {
    set({ view });
    try {
      localStorage.setItem(SESSION_VIEW_KEY, view);
    } catch {
      /* sin localStorage */
    }
  },

  cycleView: () => {
    const idx = VIEWS.indexOf(get().view);
    set({ view: VIEWS[(idx + 1) % VIEWS.length] });
  },

  setMapZoom: zoom => set({ mapZoom: clamp(zoom, 8, 19) }),

  skipInterval: () => {
    const state = get();
    if (!state.workout) return;
    const workoutTime = state.elapsed + state.workoutAdvance;
    const info = stepAtTime(state.workout, workoutTime);
    if (!info) return;
    set({ workoutAdvance: state.workoutAdvance + (info.step.endSec - workoutTime) });
  },

  applyButtonAction: action => {
    const state = get();
    if (!state.active) return;
    switch (action) {
      case 'gear_up':
        state.shiftGear(1);
        break;
      case 'gear_down':
        state.shiftGear(-1);
        break;
      case 'pause_resume':
        state.togglePause();
        break;
      case 'next_interval':
        state.skipInterval();
        break;
      case 'change_view':
        state.cycleView();
        break;
      case 'toggle_erg': {
        if (state.controlMode === 'erg') state.setControlMode(state.mode === 'route' ? 'sim' : 'resistance');
        else state.setControlMode('erg');
        break;
      }
      case 'power_up':
        state.nudgePower(10);
        break;
      case 'power_down':
        state.nudgePower(-10);
        break;
      case 'lap':
        state.markLap();
        break;
      case 'zoom_map':
        state.setMapZoom(state.mapZoom >= 18 ? 12 : state.mapZoom + 2);
        break;
    }
  },

  patchLive: patch => set(patch),

  markLap: () => {
    const state = get();
    const at = Math.round(state.elapsed);
    if (state.lapStarts.length && at - state.lapStarts[state.lapStarts.length - 1] < 2) return;
    set({ lap: state.lap + 1, lapStarts: [...state.lapStarts, at] });
  },

  addSample: sample => {
    const prev = get();
    // Append en sitio: O(1) por muestra. `samples` sólo se consume al finalizar
    // la sesión; nadie se suscribe a él (la sparkline usa `powerTrace`).
    const samples = prev.samples;
    samples.push(sample);
    const n = samples.length;
    // Potencia normalizada incremental: misma media móvil de 30 s que
    // `normalizedPower`, pero sin recalcular toda la serie en cada muestra.
    const window = 30;
    const npWindowSum = prev.npWindowSum + sample.power - (n > window ? samples[n - window - 1].power : 0);
    const movingAvg = npWindowSum / Math.min(n, window);
    const npSum4 = prev.npSum4 + movingAvg ** 4;
    const powerTrace =
      prev.powerTrace.length >= 300
        ? [...prev.powerTrace.slice(prev.powerTrace.length - 299), sample.power]
        : [...prev.powerTrace, sample.power];
    const powerSum = prev.powerSum + sample.power;
    const hrSum = prev.hrSum + sample.hr;
    const hrCount = prev.hrCount + (sample.hr > 0 ? 1 : 0);
    const cadenceSum = prev.cadenceSum + sample.cadence;
    const cadenceCount = prev.cadenceCount + (sample.cadence > 0 ? 1 : 0);
    set({
      powerTrace,
      npWindowSum,
      npSum4,
      powerSum,
      hrSum,
      hrCount,
      cadenceSum,
      cadenceCount,
      avgPower: Math.round(powerSum / n),
      maxPower: Math.max(prev.maxPower, sample.power),
      avgHr: hrCount ? Math.round(hrSum / hrCount) : 0,
      maxHr: Math.max(prev.maxHr, sample.hr),
      avgCadence: cadenceCount ? Math.round(cadenceSum / cadenceCount) : 0,
      normalizedPower: Math.round((npSum4 / n) ** 0.25),
    });
  },

  setFanOn: on => set({ fanOn: on }),
}));

/** Duración total del entrenamiento activo (s). */
export function activeWorkoutDuration(): number {
  const workout = useSessionStore.getState().workout;
  return workout ? workoutDuration(workout) : 0;
}
