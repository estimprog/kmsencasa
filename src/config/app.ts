export const APP = {
  name: 'KmsEnCasa',
  // Inyectada por Vite desde package.json; con fallback fuera del build (tests).
  version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0',
  developer: 'estimprog',
  email: 'estimprog@gmail.com',
  website: 'https://estimprog.github.io/web-personal/',
  portfolio: 'https://estimprog.github.io/web-personal/',
  medidasBiciPlus: 'https://estimprog.github.io/web-personal/medidas-bici.html',
  repository: 'https://github.com/estimprog/kmsencasa',
  storagePrefix: 'kmsencasa',
} as const;

export const DEFAULT_GEAR_CONFIG = {
  count: 24,
  chainring: 50,
  smallestCog: 11,
  largestCog: 34,
  wheelCircumference: 2.105,
} as const;

export const PHYSICS = {
  /** Densidad del aire kg/m3 (nivel del mar, 20 ºC). */
  airDensity: 1.225,
  /** Coeficiente aerodinámico por defecto (ciclista erguido sobre la bici). */
  defaultCdA: 0.4,
  /** Coeficiente de rodadura para asfalto. */
  defaultCrr: 0.005,
  /** Gravedad m/s2. */
  gravity: 9.8067,
  /** Techo de velocidad mostrada (km/h) para descensos extremos. */
  maxSpeedKmh: 100,
} as const;

export const SESSION = {
  tickMs: 250,
  sampleEverySec: 1,
  maxHrHistory: 600,
} as const;
