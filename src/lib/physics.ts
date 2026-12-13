import { PHYSICS } from '@/config/app';
import { clamp } from './utils';

export interface PhysicsInput {
  totalMassKg: number;
  cda?: number;
  crr?: number;
  airDensity?: number;
}

/**
 * Potencia mecánica necesaria para rodar a una velocidad dada.
 * P = v · (m·g·(sen θ + Crr·cos θ) + ½·ρ·CdA·v²)
 */
export function powerForSpeed(speedMs: number, gradePct: number, input: PhysicsInput): number {
  if (speedMs <= 0) return 0;
  const { totalMassKg, cda = PHYSICS.defaultCdA, crr = PHYSICS.defaultCrr, airDensity = PHYSICS.airDensity } = input;
  const theta = Math.atan(gradePct / 100);
  const gravityForce = totalMassKg * PHYSICS.gravity * (Math.sin(theta) + crr * Math.cos(theta));
  const aeroForce = 0.5 * airDensity * cda * speedMs * speedMs;
  return speedMs * (gravityForce + aeroForce);
}

/**
 * Resuelve la velocidad (km/h) para una potencia dada mediante bisección.
 * Función monótona en v, así que la bisección converge rápido y es estable.
 *
 * Sin pedaleo (P <= 0) en llano o subida la velocidad es 0; en bajada se
 * resuelve P = 0, que es la velocidad terminal de freewheeling (la gravedad
 * tira y el aire frena).
 */
export function speedForPower(powerWatts: number, gradePct: number, input: PhysicsInput): number {
  if (powerWatts <= 0 && gradePct >= 0) return 0;
  let lo = 0;
  let hi = PHYSICS.maxSpeedKmh / 3.6;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    const p = powerForSpeed(mid, gradePct, input);
    if (p < powerWatts) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 3.6;
}

/**
 * Integra la velocidad con inercia durante dt segundos.
 *
 * A diferencia de saltar directamente a la velocidad de equilibrio, conserva
 * el momento: al dejar de pedalear en bajada la gravedad sigue acelerando
 * (freewheeling), en llano/subida la bici se frena por arrastre y, al
 * pedalear, la velocidad converge al equilibrio de potencia sin escalones.
 */
export function integrateSpeed(
  currentKmh: number,
  powerWatts: number,
  gradePct: number,
  dt: number,
  input: PhysicsInput,
): number {
  if (dt <= 0) return Math.max(0, Math.min(currentKmh, PHYSICS.maxSpeedKmh));
  const { totalMassKg, cda = PHYSICS.defaultCdA, crr = PHYSICS.defaultCrr, airDensity = PHYSICS.airDensity } = input;
  const theta = Math.atan(gradePct / 100);
  const gravityForce = totalMassKg * PHYSICS.gravity * (Math.sin(theta) + crr * Math.cos(theta));
  // Inercia rotacional de ruedas y transmisión: ~5 % extra de masa.
  const effectiveMass = totalMassKg * 1.05;
  const steps = Math.max(1, Math.ceil(dt / 0.1));
  const h = dt / steps;
  let v = Math.max(0, currentKmh / 3.6);
  for (let i = 0; i < steps; i++) {
    // A v muy baja se limita la fuerza para no dar aceleraciones absurdas.
    const pedalForce = powerWatts > 0 ? powerWatts / Math.max(v, 1.5) : 0;
    const dragForce = gravityForce + 0.5 * airDensity * cda * v * v;
    const acceleration = (pedalForce - dragForce) / effectiveMass;
    v = Math.max(0, v + acceleration * h);
  }
  return Math.min(v * 3.6, PHYSICS.maxSpeedKmh);
}

/** Convierte un nivel de resistencia manual (0-100%) en pendiente equivalente. */
export function resistanceToGrade(level: number): number {
  return clamp(-2 + (level / 100) * 12, -5, 15);
}

/** Convierte una pendiente en un nivel de resistencia aproximado (0-100%). */
export function gradeToResistance(gradePct: number): number {
  return Math.round(clamp(((gradePct + 2) / 12) * 100, 0, 100));
}

/**
 * Ajuste de pendiente por desarrollo de marcha.
 * Una marcha más dura (mayor desarrollo) añade resistencia efectiva; una más
 * blanda la reduce. Es el equivalente simplificado del "virtual shifting" y
 * sólo debe aplicarse a la resistencia enviada al rodillo, nunca a la
 * velocidad mostrada: a igual potencia, la velocidad de equilibrio no depende
 * de la marcha (la marcha cambia la cadencia).
 */
export function gearGradeOffset(development: number, referenceDevelopment: number): number {
  return clamp((development - referenceDevelopment) * 1.0, -6, 6);
}

export type GradeMode = 'erg' | 'sim' | 'resistance';

export interface GradeSplit {
  /** Pendiente real del terreno: la que se muestra y alimenta la velocidad. */
  terrainGrade: number;
  /** Pendiente enviada al rodillo en simulación (terreno + marcha). */
  trainerGrade: number;
}

/**
 * Separa la pendiente que se muestra de la que se envía al rodillo.
 * Las marchas virtuales sólo añaden resistencia en simulación; en ERG el
 * rodillo mantiene vatios y en resistencia aplica un nivel fijo, así que ahí
 * el offset de marcha no debe cambiar ni la sensación ni el número.
 */
export function splitGrades(params: {
  routeGrade: number | null;
  controlMode: GradeMode;
  resistance: number;
  manualGrade: number;
  gearOffset: number;
}): GradeSplit {
  const { routeGrade, controlMode, resistance, manualGrade, gearOffset } = params;
  const base =
    routeGrade !== null
      ? routeGrade
      : controlMode === 'resistance'
        ? resistanceToGrade(resistance)
        : controlMode === 'sim'
          ? manualGrade
          : 0; // ERG sin ruta: velocidad en llano, sin terreno simulado.
  const terrainGrade = clamp(base, -20, 25);
  const trainerGrade = controlMode === 'sim' ? clamp(terrainGrade + gearOffset, -15, 25) : terrainGrade;
  return { terrainGrade, trainerGrade };
}

/** Ajuste de resistencia del ventilador: devuelve true si se supera el umbral. */
export function shouldTriggerFan(params: {
  hr: number;
  power: number;
  hrThreshold: number;
  powerThreshold: number;
}): boolean {
  return params.hr >= params.hrThreshold || params.power >= params.powerThreshold;
}

/** Vatios/kg. */
export function wPerKg(watts: number, weightKg: number): number {
  return weightKg > 0 ? watts / weightKg : 0;
}

/**
 * Estima el tiempo de una ruta con la misma física de la app: para cada tramo
 * calcula la velocidad que se sostendría a una potencia dada y su pendiente.
 * Se muestrea la ruta para mantenerlo barato aunque tenga miles de puntos.
 */
export function estimateRouteDuration(
  points: Array<{ distance: number; grade: number }>,
  powerWatts: number,
  totalMassKg: number,
): number {
  if (points.length < 2 || powerWatts <= 0) return 0;
  const mass = Math.max(40, totalMassKg);
  const step = Math.max(1, Math.ceil(points.length / 300));
  let seconds = 0;
  let previous = points[0];
  for (let i = step; i < points.length; i += step) {
    const current = points[i];
    const segment = current.distance - previous.distance;
    if (segment > 0) {
      const grade = (previous.grade + current.grade) / 2;
      const speedKmh = Math.max(1, speedForPower(powerWatts, grade, { totalMassKg: mass }));
      seconds += segment / (speedKmh / 3.6);
    }
    previous = current;
  }
  const last = points[points.length - 1];
  if (previous.distance < last.distance) {
    const segment = last.distance - previous.distance;
    const grade = (previous.grade + last.grade) / 2;
    const speedKmh = Math.max(1, speedForPower(powerWatts, grade, { totalMassKg: mass }));
    seconds += segment / (speedKmh / 3.6);
  }
  return seconds;
}
