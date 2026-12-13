import { BLE } from '@/config/ble';
import { clamp } from '@/lib/utils';
import type { TrainerMetrics } from '@/types';

export interface ParsedIndoorBikeData extends TrainerMetrics {
  hasPower: boolean;
  hasCadence: boolean;
  hasSpeed: boolean;
}

/** Datos decodificados de la característica Indoor Bike Data (0x2AD2). */
export function parseIndoorBikeData(view: DataView): ParsedIndoorBikeData {
  const flags = view.getUint16(0, true);
  let offset = 2;
  const metrics: ParsedIndoorBikeData = {
    power: 0,
    cadence: 0,
    speedKmh: 0,
    hasPower: false,
    hasCadence: false,
    hasSpeed: false,
  };

  // bit 0 = More Data: si es 0, está presente la velocidad instantánea.
  if ((flags & 0x0001) === 0) {
    metrics.speedKmh = view.getUint16(offset, true) / 100;
    metrics.hasSpeed = true;
    offset += 2;
  }
  // bit 1 = velocidad media
  if (flags & 0x0002) offset += 2;
  // bit 2 = cadencia instantánea (uint16 con resolución 0.5 rpm)
  if (flags & 0x0004) {
    metrics.cadence = view.getUint16(offset, true) / 2;
    metrics.hasCadence = true;
    offset += 2;
  }
  // bit 3 = cadencia media
  if (flags & 0x0008) offset += 2;
  // bit 4 = distancia total (uint24)
  if (flags & 0x0010) offset += 3;
  // bit 5 = nivel de resistencia (sint16)
  if (flags & 0x0020) {
    metrics.resistance = view.getInt16(offset, true);
    offset += 2;
  }
  // bit 6 = potencia instantánea (sint16), último campo que leemos
  if (flags & 0x0040) {
    metrics.power = Math.max(0, view.getInt16(offset, true));
    metrics.hasPower = true;
  }
  return metrics;
}

/** Comandos del Indoor Bike Control Point (0x2AD9). */
export function requestControlCommand(): Uint8Array {
  return new Uint8Array([BLE.ftms.requestControl]);
}

export function startCommand(): Uint8Array {
  return new Uint8Array([BLE.ftms.startResume]);
}

export function stopCommand(pause = false): Uint8Array {
  return new Uint8Array([BLE.ftms.stopPause, pause ? 0x02 : 0x01]);
}

export function resetCommand(): Uint8Array {
  return new Uint8Array([BLE.ftms.reset]);
}

/** Set Target Power: opcode 0x05 + sint16 little-endian (vatios). */
export function targetPowerCommand(watts: number): Uint8Array {
  const w = clamp(Math.round(watts), -1000, 3000);
  const buf = new Uint8Array(3);
  buf[0] = BLE.ftms.setTargetPower;
  new DataView(buf.buffer).setInt16(1, w, true);
  return buf;
}

/** Set Target Resistance Level: opcode 0x04 + uint8 (0-100). */
export function resistanceCommand(level: number): Uint8Array {
  return new Uint8Array([BLE.ftms.setTargetResistance, clamp(Math.round(level), 0, 100)]);
}

/**
 * Set Indoor Bike Simulation Parameters: opcode 0x11 +
 * grade sint16 (0.01%), viento uint16 (0.001 m/s), Crr uint8 (0.0001),
 * Cda uint8 (0.01 kg/m).
 */
export function simulationCommand(params: {
  grade: number;
  windSpeed?: number;
  rollingResistance?: number;
  windResistance?: number;
}): Uint8Array {
  const buf = new Uint8Array(7);
  const view = new DataView(buf.buffer);
  buf[0] = BLE.ftms.setSimulationParams;
  view.setInt16(1, clamp(Math.round(params.grade * 100), -2000, 2000), true);
  view.setUint16(3, clamp(Math.round((params.windSpeed ?? 0) * 1000), 0, 65535), true);
  buf[5] = clamp(Math.round((params.rollingResistance ?? 0.005) * 10000), 0, 255);
  buf[6] = clamp(Math.round((params.windResistance ?? 0.32) * 100), 0, 255);
  return buf;
}

/** Calibración / Spin Down: opcode 0x0D + parámetro (1 = iniciar). */
export function spinDownCommand(start = true): Uint8Array {
  return new Uint8Array([BLE.ftms.spinDownControl, start ? 0x01 : 0x02]);
}

export function parseControlResponse(view: DataView): {
  requestOpcode: number;
  resultCode: number;
  success: boolean;
} {
  const requestOpcode = view.byteLength > 1 ? view.getUint8(1) : 0;
  const resultCode = view.byteLength > 2 ? view.getUint8(2) : 0;
  return { requestOpcode, resultCode, success: resultCode === BLE.ftmsResult.success };
}

/** Nombres legibles de los códigos de respuesta FTMS. */
export function ftmsResultLabel(code: number): string {
  switch (code) {
    case BLE.ftmsResult.success:
      return 'OK';
    case BLE.ftmsResult.notSupported:
      return 'Comando no soportado por el rodillo';
    case BLE.ftmsResult.invalidParameter:
      return 'Parámetro inválido';
    case BLE.ftmsResult.operationFailed:
      return 'Operación fallida';
    case BLE.ftmsResult.controlNotPermitted:
      return 'Control no permitido (¿otra app conectada?)';
    default:
      return `Código ${code}`;
  }
}

/** Nombre legible del opcode del control point (para logs y errores). */
export function ftmsOpcodeLabel(opcode: number): string {
  switch (opcode) {
    case BLE.ftms.requestControl:
      return 'Request Control';
    case BLE.ftms.reset:
      return 'Reset';
    case BLE.ftms.setTargetResistance:
      return 'Set Resistance';
    case BLE.ftms.setTargetPower:
      return 'Set Target Power';
    case BLE.ftms.startResume:
      return 'Start/Resume';
    case BLE.ftms.stopPause:
      return 'Stop/Pause';
    case BLE.ftms.setTargetCadence:
      return 'Set Cadence';
    case BLE.ftms.setSimulationParams:
      return 'Set Simulation';
    case BLE.ftms.spinDownControl:
      return 'Spin Down';
    default:
      return `Opcode 0x${opcode.toString(16)}`;
  }
}
