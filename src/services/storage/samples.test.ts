import { describe, expect, it } from 'vitest';
import { packSamples, unpackSamples } from './samples';
import type { TelemetrySample } from '@/types';

const samples: TelemetrySample[] = Array.from({ length: 500 }, (_, i) => ({
  t: i,
  power: (i * 37) % 400,
  hr: 120 + (i % 40),
  cadence: 80 + (i % 20),
  speed: 20 + (i % 15) + (i % 10) / 10,
  distance: i * 8.3,
  grade: -5 + (i % 100) / 10,
  elevation: 300 + (i % 200) - 50,
}));

describe('empaquetado de telemetría', () => {
  it('hace roundtrip con precisión de almacenamiento', () => {
    const unpacked = unpackSamples(packSamples(samples));
    expect(unpacked).toHaveLength(samples.length);
    for (let i = 0; i < samples.length; i++) {
      expect(unpacked[i].t).toBe(samples[i].t);
      expect(unpacked[i].power).toBe(samples[i].power);
      expect(unpacked[i].hr).toBe(samples[i].hr);
      expect(unpacked[i].cadence).toBe(samples[i].cadence);
      expect(unpacked[i].speed).toBeCloseTo(samples[i].speed, 1);
      expect(unpacked[i].grade).toBeCloseTo(samples[i].grade, 1);
      expect(unpacked[i].elevation).toBe(Math.round(samples[i].elevation));
    }
  });

  it('ocupa mucho menos que el JSON equivalente', () => {
    const packed = packSamples(samples);
    const bytes = Object.values(packed)
      .filter(value => ArrayBuffer.isView(value))
      .reduce((total, view) => total + (view as Uint8Array).byteLength, 0);
    const jsonBytes = JSON.stringify(samples).length;
    expect(bytes).toBeLessThan(jsonBytes / 3);
  });

  it('acepta el formato antiguo (array de objetos)', () => {
    expect(unpackSamples(samples)).toBe(samples);
    expect(unpackSamples(undefined)).toEqual([]);
  });

  it('acota valores fuera de rango y vacíos', () => {
    const extreme: TelemetrySample = {
      t: 1e12,
      power: -50,
      hr: 400,
      cadence: -1,
      speed: 1e6,
      distance: -3,
      grade: 999,
      elevation: -40000,
    };
    const [out] = unpackSamples(packSamples([extreme]));
    expect(out.power).toBe(0);
    expect(out.hr).toBe(255);
    expect(out.cadence).toBe(0);
    // 999 % × 10 cabe en Int16; el recorte real empieza por encima de 3276.7 %.
    expect(out.grade).toBe(999);
    expect(unpackSamples(packSamples([{ ...extreme, grade: 4000 }]))[0].grade).toBe(3276.7);
    expect(out.elevation).toBe(-32768);
  });

  it('empaqueta listas vacías', () => {
    const packed = packSamples([]);
    expect(packed.count).toBe(0);
    expect(unpackSamples(packed)).toEqual([]);
  });
});
