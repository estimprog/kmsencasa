import type { Workout, WorkoutBlock, WorkoutBlockType, WorkoutTargetMode } from '@/types';
import { clamp, readFileAsText, uuid } from '@/lib/utils';

/**
 * Importación de entrenamientos estándar del mundo indoor:
 * - ZWO (Zwift): XML con bloques Warmup/IntervalsT/SteadyState/Ramp...
 * - ERG / MRC (TrainerRoad, GoldenCheetah, ErgPlanet...): texto con puntos
 *   (minutos, potencia) que forman rampas entre ellos.
 */

export type WorkoutFileKind = 'zwo' | 'erg' | 'mrc';

export function detectWorkoutFileKind(file: File): WorkoutFileKind | null {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'zwo' || ext === 'erg' || ext === 'mrc') return ext;
  return null;
}

const MAX_BLOCKS = 400;

function makeBlock(params: {
  type: WorkoutBlockType;
  duration: number;
  targetMode: WorkoutTargetMode;
  targetValue: number;
  targetEndValue?: number;
  cadence?: number;
  label?: string;
}): WorkoutBlock {
  const targetValue = Math.round(params.targetValue * 10) / 10;
  const hasEnd = params.targetEndValue !== undefined && Math.abs(params.targetEndValue - params.targetValue) >= 0.5;
  return {
    id: uuid(),
    type: params.type,
    label: params.label,
    duration: Math.max(1, Math.round(params.duration)),
    targetMode: params.targetMode,
    targetValue,
    ...(hasEnd ? { targetEndValue: Math.round((params.targetEndValue as number) * 10) / 10 } : {}),
    ...(params.cadence ? { cadence: Math.round(params.cadence) } : {}),
  };
}

function finishWorkout(name: string, description: string, blocks: WorkoutBlock[]): Workout {
  if (!blocks.length) throw new Error('El archivo no contiene bloques de entrenamiento válidos.');
  return {
    id: uuid(),
    name,
    description,
    blocks: blocks.slice(0, MAX_BLOCKS),
    builtin: false,
    createdAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* ZWO                                                                 */
/* ------------------------------------------------------------------ */

function firstByLocalName(root: Document | Element, name: string): Element | null {
  const namespaced = root.getElementsByTagNameNS('*', name);
  if (namespaced.length) return namespaced[0];
  return root.getElementsByTagName(name)[0] ?? null;
}

/** Potencia ZWO: normalmente fracción de FTP (0.85), tolera porcentajes (85). */
function toPercent(value: number): number {
  const pct = Math.abs(value) <= 3 ? value * 100 : value;
  return clamp(pct, 0, 250);
}

export function parseZwo(xmlText: string, fallbackName: string): Workout {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  if (firstByLocalName(doc, 'parsererror')) throw new Error('El archivo ZWO no es XML válido.');
  const workoutNode = firstByLocalName(doc, 'workout');
  if (!workoutNode) throw new Error('El ZWO no contiene un nodo <workout>.');
  const name = firstByLocalName(doc, 'name')?.textContent?.trim() || fallbackName;
  const description = firstByLocalName(doc, 'description')?.textContent?.trim() || 'Entrenamiento importado desde ZWO';

  const blocks: WorkoutBlock[] = [];
  const attr = (el: Element, key: string): number | undefined => {
    const raw = el.getAttribute(key) ?? el.getAttribute(key.toLowerCase());
    if (raw === null || raw === '') return undefined;
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
  };
  const cadenceOf = (el: Element, key = 'Cadence') => attr(el, key) ?? undefined;

  const add = (block: WorkoutBlock) => {
    if (blocks.length < MAX_BLOCKS) blocks.push(block);
  };

  for (const el of Array.from(workoutNode.children)) {
    const tag = (el.localName || el.nodeName).toLowerCase();

    // IntervalsT no usa el atributo Duration (tiene OnDuration/OffDuration).
    if (tag === 'intervalst') {
      const repeat = clamp(Math.round(attr(el, 'Repeat') ?? 1), 1, 40);
      const onDuration = attr(el, 'OnDuration') ?? 0;
      const offDuration = attr(el, 'OffDuration') ?? 0;
      const onPower = toPercent(attr(el, 'OnPower') ?? 1);
      const offPower = toPercent(attr(el, 'OffPower') ?? 0.5);
      for (let i = 0; i < repeat; i++) {
        if (onDuration > 0) {
          add(
            makeBlock({
              type: 'interval',
              duration: onDuration,
              targetMode: 'ftp',
              targetValue: onPower,
              cadence: cadenceOf(el),
              label: `Serie ${i + 1} · ON`,
            }),
          );
        }
        if (offDuration > 0) {
          add(
            makeBlock({
              type: 'recovery',
              duration: offDuration,
              targetMode: 'ftp',
              targetValue: offPower,
              cadence: cadenceOf(el, 'CadenceResting'),
              label: `Serie ${i + 1} · OFF`,
            }),
          );
        }
      }
      continue;
    }

    const duration = attr(el, 'Duration') ?? 0;
    if (duration <= 0) continue;
    const power = attr(el, 'Power');
    const low = attr(el, 'PowerLow');
    const high = attr(el, 'PowerHigh');
    if (tag === 'warmup' || tag === 'ramp' || tag === 'cooldown') {
      const start = toPercent(low ?? power ?? 0.5);
      const end = toPercent(high ?? low ?? power ?? 0.5);
      add(
        makeBlock({
          type: tag === 'warmup' ? 'warmup' : tag === 'cooldown' ? 'cooldown' : 'ramp',
          duration,
          targetMode: 'ftp',
          targetValue: start,
          targetEndValue: end,
          cadence: cadenceOf(el),
          label: tag === 'warmup' ? 'Calentamiento' : tag === 'cooldown' ? 'Enfriamiento' : 'Rampa',
        }),
      );
    } else if (tag === 'steadystate') {
      add(
        makeBlock({
          type: 'steady',
          duration,
          targetMode: 'ftp',
          targetValue: toPercent(power ?? 0.7),
          cadence: cadenceOf(el),
          label: 'Ritmo constante',
        }),
      );
    } else if (tag === 'freeride') {
      add(
        makeBlock({
          type: 'steady',
          duration,
          targetMode: 'ftp',
          targetValue: 65,
          label: 'Rodar libre',
        }),
      );
    } else if (tag === 'maxeffort') {
      add(
        makeBlock({
          type: 'interval',
          duration,
          targetMode: 'ftp',
          targetValue: toPercent(power ?? 1.5),
          cadence: cadenceOf(el),
          label: 'Máximo esfuerzo',
        }),
      );
    } else if (power !== undefined) {
      add(
        makeBlock({
          type: 'steady',
          duration,
          targetMode: 'ftp',
          targetValue: toPercent(power),
          cadence: cadenceOf(el),
        }),
      );
    }
  }

  return finishWorkout(name, description, blocks);
}

/* ------------------------------------------------------------------ */
/* ERG / MRC                                                          */
/* ------------------------------------------------------------------ */

interface ParsedPoint {
  minutes: number;
  value: number;
}

function parsePoints(lines: string[]): ParsedPoint[] {
  const points: ParsedPoint[] = [];
  for (const line of lines) {
    const clean = line.split(/[#;]/)[0].trim();
    if (!clean) continue;
    const match = clean.match(/^(-?\d+(?:[.,]\d+)?)\s+(-?\d+(?:[.,]\d+)?)$/);
    if (!match) continue;
    const minutes = Number(match[1].replace(',', '.'));
    const value = Number(match[2].replace(',', '.'));
    if (!Number.isFinite(minutes) || !Number.isFinite(value) || minutes < 0) continue;
    if (points.length && minutes <= points[points.length - 1].minutes) continue;
    points.push({ minutes, value });
  }
  return points;
}

/**
 * Parser común de .erg y .mrc. Respeta la unidad declarada en la cabecera
 * (`MINUTES PERCENT` / `MINUTES WATTS`); si no hay cabecera, usa % FTP para MRC
 * y vatios para ERG (convención de GoldenCheetah).
 */
export function parseErgMrc(text: string, kind: 'erg' | 'mrc', fallbackName: string): Workout {
  const allLines = text.split(/\r?\n/);
  const dataStart = allLines.findIndex(line => /\[\s*COURSE DATA\s*\]/i.test(line));
  const headerEnd = allLines.findIndex(line => /\[\s*END COURSE HEADER\s*\]/i.test(line));
  const headerLines = allLines.slice(0, dataStart >= 0 ? dataStart : headerEnd >= 0 ? headerEnd : allLines.length);
  const unitLine = headerLines.find(line => /MINUTES\s+(PERCENT|FTP|WATTS|POWER)/i.test(line)) ?? '';
  let unit: 'percent' | 'watts';
  if (/PERCENT|FTP/i.test(unitLine)) unit = 'percent';
  else if (/WATTS|POWER/i.test(unitLine)) unit = 'watts';
  else unit = kind === 'mrc' ? 'percent' : 'watts';

  const descriptionLine = headerLines.find(line => /^\s*DESCRIPTION\s*=/i.test(line));
  const description = descriptionLine
    ? descriptionLine.replace(/^\s*DESCRIPTION\s*=\s*/i, '').trim()
    : `Entrenamiento importado desde ${kind.toUpperCase()}`;

  const dataLines =
    dataStart >= 0 ? allLines.slice(dataStart + 1) : headerEnd >= 0 ? allLines.slice(headerEnd + 1) : allLines;
  const points = parsePoints(dataLines);
  if (points.length < 2) throw new Error(`El archivo ${kind.toUpperCase()} no contiene suficientes puntos de datos.`);

  const targetMode: WorkoutTargetMode = unit === 'percent' ? 'ftp' : 'watts';
  const convert = (value: number): number => {
    if (unit === 'percent') return toPercent(value);
    return clamp(value, 0, 2500);
  };

  const blocks: WorkoutBlock[] = [];
  for (let i = 1; i < points.length && blocks.length < MAX_BLOCKS; i++) {
    const a = points[i - 1];
    const b = points[i];
    const duration = (b.minutes - a.minutes) * 60;
    if (duration < 1) continue;
    const start = convert(a.value);
    const end = convert(b.value);
    blocks.push(
      makeBlock({
        type: Math.abs(end - start) >= 0.5 ? 'ramp' : 'steady',
        duration,
        targetMode,
        targetValue: start,
        targetEndValue: end,
        label: `Bloque ${i}`,
      }),
    );
  }

  return finishWorkout(fallbackName, description, blocks);
}

/* ------------------------------------------------------------------ */
/* Entrada única                                                      */
/* ------------------------------------------------------------------ */

export function parseWorkoutText(kind: WorkoutFileKind, text: string, fallbackName: string): Workout {
  if (kind === 'zwo') return parseZwo(text, fallbackName);
  return parseErgMrc(text, kind, fallbackName);
}

export async function importWorkoutFile(file: File): Promise<Workout> {
  const kind = detectWorkoutFileKind(file);
  if (!kind) throw new Error('Formato no soportado. Usa .zwo, .erg o .mrc.');
  const text = await readFileAsText(file);
  const fallbackName = file.name.replace(/\.[^.]+$/, '');
  return parseWorkoutText(kind, text, fallbackName);
}
