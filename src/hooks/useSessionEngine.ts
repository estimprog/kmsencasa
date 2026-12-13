import { useEffect, useRef } from 'react';
import { bleManager } from '@/services/ble/manager';
import { powerMatch } from '@/services/ble/powermatch';
import { sendFanState } from '@/services/ble/fan';
import { useProfileStore } from '@/store/useProfileStore';
import { useSensorStore } from '@/store/useSensorStore';
import { useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { clamp, average, normalizedPower, caloriesFromPower, trainingStressScore, uuid } from '@/lib/utils';
import { estimateRemainingTime, gradeInWindow, positionAtDistance, remainingElevationGain } from '@/lib/geo';
import { buildGears, referenceDevelopment } from '@/lib/gears';
import { gearGradeOffset, integrateSpeed, shouldTriggerFan, splitGrades } from '@/lib/physics';
import { PHYSICS } from '@/config/app';
import { ghostDistanceAtTime, ghostTimeAtDistance } from '@/lib/ghost';
import { cancelSpeech, countdownBeep, ensureAudio, speak } from '@/lib/audio';
import { installWakeLockReacquire, releaseWakeLock, requestWakeLock } from '@/lib/wakeLock';
import { blockTargetAt, blockTargetWatts, stepAtTime } from '@/data/workouts';
import { clearActiveSession, saveActiveSession } from '@/services/session/recovery';
import type { ControlMode, SessionLap, SessionRecord, TelemetrySample, WorkoutBlockType } from '@/types';

interface EngineRefs {
  lastTs: number;
  lastSampleSecond: number;
  lastPreviewAt: number;
  lastGhostAt: number;
  lastErgAt: number;
  lastErgValue: number;
  lastSimAt: number;
  lastSimGrade: number;
  lastResAt: number;
  lastResValue: number;
  lastControlMode: ControlMode | null;
  lastGearIndex: number;
  lastStepKey: string | null;
  lastBeepSecond: number;
  lastSaveSecond: number;
  announced30: boolean;
  fanAboveSince: number | null;
  fanErrorShown: boolean;
  powerBuffer: Array<{ t: number; p: number }>;
  freeEffort: boolean;
  savedControlMode: ControlMode | null;
  gapWarned: boolean;
}

function freshRefs(): EngineRefs {
  return {
    lastTs: performance.now(),
    lastSampleSecond: 0,
    lastPreviewAt: 0,
    lastGhostAt: 0,
    lastErgAt: 0,
    lastErgValue: 0,
    lastSimAt: 0,
    lastSimGrade: 999,
    lastResAt: 0,
    lastResValue: -1,
    lastControlMode: null,
    lastGearIndex: -1,
    lastStepKey: null,
    lastBeepSecond: -1,
    lastSaveSecond: -1,
    announced30: false,
    fanAboveSince: null,
    fanErrorShown: false,
    powerBuffer: [],
    freeEffort: false,
    savedControlMode: null,
    gapWarned: false,
  };
}

const BLOCK_NAMES: Record<string, string> = {
  warmup: 'Calentamiento',
  interval: 'Intervalo',
  recovery: 'Recuperación',
  ramp: 'Rampa',
  cooldown: 'Enfriamiento',
  steady: 'Ritmo constante',
};

function announceBlock(
  blockLabel: string,
  target: number,
  duration: number,
  cadence: number | undefined,
  lang: 'es' | 'en',
  voice: boolean,
  type: WorkoutBlockType,
): void {
  if (!voice) return;
  // En 30/30 y similares, no narramos cada recuperación corta.
  if (type === 'recovery' && duration <= 30) return;
  const minutes = Math.round(duration / 60);
  let text: string;
  if (duration <= 45) {
    text = lang === 'es' ? `${blockLabel}. ${target} vatios.` : `${blockLabel}. ${target} watts.`;
  } else {
    const timeText = minutes >= 1 ? `${minutes} minutos` : `${duration} segundos`;
    text =
      lang === 'es'
        ? `${blockLabel}. Objetivo ${target} vatios${cadence ? `, cadencia ${cadence}` : ''}. ${timeText}.`
        : `${blockLabel}. Target ${target} watts${cadence ? `, cadence ${cadence}` : ''}. ${timeText}.`;
  }
  speak(text, lang, voice);
}

/**
 * Construye el resumen final a partir del estado vivo, lo guarda en el
 * historial/logros y guarda el fantasma si la ruta se completó.
 */
export function finalizeSession(completed: boolean): SessionRecord | null {
  const state = useSessionStore.getState();
  if (!state.active || !state.startedAt) return null;
  const profile = useProfileStore.getState().profile;

  const duration = Math.max(1, Math.round(state.elapsed));
  const lastSample = state.samples[state.samples.length - 1];
  if (!lastSample || lastSample.t < duration - 1) {
    state.addSample({
      t: duration,
      power: state.power,
      hr: state.heartRate,
      cadence: state.cadence,
      speed: state.speed,
      distance: state.distance,
      grade: state.grade,
      elevation: state.routePosition?.ele ?? 0,
    });
  }

  const samples = useSessionStore.getState().samples;
  const powers = samples.map(s => s.power);
  const avgPower = Math.round(average(powers));
  const np = normalizedPower(powers);
  const maxPower = Math.max(0, ...powers);
  const hrs = samples.filter(s => s.hr > 0).map(s => s.hr);
  const avgHr = hrs.length ? Math.round(average(hrs)) : 0;
  const maxHr = hrs.length ? Math.max(...hrs) : 0;
  const cadences = samples.filter(s => s.cadence > 0).map(s => s.cadence);
  const avgCadence = cadences.length ? Math.round(average(cadences)) : 0;
  let elevationGain = 0;
  for (let i = 1; i < samples.length; i++) {
    const delta = samples[i].elevation - samples[i - 1].elevation;
    if (delta > 0) elevationGain += delta;
  }

  // Vueltas: se guardan si el usuario (o el auto-lap) marcó al menos una.
  const lapBoundaries = [0, ...state.lapStarts.filter(t => t > 0 && t < duration).sort((a, b) => a - b), duration];
  const laps: SessionLap[] = [];
  if (lapBoundaries.length > 2) {
    for (let i = 1; i < lapBoundaries.length; i++) {
      const startT = lapBoundaries[i - 1];
      const endT = lapBoundaries[i];
      const lapSamples = samples.filter(s => s.t > startT && s.t <= endT);
      if (!lapSamples.length) continue;
      const lapPowers = lapSamples.map(s => s.power);
      const lapHrs = lapSamples.filter(s => s.hr > 0).map(s => s.hr);
      const first = lapSamples[0];
      const last = lapSamples[lapSamples.length - 1];
      laps.push({
        index: laps.length + 1,
        startT,
        endT,
        duration: endT - startT,
        distance: Math.max(0, Math.round(last.distance - first.distance)),
        avgPower: Math.round(average(lapPowers)),
        avgHr: lapHrs.length ? Math.round(average(lapHrs)) : 0,
      });
    }
  }

  const summary: SessionRecord = {
    id: uuid(),
    date: state.startedAt,
    mode: state.mode,
    routeId: state.route?.id,
    routeName: state.route?.name,
    workoutId: state.workout?.id,
    workoutName: state.workout?.name,
    duration,
    distance: Math.round(state.distance),
    elevationGain: Math.round(elevationGain),
    avgPower,
    normalizedPower: np,
    maxPower,
    avgHr,
    maxHr,
    avgCadence,
    calories: caloriesFromPower(avgPower, duration),
    tss: trainingStressScore(np, profile.ftp, duration),
    ftp: profile.ftp,
    ...(laps.length > 1 ? { laps } : {}),
    samples,
    ghost: samples.map(s => ({ t: s.t, distance: s.distance })),
    completed,
  };

  state.finishSession(summary);
  // La sesión ya está guardada en el historial: no debe ofrecerse "reanudar".
  void clearActiveSession().catch(() => undefined);
  void useLibraryStore
    .getState()
    .addSession(summary)
    .catch(err => {
      useAppStore.getState().toast(`No se pudo guardar la sesión en el historial: ${(err as Error).message}`, 'error');
    });
  if (state.fanOn && useSettingsStore.getState().settings.fan.enabled) {
    void sendFanState(false, useSettingsStore.getState().settings.fan, { hr: state.heartRate, power: state.power });
  }
  if (state.mode === 'route' && state.route && completed && summary.ghost && summary.ghost.length > 2) {
    void useLibraryStore
      .getState()
      .saveGhost({
        routeId: state.route.id,
        sessionId: summary.id,
        duration,
        samples: summary.ghost,
        date: Date.now(),
      })
      .catch(() => undefined);
  }
  if (bleManager.isConnected('trainer')) void bleManager.sendTrainer({ mode: 'stop' });
  cancelSpeech();
  void releaseWakeLock();
  useAppStore.getState().setView('summary');
  return summary;
}

/**
 * Motor de la sesión: integra velocidad/distancia a partir de la potencia y la
 * pendiente, controla el rodillo (ERG / simulación / resistencia), gestiona los
 * bloques del entrenamiento, el fantasma, el ventilador y las alertas.
 */
export function useSessionEngine(): void {
  const refs = useRef<EngineRefs>(freshRefs());
  const active = useSessionStore(s => s.active);
  const paused = useSessionStore(s => s.paused);

  // Refs limpios al empezar una sesión nueva.
  useEffect(() => {
    if (active) {
      refs.current = freshRefs();
      powerMatch.reset();
    }
  }, [active]);

  // Wake Lock sólo mientras hay una sesión activa (con indicador en el HUD).
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const settings = useSettingsStore.getState().settings;
    const updateWakeLock = async () => {
      const ok = settings.keepScreenOn ? await requestWakeLock() : false;
      if (!cancelled) useSessionStore.getState().patchLive({ wakeLockActive: ok });
    };
    void updateWakeLock();
    const uninstall = installWakeLockReacquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void updateWakeLock();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      uninstall();
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock();
      useSessionStore.getState().patchLive({ wakeLockActive: false });
    };
  }, [active]);

  // Recuperación: guarda al pausar/reanudar y al empezar (por si se cierra).
  useEffect(() => {
    if (!active) return;
    void saveActiveSession().catch(() => undefined);
  }, [paused, active]);

  // Motor de la sesión: corre mientras haya una sesión activa, aunque el
  // usuario cambie de vista (el hook vive en <App />, no en la vista de sesión).
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const r = refs.current;
      const now = performance.now();
      const rawDt = (now - r.lastTs) / 1000;
      r.lastTs = now;

      const state = useSessionStore.getState();
      if (!state.active || state.finished) return;

      const sensors = useSensorStore.getState();
      const settings = useSettingsStore.getState().settings;
      const profile = useProfileStore.getState().profile;
      const trainerConnected = sensors.statuses.trainer.connected;

      if (state.paused) {
        if (r.lastControlMode !== null && trainerConnected) {
          void bleManager.sendTrainer({ mode: 'pause' });
          r.lastControlMode = null;
        }
        return;
      }

      // Un hueco grande significa que el navegador/sistema estuvo suspendido:
      // no inventamos distancia ni tiempo para ese periodo.
      if (rawDt > 2) {
        if (!r.gapWarned) {
          r.gapWarned = true;
          useAppStore
            .getState()
            .toast('Se detectó una pausa del navegador; ese tiempo no se ha contado en la sesión.', 'info');
        }
        return;
      }
      const dt = clamp(rawDt, 0, 1);

      const elapsed = state.elapsed + dt;

      /* ---------------- Potencia / cadencia / pulso ---------------- */
      const trainerMetrics = sensors.trainerMetrics;
      const externalPower = sensors.externalPower;
      const samePowerDevice =
        trainerConnected &&
        externalPower !== null &&
        !!sensors.statuses.trainer.name &&
        !!sensors.statuses.power.name &&
        sensors.statuses.trainer.name.toLowerCase() === sensors.statuses.power.name.toLowerCase();
      // PowerMatch necesita una fuente independiente; el CPS del propio rodillo
      // crearía un bucle de realimentación.
      const externalForMatch = samePowerDevice ? null : externalPower;
      const cadence = sensors.externalCadence ?? trainerMetrics.cadence;
      const heartRate = sensors.heartRate;
      const hasPowerSource = externalPower !== null || trainerConnected;
      let power = externalPower ?? trainerMetrics.power;
      let simulatedPower = false;
      if (!hasPowerSource) {
        power = state.controlMode === 'erg' ? state.targetPower : Math.max(80, Math.round(state.targetPower * 0.6));
        simulatedPower = true;
      }

      // Suavizado configurable de la potencia mostrada (no afecta a la física,
      // a NP ni a las muestras guardadas).
      const smoothingSec = Math.max(0, settings.powerSmoothingSec ?? 3);
      r.powerBuffer.push({ t: now, p: power });
      const cutoff = now - smoothingSec * 1000;
      while (r.powerBuffer.length && r.powerBuffer[0].t < cutoff) r.powerBuffer.shift();
      const smoothedPower =
        smoothingSec <= 0
          ? Math.round(power)
          : Math.round(r.powerBuffer.reduce((acc, item) => acc + item.p, 0) / r.powerBuffer.length);

      /* ---------------- Pendiente ---------------- */
      let routeGrade: number | null = null;
      let position: ReturnType<typeof positionAtDistance> | null = null;
      if (state.route) {
        position = positionAtDistance(state.route, state.distance);
        // Ventana de 100 m y límite prudente: evita picos de GPS que harían
        // insostenible la resistencia del rodillo.
        routeGrade = clamp(gradeInWindow(state.route, state.distance, 100), -20, 25);
      }
      const gears = buildGears(settings.gears);
      const gearOffset = gearGradeOffset(state.gearDevelopment, referenceDevelopment(gears));
      // La velocidad mostrada usa la pendiente real; la marcha sólo añade
      // resistencia al rodillo en simulación (ver splitGrades).
      const { terrainGrade, trainerGrade } = splitGrades({
        routeGrade,
        controlMode: state.controlMode,
        resistance: state.resistance,
        manualGrade: state.manualGrade,
        gearOffset,
      });

      /* ---------------- Velocidad y distancia ---------------- */
      const totalMass = profile.weightKg + profile.bikeWeightKg;
      // Inercia real: al dejar de pedalear en bajada se rueda (freewheeling)
      // en vez de caer a 0, y en llano/subida la bici se va frenando.
      const smoothedSpeed = integrateSpeed(state.speed, power, terrainGrade, dt, {
        totalMassKg: totalMass,
        cda: PHYSICS.defaultCdA,
        crr: PHYSICS.defaultCrr,
      });
      let distance = state.distance + (smoothedSpeed / 3.6) * dt;
      if (state.route && distance > state.route.distance) distance = state.route.distance;

      /* ---------------- Entrenamiento estructurado ---------------- */
      const workoutTime = elapsed + state.workoutAdvance;
      const stepInfo = state.workout ? stepAtTime(state.workout, workoutTime) : null;
      let stepPatch: Partial<typeof state> = {};
      let freeJustStarted = false;
      if (state.workout) {
        if (!stepInfo) {
          finalizeSession(true);
          return;
        }
        const stepKey = `${stepInfo.step.blockIndex}:${stepInfo.step.startSec}`;
        if (r.lastStepKey !== stepKey) {
          r.lastStepKey = stepKey;
          r.lastBeepSecond = -1;
          r.announced30 = false;
          const target = blockTargetWatts(stepInfo.step.block, profile.ftp);
          const label = stepInfo.step.block.label ?? BLOCK_NAMES[stepInfo.step.block.type] ?? 'Bloque';
          const freeNow = !!stepInfo.step.block.freeEffort;
          if (r.freeEffort && !freeNow && r.savedControlMode) {
            stepPatch.controlMode = r.savedControlMode;
            r.savedControlMode = null;
          }
          if (!r.freeEffort && freeNow) {
            r.savedControlMode = state.controlMode;
            stepPatch.controlMode = 'sim';
            stepPatch.manualGrade = 0;
            freeJustStarted = true;
          }
          r.freeEffort = freeNow;
          stepPatch = {
            ...stepPatch,
            currentStepIndex: stepInfo.step.blockIndex,
            stepTarget: target,
            stepLabel: label,
            stepCadence: stepInfo.step.block.cadence ?? null,
            targetPower: Math.max(0, target),
          };
          if (freeNow) {
            speak(
              settings.voiceLanguage === 'es'
                ? 'Esfuerzo libre. ERG desactivado. Da todo lo que puedas.'
                : 'Free effort. ERG off. Go as hard as you can.',
              settings.voiceLanguage,
              settings.voiceEnabled,
            );
          } else {
            announceBlock(
              label,
              target,
              stepInfo.step.block.duration,
              stepInfo.step.block.cadence,
              settings.voiceLanguage,
              settings.voiceEnabled,
              stepInfo.step.block.type,
            );
          }
        }
        const remaining = Math.max(0, stepInfo.step.endSec - workoutTime);
        const second = Math.ceil(remaining);
        if (remaining <= 3.2 && second >= 1 && second !== r.lastBeepSecond) {
          r.lastBeepSecond = second;
          if (settings.soundEnabled) countdownBeep(second);
        }
        if (remaining <= 30 && remaining > 5 && !r.announced30 && stepInfo.step.block.duration > 60) {
          r.announced30 = true;
          speak(
            settings.voiceLanguage === 'es' ? 'Quedan 30 segundos.' : 'Thirty seconds left.',
            settings.voiceLanguage,
            settings.voiceEnabled,
          );
        }
        stepPatch.stepElapsed = Math.round(workoutTime - stepInfo.step.startSec);
        stepPatch.stepRemaining = Math.round(remaining);

        // Rampas importadas (ZWO/ERG/MRC): el objetivo se interpola dentro del bloque.
        if (stepInfo.step.block.targetEndValue !== undefined) {
          const fraction =
            (workoutTime - stepInfo.step.startSec) / Math.max(1, stepInfo.step.endSec - stepInfo.step.startSec);
          const live = blockTargetAt(stepInfo.step.block, profile.ftp, fraction);
          const current = stepPatch.targetPower ?? state.targetPower;
          if (Math.abs(live - current) >= 1) {
            stepPatch.targetPower = Math.max(0, live);
            stepPatch.stepTarget = Math.max(0, live);
          }
        }
      }

      /* ---------------- Control del rodillo ---------------- */
      if (trainerConnected && freeJustStarted) {
        // Al entrar en un bloque de esfuerzo libre salimos de ERG de inmediato.
        void bleManager.sendTrainer({
          mode: 'sim',
          grade: 0,
          windSpeed: 0,
          rollingResistance: PHYSICS.defaultCrr,
          windResistance: PHYSICS.defaultCdA,
        });
        r.lastControlMode = 'sim';
        r.lastSimGrade = 0;
        r.lastSimAt = now;
      } else if (trainerConnected) {
        const modeChanged = r.lastControlMode !== state.controlMode;
        const gearChanged = r.lastGearIndex !== state.gearIndex;
        if (state.controlMode === 'erg') {
          const adjusted = powerMatch.updateErg(state.targetPower, trainerMetrics.power, externalForMatch, now);
          if (modeChanged || Math.abs(adjusted - r.lastErgValue) >= 3 || now - r.lastErgAt > 2500) {
            r.lastErgAt = now;
            r.lastErgValue = adjusted;
            void bleManager.sendTrainer({ mode: 'erg', targetPower: adjusted });
          }
        } else if (state.controlMode === 'sim') {
          const sentGrade = powerMatch.updateSimulation(trainerGrade, trainerMetrics.power, externalForMatch, now);
          if (modeChanged || gearChanged || Math.abs(sentGrade - r.lastSimGrade) >= 0.3 || now - r.lastSimAt > 3000) {
            r.lastSimAt = now;
            r.lastSimGrade = sentGrade;
            void bleManager.sendTrainer({
              mode: 'sim',
              grade: sentGrade,
              windSpeed: 0,
              rollingResistance: PHYSICS.defaultCrr,
              windResistance: PHYSICS.defaultCdA,
            });
          }
        } else {
          if (modeChanged || Math.abs(state.resistance - r.lastResValue) >= 2 || now - r.lastResAt > 3000) {
            r.lastResAt = now;
            r.lastResValue = state.resistance;
            void bleManager.sendTrainer({ mode: 'resistance', resistance: state.resistance });
          }
        }
        if (modeChanged) {
          r.lastErgAt = 0;
          r.lastSimAt = 0;
          r.lastResAt = 0;
        }
      }
      r.lastControlMode = state.controlMode;
      r.lastGearIndex = state.gearIndex;
      useSensorStore.getState().setPowerMatch(powerMatch.adjustments);

      /* ---------------- Fantasma ---------------- */
      let ghostTime = state.ghostTime;
      let ghostDistance = state.ghostDistance;
      let ghostDelta: number | null = state.ghostDelta;
      if (state.ghost && state.ghost.samples.length) {
        ghostTime = ghostTimeAtDistance(state.ghost.samples, distance);
        ghostDistance = ghostDistanceAtTime(state.ghost.samples, elapsed);
        ghostDelta = Math.round((elapsed - ghostTime) * 10) / 10;
      }

      /* ---------------- Vista previa de ruta ---------------- */
      let preview = state.preview;
      if (state.route && now - r.lastPreviewAt > 1000) {
        r.lastPreviewAt = now;
        const remaining = Math.max(0, state.route.distance - distance);
        preview = {
          currentGrade: Math.round(gradeInWindow(state.route, distance, 100) * 10) / 10,
          nextGrade:
            Math.round(gradeInWindow(state.route, Math.min(distance + 250, state.route.distance), 250) * 10) / 10,
          windowMeters: Math.min(1000, remaining),
          remaining,
          elevationRemaining: Math.round(remainingElevationGain(state.route, distance)),
          etaSec: estimateRemainingTime(state.route, distance, smoothedSpeed > 1 ? smoothedSpeed : 20),
        };
      }

      /* ---------------- Ventilador ---------------- */
      const fan = settings.fan;
      const controlFan = (on: boolean) => {
        void sendFanState(on, fan, { hr: heartRate, power }).then(result => {
          const failed =
            (!result.webhookAttempted && !result.bleAttempted) ||
            (result.webhookAttempted && !result.webhookOk) ||
            (result.bleAttempted && !result.bleOk);
          if (failed && !r.fanErrorShown) {
            r.fanErrorShown = true;
            useAppStore
              .getState()
              .toast('No se pudo controlar el ventilador. Revisa el webhook o el dispositivo BLE.', 'warning');
          }
        });
      };
      if (fan.enabled) {
        const above = shouldTriggerFan({
          hr: heartRate,
          power,
          hrThreshold: fan.hrThreshold,
          powerThreshold: fan.powerThreshold,
        });
        if (above) {
          r.fanAboveSince = null;
          if (!state.fanOn) {
            useSessionStore.getState().setFanOn(true);
            controlFan(true);
          }
        } else {
          if (r.fanAboveSince === null) r.fanAboveSince = now;
          if (state.fanOn && now - r.fanAboveSince > fan.offDelaySec * 1000) {
            useSessionStore.getState().setFanOn(false);
            controlFan(false);
          }
        }
      }

      /* ---------------- Muestras (1 Hz) ---------------- */
      const wholeSecond = Math.floor(elapsed);
      if (wholeSecond > r.lastSampleSecond) {
        r.lastSampleSecond = wholeSecond;
        const sample: TelemetrySample = {
          t: wholeSecond,
          power: Math.round(power),
          hr: Math.round(heartRate),
          cadence: Math.round(cadence),
          speed: Math.round(smoothedSpeed * 10) / 10,
          distance: Math.round(distance),
          grade: Math.round(terrainGrade * 10) / 10,
          elevation: position?.ele ?? 0,
        };
        useSessionStore.getState().addSample(sample);
      }

      /* ---------------- Auto-lap ---------------- */
      if (settings.autoLapEverySec > 0 && elapsed >= state.lap * settings.autoLapEverySec) {
        useSessionStore.getState().markLap();
      }

      // Autoguardado de recuperación cada 30 s (sobrevive a recargas/cierres).
      if (wholeSecond > 0 && wholeSecond % 30 === 0 && wholeSecond !== r.lastSaveSecond) {
        r.lastSaveSecond = wholeSecond;
        void saveActiveSession().catch(() => undefined);
      }

      useSessionStore.getState().patchLive({
        elapsed,
        distance,
        speed: smoothedSpeed,
        power: Math.round(power),
        smoothedPower,
        cadence: Math.round(cadence),
        heartRate: Math.round(heartRate),
        grade: Math.round(terrainGrade * 10) / 10,
        routeGrade: Math.round((routeGrade ?? 0) * 10) / 10,
        routePosition: position,
        preview,
        simulatedPower,
        ghostTime,
        ghostDistance,
        ghostDelta,
        ...stepPatch,
      });

      // La finalización por ruta se hace aquí (no en un timer aparte) para que
      // siga funcionando con la pestaña en segundo plano.
      if (state.route && distance >= state.route.distance - 0.5) {
        finalizeSession(true);
      }
    };

    let worker: Worker | null = null;
    let fallback: number | null = null;
    const startFallback = () => {
      if (fallback === null) fallback = window.setInterval(tick, 250);
    };
    try {
      worker = new Worker(new URL('../workers/sessionTimer.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === 'tick') tick();
      };
      worker.onerror = () => {
        worker?.terminate();
        worker = null;
        startFallback();
      };
      worker.postMessage({ type: 'start', intervalMs: 250 });
    } catch {
      // Navegadores sin workers: temporizador normal.
      startFallback();
    }

    // Al ocultar/cerrar la pestaña se guarda el estado más reciente.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void saveActiveSession().catch(() => undefined);
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);

    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      if (worker) {
        worker.postMessage({ type: 'stop' });
        worker.terminate();
      }
      if (fallback !== null) window.clearInterval(fallback);
    };
  }, [active]);
}

/** Inicia una sesión desde cualquier vista (con audio desbloqueado por el gesto). */
export function launchSession(args: {
  mode: 'route' | 'workout' | 'free';
  routeId?: string;
  workoutId?: string;
}): boolean {
  const library = useLibraryStore.getState();
  const route = args.routeId ? library.routes.find(r => r.id === args.routeId) : undefined;
  const workout = args.workoutId ? library.workouts.find(w => w.id === args.workoutId) : undefined;
  if (args.mode === 'route' && !route) return false;
  if (args.mode === 'workout' && !workout) return false;
  ensureAudio();
  // El peso del perfil alimenta la física: sin configurarlo la velocidad
  // simulada se aleja de la realidad (sobre todo en bajadas y con ciclistas
  // pesados). No cambiamos el perfil por defecto global; avisamos una vez.
  if (!useProfileStore.getState().profile.configuredAt) {
    useAppStore
      .getState()
      .toast('Configura tu peso y FTP en Perfil para que la velocidad y el esfuerzo simulados sean realistas.', 'info');
  }
  const ghost = route ? library.ghostForRoute(route.id) : undefined;
  useSessionStore.getState().startSession({ mode: args.mode, route, workout, ghost });
  useAppStore.getState().setView('session');
  return true;
}
