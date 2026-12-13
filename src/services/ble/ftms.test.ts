import { describe, expect, it } from 'vitest';
import {
  parseControlResponse,
  parseIndoorBikeData,
  resistanceCommand,
  simulationCommand,
  stopCommand,
  targetPowerCommand,
} from './ftms';

describe('ftms', () => {
  it('decodifica Indoor Bike Data', () => {
    const buffer = new ArrayBuffer(8);
    const view = new DataView(buffer);
    view.setUint16(0, 0x0044, true); // cadencia + potencia (velocidad por bit 0 = 0)
    view.setUint16(2, 2500, true); // 25 km/h
    view.setUint16(4, 180, true); // 90 rpm
    view.setInt16(6, 220, true);
    const parsed = parseIndoorBikeData(view);
    expect(parsed.speedKmh).toBe(25);
    expect(parsed.cadence).toBe(90);
    expect(parsed.power).toBe(220);
    expect(parsed.hasPower && parsed.hasCadence && parsed.hasSpeed).toBe(true);
  });

  it('codifica potencia objetivo en little-endian', () => {
    expect(Array.from(targetPowerCommand(200))).toEqual([0x05, 0xc8, 0x00]);
    expect(Array.from(targetPowerCommand(-500))).toEqual([0x05, 0x0c, 0xfe]);
  });

  it('acota la resistencia a 0-100', () => {
    expect(Array.from(resistanceCommand(150))).toEqual([0x04, 100]);
    expect(Array.from(resistanceCommand(-3))).toEqual([0x04, 0]);
  });

  it('escala los parámetros de simulación', () => {
    const command = simulationCommand({ grade: 5, windSpeed: 2, rollingResistance: 0.005, windResistance: 0.32 });
    const view = new DataView(command.buffer);
    expect(command[0]).toBe(0x11);
    expect(view.getInt16(1, true)).toBe(500);
    expect(view.getUint16(3, true)).toBe(2000);
    expect(command[5]).toBe(50);
    expect(command[6]).toBe(32);
  });

  it('interpreta la respuesta del control point', () => {
    const ok = parseControlResponse(new DataView(new Uint8Array([0x80, 0x05, 0x01]).buffer));
    expect(ok).toEqual({ requestOpcode: 0x05, resultCode: 0x01, success: true });
    const ko = parseControlResponse(new DataView(new Uint8Array([0x80, 0x11, 0x05]).buffer));
    expect(ko.success).toBe(false);
  });

  it('codifica stop/pause', () => {
    expect(Array.from(stopCommand(true))).toEqual([0x08, 0x02]);
    expect(Array.from(stopCommand(false))).toEqual([0x08, 0x01]);
  });
});
