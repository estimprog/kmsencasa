import { describe, expect, it } from 'vitest';
import { parseHeartRate } from './hr';

describe('heart rate', () => {
  it('lee bpm de 8 bits', () => {
    const view = new DataView(new Uint8Array([0x00, 150]).buffer);
    expect(parseHeartRate(view)).toEqual({ bpm: 150 });
  });

  it('lee bpm de 16 bits y energía', () => {
    const buffer = new ArrayBuffer(5);
    const view = new DataView(buffer);
    view.setUint8(0, 0x09); // uint16 + energy expended
    view.setUint16(1, 300, true);
    view.setUint16(3, 42, true);
    expect(parseHeartRate(view)).toEqual({ bpm: 300, energyExpended: 42 });
  });

  it('informa del contacto cuando el sensor lo soporta', () => {
    const view = new DataView(new Uint8Array([0x06, 120]).buffer);
    expect(parseHeartRate(view).contactDetected).toBe(true);
    const noContact = new DataView(new Uint8Array([0x04, 120]).buffer);
    expect(parseHeartRate(noContact).contactDetected).toBe(false);
  });
});
