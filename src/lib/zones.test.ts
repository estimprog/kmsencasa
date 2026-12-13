import { describe, expect, it } from 'vitest';
import { hrZones, powerZones, timeInPowerZones, zoneForHr, zoneForPower } from './zones';

describe('zones', () => {
  it('genera 7 zonas de potencia contiguas', () => {
    const zones = powerZones(200);
    expect(zones).toHaveLength(7);
    expect(zones[0].max).toBe(110);
    expect(zones[1].min).toBe(111);
    expect(zoneForPower(200, 0).zone).toBe(1);
    expect(zoneForPower(200, 160).zone).toBe(3);
    expect(zoneForPower(200, 9999).zone).toBe(7);
  });

  it('calcula zonas de pulso por Karvonen', () => {
    const zones = hrZones(190, 50);
    expect(zones).toHaveLength(5);
    expect(zones[0].min).toBe(120);
    expect(zones[4].max).toBeLessThanOrEqual(190);
    expect(zoneForHr(190, 50, 0).zone).toBe(1);
    expect(zoneForHr(190, 50, 185).zone).toBe(5);
  });

  it('reparte el tiempo en zonas por muestras', () => {
    const samples = [
      { t: 0, power: 100 },
      { t: 10, power: 100 },
      { t: 20, power: 400 },
    ];
    const distribution = timeInPowerZones(200, samples);
    expect(distribution.reduce((a, z) => a + z.seconds, 0)).toBe(20);
    expect(distribution[0].seconds).toBe(10);
    expect(distribution[6].seconds).toBe(10);
  });
});
