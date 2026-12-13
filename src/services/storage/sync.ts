/**
 * Sincronización ligera entre pestañas del mismo navegador.
 *
 * Cada pestaña mantiene sus stores en memoria sobre la misma IndexedDB; sin
 * aviso, la última escritura pisa a la otra. Aquí se emite un evento por
 * BroadcastChannel cuando una acción del usuario cambia datos y las demás
 * pestañas recargan lo afectado (nunca durante una sesión activa).
 */
export type DataKind = 'settings' | 'profiles' | 'library';

const CHANNEL_NAME = 'kmsencasa-data';
const origin = Math.random().toString(36).slice(2);
// Sólo en navegador: en Node (tests/smoke) un BroadcastChannel abierto no deja
// terminar el proceso.
const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

export function notifyDataChanged(kind: DataKind): void {
  channel?.postMessage({ kind, origin });
}

export function onDataChanged(callback: (kind: DataKind) => void): () => void {
  if (!channel) return () => undefined;
  const handler = (event: MessageEvent<{ kind?: DataKind; origin?: string }>) => {
    const data = event.data;
    if (!data || data.origin === origin || !data.kind) return;
    callback(data.kind);
  };
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}
