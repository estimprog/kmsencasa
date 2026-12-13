import { describe, expect, it } from 'vitest';
import { backupBlob, decryptBackup, encryptBackup, parseBackupFile } from './backup';
import type { BackupPayload } from '@/types';

const payload = {
  version: 1,
  exportedAt: Date.now(),
  app: 'KmsEnCasa',
  profile: {},
  settings: {},
  routes: [],
  workouts: [],
  sessions: [],
  achievements: [],
  ghosts: [],
} as unknown as BackupPayload;

describe('backup cifrado', () => {
  it('cifra y descifra de vuelta', async () => {
    const encrypted = await encryptBackup(payload, 'secreto-123');
    expect(encrypted.format).toBe('kmsencasa-encrypted');
    const decrypted = await decryptBackup(encrypted, 'secreto-123');
    expect(decrypted.app).toBe('KmsEnCasa');
  });

  it('rechaza contraseña incorrecta', async () => {
    const encrypted = await encryptBackup(payload, 'secreto-123');
    await expect(decryptBackup(encrypted, 'otra-clave')).rejects.toThrow(/contraseña incorrecta|no se pudo descifrar/i);
  });

  it('exige contraseña mínima', async () => {
    await expect(encryptBackup(payload, '123')).rejects.toThrow(/al menos 6/);
  });

  it('rechaza archivos que no son backup', () => {
    expect(() => parseBackupFile('{}')).toThrow(/no es un backup/i);
    expect(() => parseBackupFile('no-json')).toThrow(/JSON/i);
    const blob = backupBlob({
      format: 'kmsencasa-encrypted',
      version: 1,
      createdAt: Date.now(),
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 310000, salt: 'c2FsdA==' },
      cipher: { name: 'AES-GCM', iv: 'aXY=' },
      payload: 'cGF5bG9hZA==',
    });
    expect(blob.type).toBe('application/json');
    expect(parseBackupFile(JSON.stringify({ format: 'kmsencasa-encrypted', payload: 'x', kdf: {} })).payload).toBe('x');
  });
});
