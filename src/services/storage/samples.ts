import type { TelemetrySample } from '@/types';

/**
 * Empaquetado columnar de la telemetría para IndexedDB.
 *
 * Cada muestra guardada como objeto JSON ocupa ~60-80 bytes; en arrays
 * tipados por columna son ~18 bytes (y el navegador los guarda de forma
 * nativa). El formato es versionado y `unpackSamples` acepta también el
 * formato antiguo (array de objetos), así que no hace falta migrar los datos
 * existentes: se re-empaquetan la próxima vez que se escriben.
 */
export interface PackedSamples {
  format: 'packed-v1';
  count: number;
  /** Segundos desde el inicio. */
  t: Uint32Array;
  power: Uint16Array;
  hr: Uint8Array;
  cadence: Uint8Array;
  /** km/h × 10. */
  speed: Uint16Array;
  /** Metros. */
  distance: Uint32Array;
  /** Pendiente % × 10. */
  grade: Int16Array;
  /** Elevación en metros enteros. */
  elevation: Int16Array;
}

export type StoredSamples = PackedSamples | TelemetrySample[];

const clampInt = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(Number.isFinite(value) ? value : 0)));

export function isPackedSamples(value: unknown): value is PackedSamples {
  return (
    !!value && typeof value === 'object' && !Array.isArray(value) && (value as PackedSamples).format === 'packed-v1'
  );
}

export function packSamples(samples: TelemetrySample[]): PackedSamples {
  const count = samples.length;
  const packed: PackedSamples = {
    format: 'packed-v1',
    count,
    t: new Uint32Array(count),
    power: new Uint16Array(count),
    hr: new Uint8Array(count),
    cadence: new Uint8Array(count),
    speed: new Uint16Array(count),
    distance: new Uint32Array(count),
    grade: new Int16Array(count),
    elevation: new Int16Array(count),
  };
  for (let i = 0; i < count; i++) {
    const sample = samples[i];
    packed.t[i] = clampInt(sample.t, 0, 0xffffffff);
    packed.power[i] = clampInt(sample.power, 0, 0xffff);
    packed.hr[i] = clampInt(sample.hr, 0, 0xff);
    packed.cadence[i] = clampInt(sample.cadence, 0, 0xff);
    packed.speed[i] = clampInt(sample.speed * 10, 0, 0xffff);
    packed.distance[i] = clampInt(sample.distance, 0, 0xffffffff);
    packed.grade[i] = clampInt(sample.grade * 10, -0x8000, 0x7fff);
    packed.elevation[i] = clampInt(sample.elevation, -0x8000, 0x7fff);
  }
  return packed;
}

export function unpackSamples(value: StoredSamples | null | undefined): TelemetrySample[] {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  const out: TelemetrySample[] = new Array(value.count);
  for (let i = 0; i < value.count; i++) {
    out[i] = {
      t: value.t[i],
      power: value.power[i],
      hr: value.hr[i],
      cadence: value.cadence[i],
      speed: value.speed[i] / 10,
      distance: value.distance[i],
      grade: value.grade[i] / 10,
      elevation: value.elevation[i],
    };
  }
  return out;
}
