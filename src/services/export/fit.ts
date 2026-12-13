import type { SessionRecord } from '@/types';
import { clamp } from '@/lib/utils';
import { toFitDateTime } from '@/services/parsers/fit';

/**
 * Codificador FIT mínimo pero válido (sin dependencias externas).
 *
 * Estructura: cabecera de 14 bytes + file_id + records + lap + session +
 * activity + CRC de archivo. Se escriben definiciones locales antes de cada
 * bloque de datos, con arquitectura little-endian.
 *
 * Referencia de mensajes: Garmin FIT Profile (MesgNum 0, 18, 19, 20 y 34).
 */

/* ------------------------------------------------------------------ */
/* CRC                                                                 */
/* ------------------------------------------------------------------ */

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01,
  0x8801, 0x4400,
];

function computeCrc(bytes: number[] | Uint8Array, initial = 0): number {
  let crc = initial;
  for (const byte of bytes) {
    let tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[byte & 0xf];
    tmp = CRC_TABLE[crc & 0xf];
    crc = (crc >> 4) & 0x0fff;
    crc = crc ^ tmp ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc;
}

/* ------------------------------------------------------------------ */
/* Tipos base FIT                                                      */
/* ------------------------------------------------------------------ */

const BASE = {
  enum: 0x00,
  sint8: 0x01,
  uint8: 0x02,
  sint16: 0x83,
  uint16: 0x84,
  sint32: 0x85,
  uint32: 0x86,
  string: 0x07,
  float32: 0x88,
  uint8z: 0x0a,
  uint16z: 0x8b,
  uint32z: 0x8c,
  byte: 0x0d,
} as const;

const MESG = {
  fileId: 0,
  session: 18,
  lap: 19,
  record: 20,
  activity: 34,
} as const;

interface FieldDef {
  num: number;
  size: number;
  type: number;
  value: number[];
}

function u16(v: number): number[] {
  const x = clamp(Math.round(v), 0, 0xffff);
  return [x & 0xff, (x >> 8) & 0xff];
}

function u32(v: number): number[] {
  const x = Math.round(v) >>> 0;
  return [x & 0xff, (x >>> 8) & 0xff, (x >>> 16) & 0xff, (x >>> 24) & 0xff];
}

function u8(v: number): number[] {
  return [clamp(Math.round(v), 0, 0xff)];
}

function field(num: number, size: number, type: number, value: number[]): FieldDef {
  return { num, size, type, value };
}

function definition(globalNum: number, fields: FieldDef[]): number[] {
  return [
    0x40, // definition message
    0x00, // reserved
    0x00, // little endian
    globalNum & 0xff,
    (globalNum >> 8) & 0xff,
    fields.length,
    ...fields.flatMap(f => [f.num, f.size, f.type]),
  ];
}

function data(fields: FieldDef[]): number[] {
  return [0x00, ...fields.flatMap(f => f.value)];
}

/* ------------------------------------------------------------------ */
/* Codificador                                                         */
/* ------------------------------------------------------------------ */

class FitWriter {
  private data: number[] = [];

  push(bytes: number[]): void {
    this.data.push(...bytes);
  }

  finish(): Uint8Array {
    const headerSize = 14;
    const profileVersion = 2184; // 21.84
    const header: number[] = [
      headerSize,
      0x20, // protocol 2.0
      profileVersion & 0xff,
      (profileVersion >> 8) & 0xff,
      ...u32(this.data.length),
      0x2e,
      0x46,
      0x49,
      0x54, // ".FIT"
    ];
    const headerCrc = computeCrc(header);
    const full = [...header, headerCrc & 0xff, (headerCrc >> 8) & 0xff, ...this.data];
    const fileCrc = computeCrc(full);
    full.push(fileCrc & 0xff, (fileCrc >> 8) & 0xff);
    return new Uint8Array(full);
  }
}

/**
 * Convierte una sesión de KmsEnCasa en un archivo FIT de actividad.
 * Compatible con Strava / Garmin Connect (indoor cycling, sin GPS).
 */
export function sessionToFit(session: SessionRecord): Uint8Array {
  const writer = new FitWriter();
  const startMs = session.date;
  const startTs = toFitDateTime(startMs);
  const endTs = startTs + Math.round(session.duration);
  const samples = session.samples?.length
    ? session.samples
    : [{ t: 0, power: 0, hr: 0, cadence: 0, speed: 0, distance: 0, grade: 0, elevation: 0 }];

  /* file_id ------------------------------------------------------------ */
  writer.push(
    definition(MESG.fileId, [
      field(0, 1, BASE.enum, [4]), // type = activity
      field(1, 2, BASE.uint16, u16(255)), // manufacturer = development
      field(2, 2, BASE.uint16, u16(1)), // product
      field(3, 4, BASE.uint32z, u32(0x12345678)), // serial
      field(4, 4, BASE.uint32, u32(startTs)), // time_created
    ]),
  );
  writer.push(
    data([
      field(0, 1, BASE.enum, [4]),
      field(1, 2, BASE.uint16, u16(255)),
      field(2, 2, BASE.uint16, u16(1)),
      field(3, 4, BASE.uint32z, u32(0x12345678)),
      field(4, 4, BASE.uint32, u32(startTs)),
    ]),
  );

  /* records ------------------------------------------------------------ */
  writer.push(
    definition(MESG.record, [
      field(253, 4, BASE.uint32, []),
      field(2, 2, BASE.uint16, []), // altitude (scale 5, offset 500)
      field(3, 1, BASE.uint8, []), // heart rate
      field(4, 1, BASE.uint8, []), // cadence
      field(5, 4, BASE.uint32, []), // distance (scale 100)
      field(6, 2, BASE.uint16, []), // speed (scale 1000)
      field(7, 2, BASE.uint16, []), // power
    ]),
  );
  for (const s of samples) {
    writer.push(
      data([
        field(253, 4, BASE.uint32, u32(startTs + Math.round(s.t))),
        field(2, 2, BASE.uint16, u16((s.elevation + 500) * 5)),
        field(3, 1, BASE.uint8, u8(s.hr)),
        field(4, 1, BASE.uint8, u8(s.cadence)),
        field(5, 4, BASE.uint32, u32(s.distance * 100)),
        field(6, 2, BASE.uint16, u16((s.speed / 3.6) * 1000)),
        field(7, 2, BASE.uint16, u16(s.power)),
      ]),
    );
  }

  /* lap ---------------------------------------------------------------- */
  const laps = session.laps && session.laps.length > 1 ? session.laps : null;
  const lapCount = laps ? laps.length : 1;
  writer.push(
    definition(MESG.lap, [
      field(253, 4, BASE.uint32, []),
      field(0, 1, BASE.enum, []), // event
      field(1, 1, BASE.enum, []), // event_type
      field(2, 4, BASE.uint32, []), // start_time
      field(7, 4, BASE.uint32, []), // total_elapsed_time (scale 1000)
      field(8, 4, BASE.uint32, []), // total_timer_time (scale 1000)
      field(9, 4, BASE.uint32, []), // total_distance (scale 100)
      field(15, 1, BASE.uint8, []), // avg_heart_rate
      field(16, 1, BASE.uint8, []), // max_heart_rate
      field(20, 2, BASE.uint16, []), // avg_power
      field(21, 2, BASE.uint16, []), // max_power
      field(25, 2, BASE.uint16, []), // total_ascent
    ]),
  );

  const pushLap = (params: {
    startT: number;
    endT: number;
    duration: number;
    distance: number;
    avgHr: number;
    avgPower: number;
    fallbackMaxHr: number;
    fallbackMaxPower: number;
    fallbackAscent: number;
  }) => {
    const isLast = params.endT >= session.duration - 0.5;
    const lapSamples = samples.filter(s => s.t >= params.startT && (isLast ? s.t <= params.endT : s.t < params.endT));
    const hrs = lapSamples.filter(s => s.hr > 0).map(s => s.hr);
    const maxHr = hrs.length ? Math.max(...hrs) : params.fallbackMaxHr;
    const maxPower = lapSamples.length ? Math.max(...lapSamples.map(s => s.power)) : params.fallbackMaxPower;
    let ascent = 0;
    for (let i = 1; i < lapSamples.length; i++) {
      const delta = lapSamples[i].elevation - lapSamples[i - 1].elevation;
      if (delta > 0) ascent += delta;
    }
    if (!lapSamples.length) ascent = params.fallbackAscent;
    writer.push(
      data([
        field(253, 4, BASE.uint32, u32(startTs + Math.round(params.endT))),
        field(0, 1, BASE.enum, [9]), // event = lap
        field(1, 1, BASE.enum, [1]), // event_type = stop
        field(2, 4, BASE.uint32, u32(startTs + Math.round(params.startT))),
        field(7, 4, BASE.uint32, u32(params.duration * 1000)),
        field(8, 4, BASE.uint32, u32(params.duration * 1000)),
        field(9, 4, BASE.uint32, u32(params.distance * 100)),
        field(15, 1, BASE.uint8, u8(params.avgHr)),
        field(16, 1, BASE.uint8, u8(maxHr)),
        field(20, 2, BASE.uint16, u16(params.avgPower)),
        field(21, 2, BASE.uint16, u16(maxPower)),
        field(25, 2, BASE.uint16, u16(ascent)),
      ]),
    );
  };

  if (laps) {
    laps.forEach(lap => {
      pushLap({
        startT: lap.startT,
        endT: lap.endT,
        duration: lap.duration,
        distance: lap.distance,
        avgHr: lap.avgHr,
        avgPower: lap.avgPower,
        fallbackMaxHr: session.maxHr,
        fallbackMaxPower: session.maxPower,
        fallbackAscent: Math.round(session.elevationGain / Math.max(1, laps.length)),
      });
    });
  } else {
    pushLap({
      startT: 0,
      endT: session.duration,
      duration: session.duration,
      distance: session.distance,
      avgHr: session.avgHr,
      avgPower: session.avgPower,
      fallbackMaxHr: session.maxHr,
      fallbackMaxPower: session.maxPower,
      fallbackAscent: session.elevationGain,
    });
  }

  /* session ------------------------------------------------------------ */
  writer.push(
    definition(MESG.session, [
      field(253, 4, BASE.uint32, []),
      field(0, 1, BASE.enum, []),
      field(1, 1, BASE.enum, []),
      field(2, 4, BASE.uint32, []),
      field(5, 1, BASE.enum, []), // sport
      field(6, 1, BASE.enum, []), // sub_sport
      field(7, 4, BASE.uint32, []),
      field(8, 4, BASE.uint32, []),
      field(9, 4, BASE.uint32, []),
      field(11, 2, BASE.uint16, []), // total_calories
      field(14, 2, BASE.uint16, []), // avg_speed
      field(16, 1, BASE.uint8, []),
      field(17, 1, BASE.uint8, []),
      field(18, 1, BASE.uint8, []),
      field(20, 2, BASE.uint16, []),
      field(21, 2, BASE.uint16, []),
      field(22, 2, BASE.uint16, []),
      field(25, 2, BASE.uint16, []), // first_lap_index
      field(26, 2, BASE.uint16, []), // num_laps
    ]),
  );
  const avgSpeedMs = session.duration > 0 ? session.distance / session.duration : 0;
  writer.push(
    data([
      field(253, 4, BASE.uint32, u32(endTs)),
      field(0, 1, BASE.enum, [8]), // event = session
      field(1, 1, BASE.enum, [1]), // event_type = stop
      field(2, 4, BASE.uint32, u32(startTs)),
      field(5, 1, BASE.enum, [2]), // sport = cycling
      field(6, 1, BASE.enum, [13]), // sub_sport = indoor cycling
      field(7, 4, BASE.uint32, u32(session.duration * 1000)),
      field(8, 4, BASE.uint32, u32(session.duration * 1000)),
      field(9, 4, BASE.uint32, u32(session.distance * 100)),
      field(11, 2, BASE.uint16, u16(session.calories)),
      field(14, 2, BASE.uint16, u16(avgSpeedMs * 1000)),
      field(16, 1, BASE.uint8, u8(session.avgHr)),
      field(17, 1, BASE.uint8, u8(session.maxHr)),
      field(18, 1, BASE.uint8, u8(session.avgCadence)),
      field(20, 2, BASE.uint16, u16(session.avgPower)),
      field(21, 2, BASE.uint16, u16(session.maxPower)),
      field(22, 2, BASE.uint16, u16(session.elevationGain)),
      field(25, 2, BASE.uint16, u16(0)),
      field(26, 2, BASE.uint16, u16(lapCount)),
    ]),
  );

  /* activity ----------------------------------------------------------- */
  writer.push(
    definition(MESG.activity, [
      field(253, 4, BASE.uint32, []),
      field(0, 4, BASE.uint32, []), // total_timer_time
      field(1, 2, BASE.uint16, []), // num_sessions
      field(2, 1, BASE.enum, []), // type
      field(3, 1, BASE.enum, []), // event
      field(4, 1, BASE.enum, []), // event_type
      field(5, 4, BASE.uint32, []), // local_timestamp
    ]),
  );
  writer.push(
    data([
      field(253, 4, BASE.uint32, u32(endTs)),
      field(0, 4, BASE.uint32, u32(session.duration * 1000)),
      field(1, 2, BASE.uint16, u16(1)),
      field(2, 1, BASE.enum, [0]), // type = manual
      field(3, 1, BASE.enum, [26]), // event = activity
      field(4, 1, BASE.enum, [1]), // event_type = stop
      field(5, 4, BASE.uint32, u32(toFitDateTime(Date.now()))),
    ]),
  );

  return writer.finish();
}

export { computeCrc as fitCrc };
