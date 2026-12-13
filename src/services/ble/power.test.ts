import { beforeEach, describe, expect, it } from 'vitest';
import { parseCsc, parseCyclingPower, resetCscCadence, resetPowerCadence } from './power';

function cyclingPower(revs: number, time: number, power = 150): DataView {
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  view.setUint16(0, 0x0020, true); // crank revolution data
  view.setInt16(2, power, true);
  view.setUint16(4, revs, true);
  view.setUint16(6, time, true); // 1/1024 s
  return view;
}

function csc(wheelRevs: number, wheelTime: number, crankRevs: number, crankTime: number): DataView {
  const buffer = new ArrayBuffer(11);
  const view = new DataView(buffer);
  view.setUint8(0, 0x03); // wheel + crank
  view.setUint32(1, wheelRevs, true);
  view.setUint16(5, wheelTime, true);
  view.setUint16(7, crankRevs, true);
  view.setUint16(9, crankTime, true);
  return view;
}

describe('power/csc', () => {
  beforeEach(() => {
    resetPowerCadence();
    resetCscCadence();
  });

  it('decodifica potencia y calcula cadencia por vueltas', () => {
    expect(parseCyclingPower(cyclingPower(0, 0))).toEqual({ power: 150, cadence: undefined });
    const second = parseCyclingPower(cyclingPower(1, 1024));
    expect(second.cadence).toBe(60);
    expect(parseCyclingPower(cyclingPower(0, 0, -40)).power).toBe(0);
  });

  it('el reset evita la primera lectura absurda tras reconectar', () => {
    parseCyclingPower(cyclingPower(500, 40000));
    resetPowerCadence();
    expect(parseCyclingPower(cyclingPower(1, 1024)).cadence).toBeUndefined();
  });

  it('decodifica CSC con cadencia y velocidad', () => {
    parseCsc(csc(0, 0, 0, 0));
    const reading = parseCsc(csc(10, 10240, 2, 2048));
    expect(reading.cadence).toBe(60);
    expect(reading.speedKmh).toBeCloseTo(7.58, 1);
  });

  it('el reset de CSC limpia rueda y biela', () => {
    parseCsc(csc(100, 5000, 50, 5000));
    resetCscCadence();
    expect(parseCsc(csc(101, 6000, 51, 6000))).toEqual({ cadence: undefined, speedKmh: undefined });
  });
});
