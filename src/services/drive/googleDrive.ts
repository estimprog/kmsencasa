/**
 * Google Drive (drive.file) + Google Identity Services.
 *
 * Privacidad:
 * - El token de acceso vive sólo en memoria, nunca en IndexedDB/localStorage.
 * - El scope `drive.file` limita el acceso a los archivos creados por esta app.
 * - Los backups que se suben van SIEMPRE cifrados con AES-GCM (ver crypto/backup).
 */

const GIS_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'KmsEnCasa_Backups';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

interface TokenResponse {
  access_token: string;
  expires_in: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(options?: { prompt?: '' | 'consent' | 'select_account' }): void;
  callback?: (response: TokenResponse) => void;
}

interface GoogleOAuth2 {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type: string; message?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}

interface GoogleAccounts {
  oauth2: GoogleOAuth2;
}

declare global {
  interface Window {
    google?: { accounts: GoogleAccounts };
  }
}

let gisLoading: Promise<void> | null = null;
let accessToken: { token: string; expiresAt: number } | null = null;

export function loadGis(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Sólo en navegador'));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Identity Services')));
        return;
      }
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisLoading = null;
        reject(new Error('No se pudo cargar Google Identity Services'));
      };
      document.head.appendChild(script);
    });
  }
  return gisLoading;
}

export async function signInWithGoogle(clientId: string, prompt: '' | 'consent' = ''): Promise<string> {
  if (!clientId) throw new Error('Falta el Google Client ID (Ajustes → Google Drive).');
  await loadGis();
  const oauth2 = window.google?.accounts.oauth2;
  if (!oauth2) throw new Error('Google Identity Services no está disponible.');
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response: TokenResponse) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error ?? 'Inicio de sesión cancelado.'));
          return;
        }
        accessToken = { token: response.access_token, expiresAt: Date.now() + (response.expires_in - 60) * 1000 };
        resolve(response.access_token);
      },
      error_callback: error => {
        reject(new Error(error.message ?? `No se pudo completar el inicio de sesión (${error.type}).`));
      },
    });
    client.requestAccessToken({ prompt });
  });
}

export function currentToken(): string | null {
  if (!accessToken) return null;
  if (Date.now() > accessToken.expiresAt) {
    accessToken = null;
    return null;
  }
  return accessToken.token;
}

export function signOutGoogle(): void {
  if (accessToken && window.google?.accounts.oauth2) {
    window.google.accounts.oauth2.revoke(accessToken.token);
  }
  accessToken = null;
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

async function driveFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, headers: { ...authHeaders(token), ...(init.headers ?? {}) } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401) accessToken = null;
    throw new Error(`Drive API ${res.status}: ${text.slice(0, 200)}`);
  }
  return res;
}

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export async function ensureBackupFolder(token: string): Promise<string> {
  const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`);
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
  );
  const data = (await res.json()) as { files: DriveFile[] };
  if (data.files?.length) return data.files[0].id;
  const create = await driveFetch(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }),
  });
  const folder = (await create.json()) as { id: string };
  return folder.id;
}

export async function listBackups(token: string, folderId: string): Promise<DriveFile[]> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc`,
  );
  const data = (await res.json()) as { files: DriveFile[] };
  return data.files ?? [];
}

/** Sube (o actualiza) un backup cifrado con subida multipart. */
export async function uploadBackup(
  token: string,
  folderId: string,
  name: string,
  content: Blob,
  existingFileId?: string,
): Promise<DriveFile> {
  const boundary = `kmsencasa-${Date.now().toString(36)}`;
  const metadata = existingFileId ? { name } : { name, parents: [folderId], mimeType: 'application/json' };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
    content,
    `\r\n--${boundary}--`,
  ]);
  const base = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime,size`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size';
  const res = await driveFetch(token, base, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  return (await res.json()) as DriveFile;
}

export async function downloadBackup(token: string, fileId: string): Promise<string> {
  const res = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
  return res.text();
}

export async function deleteBackup(token: string, fileId: string): Promise<void> {
  await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE' });
}

export { DRIVE_SCOPE, FOLDER_NAME };
