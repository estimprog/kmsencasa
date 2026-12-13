/** Utilidades generales sin dependencias. */

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export function formatDistance(metres: number, units: 'metric' | 'imperial' = 'metric'): string {
  if (units === 'imperial') {
    const mi = metres / 1609.344;
    return `${mi.toFixed(mi < 10 ? 2 : 1)} mi`;
  }
  const km = metres / 1000;
  return `${km.toFixed(km < 10 ? 2 : 1)} km`;
}

export function formatSpeed(kmh: number, units: 'metric' | 'imperial' = 'metric'): string {
  if (units === 'imperial') return `${(kmh * 0.621371).toFixed(1)} mph`;
  return `${kmh.toFixed(1)} km/h`;
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatWeight(kg: number, units: 'metric' | 'imperial' = 'metric'): string {
  return units === 'imperial' ? `${(kg * 2.20462).toFixed(1)} lb` : `${kg.toFixed(1)} kg`;
}

export function formatWatts(w: number): string {
  return `${Math.round(w)} W`;
}

export function round(value: number, decimals = 0): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return sum(values) / values.length;
}

export function movingAverage(values: number[], window: number): number[] {
  if (window <= 1) return values.slice();
  const out: number[] = [];
  let running = 0;
  for (let i = 0; i < values.length; i++) {
    running += values[i];
    if (i >= window) running -= values[i - window];
    out.push(running / Math.min(i + 1, window));
  }
  return out;
}

/** Potencia normalizada (algoritmo de Coggan: media de 30 s elevada a la 4ª). */
export function normalizedPower(powerSamples: number[], sampleSeconds = 1): number {
  if (!powerSamples.length) return 0;
  const window = Math.max(1, Math.round(30 / sampleSeconds));
  const rolled = movingAverage(powerSamples, window);
  const fourth = rolled.reduce((acc, p) => acc + p ** 4, 0) / rolled.length;
  return Math.round(fourth ** 0.25);
}

/** TSS aproximado a partir de NP, FTP y duración. */
export function trainingStressScore(np: number, ftp: number, seconds: number): number {
  if (!ftp || !np || !seconds) return 0;
  const intensity = np / ftp;
  return Math.round(((seconds * np * intensity) / (ftp * 3600)) * 100);
}

/** Calorías aproximadas (kJ ≈ kcal con eficiencia ~24%). */
export function caloriesFromPower(avgPower: number, seconds: number): number {
  return Math.round((avgPower * seconds) / 1000 / 0.24);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // No revocar demasiado pronto: algunos navegadores aún no han leído el blob.
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 60_000);
}

interface SaveFilePicker {
  (options: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }): Promise<{
    createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
  }>;
}

function saveFilePicker(): SaveFilePicker | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  return typeof candidate === 'function' ? candidate.bind(window) : null;
}

/**
 * Guarda un archivo en disco. Si el navegador soporta File System Access API
 * (Chrome/Edge de escritorio) abre el diálogo "Guardar como" con el nombre
 * correcto; si no, cae al método clásico de descarga.
 */
export async function saveBlob(
  blob: Blob,
  filename: string,
  description = 'Archivo',
): Promise<'picker' | 'download' | 'cancelled'> {
  const picker = saveFilePicker();
  if (picker && window.isSecureContext) {
    const extension = filename.includes('.') ? `.${filename.split('.').pop()}` : '';
    try {
      const handle = await picker({
        suggestedName: filename,
        types: [
          {
            description,
            accept: { [blob.type || 'application/octet-stream']: extension ? [extension] : [] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'picker';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
      // SecurityError (sin gesto de usuario), NotAllowedError…: descarga clásica.
    }
  }
  downloadBlob(blob, filename);
  return 'download';
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsText(file);
  });
}

export function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsArrayBuffer(file);
  });
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
