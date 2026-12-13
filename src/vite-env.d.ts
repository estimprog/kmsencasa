/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_SLOT_ID?: string;
  readonly VITE_MAP_TILE_URL?: string;
  readonly VITE_MAP_TILE_ATTRIBUTION?: string;
  readonly VITE_MAP_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Id del build actual, inyectado por vite.config.ts (GITHUB_SHA o timestamp). */
declare const __BUILD_ID__: string;

/** Versión de package.json, inyectada por vite.config.ts. */
declare const __APP_VERSION__: string;

// Tipos propios ya declarados en:
// - types/web-bluetooth.d.ts
// - types/fit-file-parser.d.ts
