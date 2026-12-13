/* Smoke test de desarrollo: se ejecuta con esbuild + node, no forma parte del build. */
import * as FitModule from 'fit-file-parser';
import { createSampleRoutes } from '../src/data/routes';
import { sessionToFit } from '../src/services/export/fit';
import { sessionToTcx } from '../src/services/export/tcx';
import { encryptBackup, decryptBackup } from '../src/services/crypto/backup';
import { gearGradeOffset, integrateSpeed, speedForPower, splitGrades } from '../src/lib/physics';
import { ghostTimeAtDistance, ghostDistanceAtTime } from '../src/lib/ghost';
import { bestAveragePower, estimatedFtpFrom20Min } from '../src/lib/efforts';
import { buildGears } from '../src/lib/gears';
import { parseHeartRate } from '../src/services/ble/hr';
import { parseCsc } from '../src/services/ble/power';
import { decodeControllerNotification } from '../src/services/ble/zwift';
import { normalizedPower } from '../src/lib/utils';
import { useSessionStore } from '../src/store/useSessionStore';
import { parseErgMrc } from '../src/services/parsers/workoutFiles';
import { blockTargetAt, stepAtTime, workoutSteps } from '../src/data/workouts';
import { powerZones } from '../src/lib/zones';
import { evaluateAchievements } from '../src/data/achievements';
import type { BackupPayload, SessionRecord, Workout } from '../src/types';

function check(condition: boolean, label: string, detail?: unknown): void {
  if (condition) return;
  console.error('FALLO:', label, detail ?? '');
  process.exitCode = 1;
  throw new Error(`Smoke check failed: ${label}`);
}

const samples = Array.from({ length: 120 }, (_, i) => ({
  t: i,
  power: 180 + Math.round(40 * Math.sin(i / 8)),
  hr: 140 + Math.round(10 * Math.sin(i / 20)),
  cadence: 88,
  speed: 30,
  distance: i * 8.3,
  grade: 3,
  elevation: 700 + i * 0.4,
}));

const session: SessionRecord = {
  id: 'smoke-session',
  date: Date.now() - 120000,
  mode: 'route',
  routeName: 'Smoke Route',
  duration: 120,
  distance: 1000,
  elevationGain: 48,
  avgPower: 180,
  normalizedPower: 195,
  maxPower: 240,
  avgHr: 140,
  maxHr: 155,
  avgCadence: 88,
  calories: 60,
  tss: 40,
  samples,
  ghost: samples.map(s => ({ t: s.t, distance: s.distance })),
  laps: [
    { index: 1, startT: 0, endT: 60, duration: 60, distance: 500, avgPower: 175, avgHr: 138 },
    { index: 2, startT: 60, endT: 120, duration: 60, distance: 500, avgPower: 185, avgHr: 142 },
  ],
  completed: true,
};

async function main() {
  const routes = createSampleRoutes();
  console.log(
    'RUTAS:',
    routes.map(r => `${r.name}: ${(r.distance / 1000).toFixed(2)} km, +${r.elevationGain} m, max ${r.maxGrade}%`),
  );

  const fitBytes = sessionToFit(session);
  console.log('FIT bytes:', fitBytes.length);
  let parserCtor: unknown = FitModule;
  while (parserCtor && typeof parserCtor !== 'function') {
    parserCtor = (parserCtor as { default?: unknown }).default;
  }
  const FitParser = parserCtor as new (options?: Record<string, unknown>) => {
    parse: (data: unknown, cb: (err: string | null, data?: Record<string, unknown>) => void) => unknown;
  };
  const parser = new FitParser({ force: false, speedUnit: 'km/h', lengthUnit: 'm' });
  const parsed = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const ret = parser.parse(
      Buffer.from(fitBytes) as unknown as ArrayBuffer,
      (err: string | null, data?: Record<string, unknown>) => {
        if (err) reject(new Error(err));
        else resolve(data ?? {});
      },
    );
    if (ret && typeof (ret as Promise<unknown>).then === 'function') {
      (ret as Promise<Record<string, unknown>>).then(resolve).catch(reject);
    }
  });
  const records = ((parsed.activity as { records?: unknown[] } | undefined)?.records ??
    parsed.records ??
    []) as unknown[];
  const fitLaps = ((parsed.activity as { laps?: unknown[] } | undefined)?.laps ?? parsed.laps ?? []) as unknown[];
  console.log('FIT re-parsed records:', records.length, 'laps:', fitLaps.length, 'first:', JSON.stringify(records[0]));

  const tcx = sessionToTcx(session);
  console.log(
    'TCX trackpoints:',
    (tcx.match(/<Trackpoint>/g) ?? []).length,
    'laps:',
    (tcx.match(/<Lap /g) ?? []).length,
    'has watts:',
    tcx.includes('<Watts>'),
  );

  const payload = {
    version: 1,
    exportedAt: Date.now(),
    app: 'KmsEnCasa',
    profile: { name: 'Test', weightKg: 70, bikeWeightKg: 8, ftp: 200, maxHr: 180, restHr: 50, bike: {} },
    settings: { language: 'es' },
    routes: [],
    workouts: [],
    sessions: [],
    achievements: [],
    ghosts: [],
  } as unknown as BackupPayload;
  const encrypted = await encryptBackup(payload, '123456');
  const decrypted = await decryptBackup(encrypted, '123456');
  console.log('CRYPTO roundtrip:', decrypted.app, 'cipher length:', encrypted.payload.length);
  try {
    await decryptBackup(encrypted, 'bad-password');
    console.log('CRYPTO wrong password: FAIL (should throw)');
  } catch {
    console.log('CRYPTO wrong password: OK (rejected)');
  }

  console.log('FÍSICA 200W al 5%:', speedForPower(200, 5, { totalMassKg: 81 }).toFixed(1), 'km/h');

  /* ---------------- Física de sesión: peso, CdA, marchas y descensos ---------------- */
  const rider = { totalMassKg: 120 + 9, cda: 0.4 };
  const flat200 = speedForPower(200, 0, rider);
  const climb200 = speedForPower(200, 5, rider);
  const descent0 = speedForPower(0, -5, rider);
  const uphill0 = speedForPower(0, 5, rider);
  const light200 = speedForPower(200, 5, { totalMassKg: 81, cda: 0.4 });
  console.log(
    `FÍSICA 129 kg: 200W llano ${flat200.toFixed(1)} · 200W 5% ${climb200.toFixed(1)} · 0W -5% ${descent0.toFixed(1)} · 0W +5% ${uphill0.toFixed(1)} km/h`,
  );
  check(flat200 > climb200, 'llano más rápido que subida');
  check(descent0 > 20, 'freewheeling: 0 W en bajada sigue rodando', descent0);
  check(uphill0 === 0, '0 W en subida no avanza', uphill0);
  check(climb200 < light200, 'a más peso, menos velocidad', { climb200, light200 });

  const softGear = gearGradeOffset(3.1, 5.31);
  const hardGear = gearGradeOffset(9.57, 5.31);
  const simSoft = splitGrades({
    routeGrade: 4,
    controlMode: 'sim',
    resistance: 30,
    manualGrade: 0,
    gearOffset: softGear,
  });
  const simHard = splitGrades({
    routeGrade: 4,
    controlMode: 'sim',
    resistance: 30,
    manualGrade: 0,
    gearOffset: hardGear,
  });
  const erg = splitGrades({
    routeGrade: null,
    controlMode: 'erg',
    resistance: 30,
    manualGrade: 5,
    gearOffset: hardGear,
  });
  const res = splitGrades({
    routeGrade: null,
    controlMode: 'resistance',
    resistance: 30,
    manualGrade: 0,
    gearOffset: hardGear,
  });
  console.log(
    `MARCHAS: offset ${softGear.toFixed(2)}%..${hardGear.toFixed(2)}% · rodillo sim ${simSoft.trainerGrade.toFixed(2)}%/${simHard.trainerGrade.toFixed(2)}% · mostrada ${simHard.terrainGrade}%`,
  );
  check(simSoft.terrainGrade === simHard.terrainGrade, 'la marcha no cambia la pendiente mostrada');
  check(simSoft.trainerGrade < simHard.trainerGrade, 'la marcha sí cambia la resistencia en simulación');
  check(erg.trainerGrade === erg.terrainGrade, 'ERG no recibe el offset de marcha');
  check(res.trainerGrade === res.terrainGrade, 'resistencia no recibe el offset de marcha');

  const coastFlat = integrateSpeed(30, 0, 0, 1, rider);
  const coastDescent = integrateSpeed(20, 0, -6, 2, rider);
  const coastClimb = integrateSpeed(15, 0, 6, 2, rider);
  const equilibrium = speedForPower(200, 4, rider);
  const afterInertia = integrateSpeed(equilibrium, 200, 4, 5, rider);
  console.log(
    `INERCIA: llano 30->${coastFlat.toFixed(1)} · bajada 20->${coastDescent.toFixed(1)} · subida 15->${coastClimb.toFixed(1)} · equilibrio ${equilibrium.toFixed(1)}->${afterInertia.toFixed(1)} km/h`,
  );
  check(coastFlat > 0 && coastFlat < 30, 'en llano sin pedalear se frena sin clavarse', coastFlat);
  check(coastDescent > 20, 'en bajada sin pedalear se acelera', coastDescent);
  check(coastClimb < 15, 'en subida sin pedalear se frena', coastClimb);
  check(Math.abs(afterInertia - equilibrium) < 0.5, 'la inercia converge al equilibrio', { equilibrium, afterInertia });
  const ghost = [
    { t: 0, distance: 0 },
    { t: 60, distance: 500 },
    { t: 120, distance: 1000 },
  ];
  console.log('FANTASMA t@750m:', ghostTimeAtDistance(ghost, 750), 'd@30s:', ghostDistanceAtTime(ghost, 30));
  const gears = buildGears({ count: 24, chainring: 50, smallestCog: 11, largestCog: 34, wheelCircumference: 2.105 });
  console.log('MARCHAS 1 (blanda):', gears[0].development, 'm · 24 (dura):', gears[23].development, 'm');
  console.log(
    'MEJOR 60s:',
    bestAveragePower(samples, 60)?.watts,
    'W · FTP desde 20min 300W:',
    estimatedFtpFrom20Min(300),
  );
  const hrView = new DataView(new Uint8Array([0x06, 150]).buffer);
  console.log('PULSO parse:', JSON.stringify(parseHeartRate(hrView)));
  const cscView = (wheelRevs: number, wheelTime: number, crankRevs: number, crankTime: number) => {
    const buffer = new ArrayBuffer(11);
    const view = new DataView(buffer);
    view.setUint8(0, 0x03);
    view.setUint32(1, wheelRevs, true);
    view.setUint16(5, wheelTime, true);
    view.setUint16(7, crankRevs, true);
    view.setUint16(9, crankTime, true);
    return view;
  };
  parseCsc(cscView(0, 0, 0, 0));
  const csc = parseCsc(cscView(1, 1024, 1, 1024));
  console.log('CSC 1 vuelta/s:', 'cadencia', csc.cadence, 'rpm · velocidad', csc.speedKmh?.toFixed(2), 'km/h');

  /* ---------------- Mando Zwift Click/Play: máscara de botones ---------------- */
  const notify = (bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
  const idle = decodeControllerNotification(notify([0x23, 0x08, 0xff, 0x3f]));
  const leftPress = decodeControllerNotification(notify([0x23, 0x08, 0xfe, 0x3f]));
  const plusPress = decodeControllerNotification(notify([0x23, 0x08, 0xff, 0x1f]));
  console.log(
    'MANDO Zwift: reposo',
    idle.kind === 'buttons' ? idle.pressedBits : idle.kind,
    '· LEFT',
    leftPress.kind === 'buttons' ? leftPress.pressedBits : leftPress.kind,
    '· PLUS',
    plusPress.kind === 'buttons' ? plusPress.pressedBits : plusPress.kind,
  );
  check(idle.kind === 'buttons' && idle.pressedBits.length === 0, 'mando en reposo sin botones');
  check(leftPress.kind === 'buttons' && leftPress.pressedBits.join() === '0', 'mando distingue LEFT');
  check(plusPress.kind === 'buttons' && plusPress.pressedBits.join() === '12', 'mando distingue PLUS');
  check(decodeControllerNotification(notify([0x19, 0x10, 0x64])).kind === 'battery', 'mando batería');
  check(decodeControllerNotification(notify([0x15])).kind === 'keepalive', 'mando keepalive');
  check(decodeControllerNotification(notify([0xff, 0x03, 0x00])).kind === 'challenge', 'mando challenge');
  /* ---------------- NP incremental del store == NP completa ---------------- */
  const powers = Array.from({ length: 180 }, (_, i) => 90 + ((i * 37) % 210));
  const sessionState = useSessionStore.getState();
  powers.forEach((power, i) =>
    sessionState.addSample({ t: i, power, hr: 0, cadence: 0, speed: 0, distance: 0, grade: 0, elevation: 0 }),
  );
  const liveNp = useSessionStore.getState().normalizedPower;
  const expectedNp = normalizedPower(powers);
  console.log('NP incremental:', liveNp, '· NP completa:', expectedNp);
  check(liveNp === expectedNp, 'la NP incremental coincide con la completa', { liveNp, expectedNp });

  /* ---------------- Comprobaciones unitarias de dominio ---------------- */
  const zones = powerZones(200);
  check(
    zones.length === 7 && zones[0].max === 110 && zones[1].min === 111,
    'zonas de potencia contiguas',
    zones.slice(0, 2),
  );

  const gearList = buildGears({ count: 24, chainring: 50, smallestCog: 11, largestCog: 34, wheelCircumference: 2.105 });
  check(gearList[0].development < gearList[23].development, 'marchas de blanda a dura');

  const demoWorkout: Workout = {
    id: 'smoke-workout',
    name: 'Smoke Workout',
    description: '',
    builtin: false,
    createdAt: 0,
    blocks: [
      { id: 'a', type: 'warmup', duration: 60, targetMode: 'ftp', targetValue: 50 },
      { id: 'b', type: 'interval', duration: 60, targetMode: 'ftp', targetValue: 100 },
    ],
  };
  const steps = workoutSteps(demoWorkout);
  check(steps.length === 2 && stepAtTime(demoWorkout, 90)?.step.blockIndex === 1, 'motor de entrenamiento por tiempo');

  const medals = evaluateAchievements([{ ...session, id: 'medal', distance: 120000 }], [], { weightKg: 70 });
  check(medals.find(m => m.id === 'first-100km')?.unlockedAt !== undefined, 'logro de 100 km desbloqueado');

  const mrc = parseErgMrc(
    `[COURSE HEADER]\nDESCRIPTION = Smoke MRC\nMINUTES PERCENT\n[END COURSE HEADER]\n[COURSE DATA]\n0.00 50\n2.00 70\n4.00 60`,
    'mrc',
    'smoke-mrc',
  );
  console.log(
    'MRC import:',
    mrc.blocks.length,
    'bloques ·',
    mrc.blocks.map(b => `${b.targetValue}->${b.targetEndValue ?? b.targetValue}`).join(' '),
  );
  console.log(
    'RAMPA 50->75% a mitad (FTP 200):',
    blockTargetAt(
      { id: 'x', type: 'ramp', duration: 60, targetMode: 'ftp', targetValue: 50, targetEndValue: 75 },
      200,
      0.5,
    ),
    'W',
  );
}

void main();
