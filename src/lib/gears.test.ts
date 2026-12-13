import { describe, expect, it } from 'vitest';
import { buildGears, gearAtIndex, gearLabel, nextGear, referenceDevelopment, speedFromCadence } from './gears';

const config = { count: 24, chainring: 50, smallestCog: 11, largestCog: 34, wheelCircumference: 2.105 };

describe('gears', () => {
  it('construye la cassette de blanda a dura', () => {
    const gears = buildGears(config);
    expect(gears).toHaveLength(24);
    expect(gears[0].development).toBeLessThan(gears[23].development);
    for (let i = 1; i < gears.length; i++) expect(gears[i].ratio).toBeGreaterThan(gears[i - 1].ratio);
  });

  it('tolera configuraciones invertidas', () => {
    const gears = buildGears({ ...config, smallestCog: 34, largestCog: 11 });
    expect(gears[0].development).toBeLessThan(gears[gears.length - 1].development);
  });

  it('indexa con clamp y calcula referencia', () => {
    const gears = buildGears(config);
    expect(gearAtIndex(gears, 0).index).toBe(1);
    expect(gearAtIndex(gears, 999).index).toBe(24);
    expect(referenceDevelopment(gears)).toBeGreaterThan(0);
    expect(nextGear(1, 24, -1)).toBe(1);
    expect(nextGear(1, 24, 1)).toBe(2);
  });

  it('deriva velocidad de cadencia y desarrollo', () => {
    expect(speedFromCadence(90, 5)).toBeCloseTo(27, 5);
    expect(speedFromCadence(0, 5)).toBe(0);
  });

  it('etiqueta la marcha', () => {
    const gears = buildGears(config);
    expect(gearLabel(gears[0], config)).toMatch(/50×/);
  });
});
