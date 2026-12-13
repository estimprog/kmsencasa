import type { ButtonAction, ButtonMapping } from '@/types';

/** Handshake que los mandos Zwift esperan tras conectar. */
export const ZWIFT_RIDE_ON = new Uint8Array([0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e]); // "RideOn"

/** Opcode RESET del protocolo Zwift (reinicia el estado del mando). */
export const ZWIFT_RESET = new Uint8Array([0x18]);

/**
 * Nombres de los bits del campo de estado de los mandos Zwift Click/Play.
 * El mando envía una máscara con el estado de todos los botones a la vez.
 */
export const ZWIFT_BUTTON_NAMES: Record<number, string> = {
  0: 'LEFT',
  1: 'UP',
  2: 'RIGHT',
  3: 'DOWN',
  4: 'A',
  5: 'B',
  6: 'Y',
  7: 'Z',
  8: 'MINUS',
  12: 'PLUS',
};

/** Primer byte de las notificaciones de estado de botones (Ride/Click/Play). */
const ZWIFT_BUTTON_TYPES = new Set([0x23, 0x37, 0x07]);

export type ControllerMessage =
  | { kind: 'buttons'; mask?: number; pressedBits: number[] }
  | { kind: 'battery'; percent?: number }
  | { kind: 'keepalive' }
  | { kind: 'challenge' }
  | { kind: 'unknown' };

/** Lee un entero varint (protobuf) desde `offset`. */
export function readVarint(view: DataView, offset: number): { value: number; next: number } {
  let value = 0;
  let shift = 0;
  let i = offset;
  while (i < view.byteLength) {
    const byte = view.getUint8(i++);
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
  }
  return { value, next: i };
}

/**
 * Decodifica una notificación de un mando Zwift.
 * Los botones llegan como `[0x23|0x37|0x07, 0x08, <varint máscara>]`, donde un
 * bit a 0 significa que ese botón está pulsado.
 */
export function decodeControllerNotification(view: DataView): ControllerMessage {
  if (view.byteLength === 0) return { kind: 'unknown' };
  const type = view.getUint8(0);

  if (ZWIFT_BUTTON_TYPES.has(type)) {
    if (view.byteLength < 2 || view.getUint8(1) !== 0x08) return { kind: 'unknown' };
    if (view.byteLength < 3) return { kind: 'buttons', pressedBits: [] };
    const { value: mask } = readVarint(view, 2);
    // mask === 0 se trata como «sin datos» (igual que en el resto del ecosistema Zwift).
    const pressedBits =
      mask === 0
        ? []
        : Object.keys(ZWIFT_BUTTON_NAMES)
            .map(Number)
            .filter(bit => (mask & (1 << bit)) === 0);
    return { kind: 'buttons', mask, pressedBits };
  }

  if (type === 0x19) {
    return { kind: 'battery', percent: view.byteLength >= 3 ? view.getUint8(2) : undefined };
  }
  if (type === 0x15) return { kind: 'keepalive' };
  if (type === 0xff && view.byteLength >= 2 && view.getUint8(1) === 0x03) return { kind: 'challenge' };
  return { kind: 'unknown' };
}

/** Código estable de un botón a partir de su bit en la máscara. */
export function buttonCode(bit: number): string {
  return ZWIFT_BUTTON_NAMES[bit] ?? `B${bit}`;
}

/** Acciones mapeables desde un mando BLE o el teclado. */
export const CONTROLLER_ACTIONS: Array<{ action: ButtonAction; label: string; icon: string; key: string }> = [
  { action: 'gear_up', label: 'Subir marcha', icon: '⬆️', key: '+' },
  { action: 'gear_down', label: 'Bajar marcha', icon: '⬇️', key: '-' },
  { action: 'pause_resume', label: 'Pausar / Reanudar', icon: '⏯️', key: 'Space' },
  { action: 'next_interval', label: 'Siguiente intervalo', icon: '⏭️', key: 'ArrowRight' },
  { action: 'change_view', label: 'Cambiar vista', icon: '🔄', key: 'V' },
  { action: 'toggle_erg', label: 'Activar / Desactivar ERG', icon: '🎯', key: 'E' },
  { action: 'power_up', label: '+10 W', icon: '➕', key: 'ArrowUp' },
  { action: 'power_down', label: '-10 W', icon: '➖', key: 'ArrowDown' },
  { action: 'lap', label: 'Lap / Vuelta', icon: '🏁', key: 'L' },
  { action: 'zoom_map', label: 'Zoom mapa', icon: '🔍', key: 'Z' },
];

export function actionLabel(action: ButtonAction): string {
  return CONTROLLER_ACTIONS.find(a => a.action === action)?.label ?? action;
}

/** Código estable a partir de los bytes de una notificación BLE. */
export function controllerCode(view: DataView): string {
  const bytes: string[] = [];
  for (let i = 0; i < Math.min(view.byteLength, 16); i++) {
    bytes.push(view.getUint8(i).toString(16).padStart(2, '0'));
  }
  return bytes.join('-');
}

export function isZwiftDevice(name?: string): boolean {
  if (!name) return false;
  return /zwift/i.test(name);
}

/** Busca el mapeo guardado para un código + dispositivo (o comodín '*'). */
export function matchButtonMapping(
  mappings: ButtonMapping[],
  deviceId: string,
  code: string,
): ButtonMapping | undefined {
  return (
    mappings.find(m => m.code === code && m.deviceId === deviceId) ??
    mappings.find(m => m.code === code && m.deviceId === '*') ??
    mappings.find(m => m.deviceId === '*' && m.label === code)
  );
}

/** Atajos de teclado equivalentes a las acciones del mando. */
export function actionFromKeyboard(event: KeyboardEvent): ButtonAction | null {
  const key = event.key;
  if (key === '+' || key === '=') return 'gear_up';
  if (key === '-' || key === '_') return 'gear_down';
  if (key === ' ') return 'pause_resume';
  if (key === 'ArrowRight') return 'next_interval';
  if (key === 'ArrowUp') return 'power_up';
  if (key === 'ArrowDown') return 'power_down';
  if (key.toLowerCase() === 'v') return 'change_view';
  if (key.toLowerCase() === 'e') return 'toggle_erg';
  if (key.toLowerCase() === 'l') return 'lap';
  if (key.toLowerCase() === 'z') return 'zoom_map';
  return null;
}
