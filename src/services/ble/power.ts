/** Potenciómetro (Cycling Power 0x2A63) y cadencia (CSC 0x2A5B). */

export interface PowerReading {
  power: number;
  cadence?: number;
}

/* Estado del cálculo de cadencia por vueltas de biela (independiente por servicio). */
let powerLastCrankRevs: number | null = null;
let powerLastCrankTime: number | null = null;

let cscLastCrankRevs: number | null = null;
let cscLastCrankTime: number | null = null;
let cscLastWheelRevs: number | null = null;
let cscLastWheelTime: number | null = null;

/** Reinicia los acumuladores de vueltas de biela al desconectar el potenciómetro. */
export function resetPowerCadence(): void {
  powerLastCrankRevs = null;
  powerLastCrankTime = null;
}

/** Reinicia los acumuladores de rueda/biela al desconectar el sensor CSC. */
export function resetCscCadence(): void {
  cscLastCrankRevs = null;
  cscLastCrankTime = null;
  cscLastWheelRevs = null;
  cscLastWheelTime = null;
}

export function parseCyclingPower(view: DataView): PowerReading {
  const flags = view.getUint16(0, true);
  const power = view.getInt16(2, true);
  let offset = 4;
  if (flags & 0x0001) offset += 1; // pedal balance
  if (flags & 0x0004) offset += 2; // accumulated torque
  if (flags & 0x0010) offset += 6; // wheel revolution data
  let cadence: number | undefined;
  if (flags & 0x0020) {
    const crankRevs = view.getUint16(offset, true);
    const crankTime = view.getUint16(offset + 2, true); // 1/1024 s
    if (powerLastCrankRevs !== null && powerLastCrankTime !== null) {
      const revDelta = (crankRevs - powerLastCrankRevs + 65536) % 65536;
      const timeDelta = ((crankTime - powerLastCrankTime + 65536) % 65536) / 1024;
      if (timeDelta > 0) cadence = Math.round((revDelta / timeDelta) * 60);
    }
    powerLastCrankRevs = crankRevs;
    powerLastCrankTime = crankTime;
  }
  return { power: Math.max(0, power), cadence };
}

export function parseCsc(view: DataView): { cadence?: number; speedKmh?: number } {
  const flags = view.getUint8(0);
  let offset = 1;
  let speedKmh: number | undefined;
  if (flags & 0x01) {
    const wheelRevs = view.getUint32(offset, true);
    const wheelTimeRaw = view.getUint16(offset + 4, true); // 1/1024 s
    offset += 6;
    if (cscLastWheelRevs !== null && cscLastWheelTime !== null) {
      const revDelta = (wheelRevs - cscLastWheelRevs + 2 ** 32) % 2 ** 32;
      const timeDelta = ((wheelTimeRaw - cscLastWheelTime + 65536) % 65536) / 1024;
      if (timeDelta > 0) speedKmh = ((revDelta * 2.105) / timeDelta) * 3.6; // rueda 700x25
    }
    cscLastWheelRevs = wheelRevs;
    cscLastWheelTime = wheelTimeRaw;
  }
  let cadence: number | undefined;
  if (flags & 0x02) {
    const crankRevs = view.getUint16(offset, true);
    const crankTimeRaw = view.getUint16(offset + 2, true); // 1/1024 s
    if (cscLastCrankRevs !== null && cscLastCrankTime !== null) {
      const revDelta = (crankRevs - cscLastCrankRevs + 65536) % 65536;
      const timeDelta = ((crankTimeRaw - cscLastCrankTime + 65536) % 65536) / 1024;
      if (timeDelta > 0) cadence = Math.round((revDelta / timeDelta) * 60);
    }
    cscLastCrankRevs = crankRevs;
    cscLastCrankTime = crankTimeRaw;
  }
  return { cadence, speedKmh };
}
