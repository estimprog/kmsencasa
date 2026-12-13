import { describe, expect, it } from 'vitest';
import {
  estimateRouteDuration,
  gearGradeOffset,
  integrateSpeed,
  powerForSpeed,
  resistanceToGrade,
  shouldTriggerFan,
  speedForPower,
  splitGrades,
} from './physics';

const rider = { totalMassKg: 80 };

describe('physics', () => {
  it('no requiere potencia a velocidad cero', () => {
    expect(powerForSpeed(0, 5, rider)).toBe(0);
  });

  it('la velocidad crece con la potencia y decrece con la pendiente', () => {
    const flat = speedForPower(200, 0, rider);
    expect(speedForPower(250, 0, rider)).toBeGreaterThan(flat);
    expect(speedForPower(200, 5, rider)).toBeLessThan(flat);
  });

  it('sin pedaleo no avanza en subida y rueda en bajada', () => {
    expect(speedForPower(0, 5, rider)).toBe(0);
    expect(speedForPower(0, -5, rider)).toBeGreaterThan(15);
  });

  it('integra inercia: la bajada acelera y la subida frena', () => {
    expect(integrateSpeed(20, 0, -6, 2, rider)).toBeGreaterThan(20);
    expect(integrateSpeed(15, 0, 6, 2, rider)).toBeLessThan(15);
    expect(integrateSpeed(0, 0, 0, 0, rider)).toBe(0);
  });

  it('converge al equilibrio de potencia', () => {
    const equilibrium = speedForPower(200, 4, rider);
    expect(Math.abs(integrateSpeed(equilibrium, 200, 4, 5, rider) - equilibrium)).toBeLessThan(0.5);
  });

  it('las marchas sólo afectan a la pendiente enviada al rodillo en simulación', () => {
    const offset = gearGradeOffset(9.57, 5.31);
    const sim = splitGrades({ routeGrade: 4, controlMode: 'sim', resistance: 30, manualGrade: 0, gearOffset: offset });
    const erg = splitGrades({
      routeGrade: null,
      controlMode: 'erg',
      resistance: 30,
      manualGrade: 5,
      gearOffset: offset,
    });
    expect(sim.terrainGrade).toBe(4);
    expect(sim.trainerGrade).toBeGreaterThan(sim.terrainGrade);
    expect(erg.terrainGrade).toBe(erg.trainerGrade);
  });

  it('convierte resistencia manual a pendiente equivalente', () => {
    expect(resistanceToGrade(0)).toBeLessThan(resistanceToGrade(100));
  });

  it('estima la duración de una ruta con pendiente', () => {
    const points = Array.from({ length: 50 }, (_, i) => ({ distance: i * 100, grade: i % 10 }));
    expect(estimateRouteDuration(points, 200, 80)).toBeGreaterThan(0);
  });

  it('el ventilador dispara por pulso o potencia', () => {
    expect(shouldTriggerFan({ hr: 150, power: 100, hrThreshold: 145, powerThreshold: 300 })).toBe(true);
    expect(shouldTriggerFan({ hr: 120, power: 320, hrThreshold: 145, powerThreshold: 300 })).toBe(true);
    expect(shouldTriggerFan({ hr: 120, power: 100, hrThreshold: 145, powerThreshold: 300 })).toBe(false);
  });
});
