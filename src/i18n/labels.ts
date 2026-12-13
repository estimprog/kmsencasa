import type { MessageKey } from './es';

/**
 * Nombres de zona y de pendiente que vienen de `lib/zones` y `lib/grade` en
 * castellano. Se mapean por nombre para no acoplar las librerías puras a i18n.
 */
const LABEL_KEYS: Record<string, MessageKey> = {
  Recuperación: 'zone.recovery',
  Resistencia: 'zone.endurance',
  Tempo: 'zone.tempo',
  Umbral: 'zone.threshold',
  VO2máx: 'zone.vo2',
  Anaeróbica: 'zone.anaerobic',
  Neuromuscular: 'zone.neuromuscular',
  Aeróbico: 'zone.aerobic',
  Máximo: 'zone.max',
  Muro: 'grade.wall',
  Puerto: 'grade.climb',
  Subida: 'grade.uphill',
  Repecho: 'grade.roller',
  Llano: 'grade.flat',
  Descenso: 'grade.descent',
};

export function labelKey(name: string): MessageKey | undefined {
  return LABEL_KEYS[name];
}
