import type { BackupPayload, EncryptedBackup } from '@/types';
import { base64ToBytes, bytesToBase64 } from '@/lib/utils';

/**
 * Cifrado de backups 100% en el navegador con Web Crypto API.
 * - Derivación de clave: PBKDF2-HMAC-SHA256 (310.000 iteraciones).
 * - Cifrado: AES-GCM 256 bits con IV aleatorio por backup.
 * La contraseña nunca sale del dispositivo ni se almacena.
 */

const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MIN_PASSWORD_LENGTH = 6;

function subtle(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto no está disponible en este navegador.');
  }
  return crypto.subtle;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const material = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBackup(payload: BackupPayload, password: string): Promise<EncryptedBackup> {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await subtle().encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    plaintext as unknown as BufferSource,
  );
  return {
    format: 'kmsencasa-encrypted',
    version: 1,
    createdAt: Date.now(),
    kdf: {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
    },
    cipher: { name: 'AES-GCM', iv: bytesToBase64(iv) },
    payload: bytesToBase64(new Uint8Array(ciphertext)),
  };
}

export async function decryptBackup(backup: EncryptedBackup, password: string): Promise<BackupPayload> {
  if (backup.format !== 'kmsencasa-encrypted' || backup.version !== 1) {
    throw new Error('El archivo no es un backup válido de KmsEnCasa.');
  }
  const salt = base64ToBytes(backup.kdf.salt);
  const iv = base64ToBytes(backup.cipher.iv);
  const key = await deriveKey(password, salt, backup.kdf.iterations);
  try {
    const plaintext = await subtle().decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      base64ToBytes(backup.payload) as unknown as BufferSource,
    );
    const parsed = JSON.parse(new TextDecoder().decode(plaintext)) as BackupPayload;
    if (parsed.app !== 'KmsEnCasa' || parsed.version !== 1) {
      throw new Error('Contenido de backup no reconocido.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof Error && err.message.includes('no reconocido')) throw err;
    throw new Error('No se pudo descifrar el backup (contraseña incorrecta o archivo dañado).', { cause: err });
  }
}

export function backupBlob(backup: EncryptedBackup): Blob {
  return new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
}

export function parseBackupFile(text: string): EncryptedBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no contiene JSON válido.');
  }
  const candidate = parsed as Partial<EncryptedBackup>;
  if (candidate.format !== 'kmsencasa-encrypted' || !candidate.payload || !candidate.kdf) {
    throw new Error('El archivo no es un backup cifrado de KmsEnCasa.');
  }
  return candidate as EncryptedBackup;
}
