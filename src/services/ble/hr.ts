/** Decodificación del Heart Rate Measurement (0x2A37). */
export interface HeartRateReading {
  bpm: number;
  contactDetected?: boolean;
  energyExpended?: number;
}

export function parseHeartRate(view: DataView): HeartRateReading {
  const flags = view.getUint8(0);
  const isUint16 = (flags & 0x01) !== 0;
  const bpm = isUint16 ? view.getUint16(1, true) : view.getUint8(1);
  const offset = isUint16 ? 3 : 2;
  const reading: HeartRateReading = { bpm };
  // bit 1 = contacto detectado, bit 2 = el sensor soporta detección de contacto.
  if (flags & 0x04) reading.contactDetected = (flags & 0x02) !== 0;
  if (flags & 0x08) {
    reading.energyExpended = view.getUint16(offset, true);
  }
  return reading;
}

export function contactLabel(reading: HeartRateReading): string {
  if (reading.contactDetected === undefined) return '';
  return reading.contactDetected ? 'Contacto OK' : 'Sin contacto';
}
