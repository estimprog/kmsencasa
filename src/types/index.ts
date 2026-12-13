/**
 * Tipos compartidos de KmsEnCasa.
 * Todo el dominio está tipado aquí para que stores, servicios y vistas hablen
 * el mismo idioma.
 */

/* ------------------------------------------------------------------ */
/* Rutas y geografía                                                   */
/* ------------------------------------------------------------------ */

export interface GeoPoint {
  lat: number;
  lng: number;
  ele: number;
}

/** Punto de ruta ya procesado: distancia acumulada (m) y pendiente (%). */
export interface RoutePoint extends GeoPoint {
  distance: number;
  grade: number;
}

export type RouteSource = 'gpx' | 'fit' | 'tcx' | 'sample';

export interface RouteData {
  id: string;
  name: string;
  description?: string;
  source: RouteSource;
  points: RoutePoint[];
  distance: number; // metros
  elevationGain: number; // metros
  elevationLoss: number;
  maxGrade: number;
  avgGrade: number;
  createdAt: number;
}

/* ------------------------------------------------------------------ */
/* Perfil del ciclista                                                 */
/* ------------------------------------------------------------------ */

export interface BikeFit {
  riderHeightCm?: number;
  saddleHeightMm?: number;
  saddleSetbackMm?: number;
  reachMm?: number;
  crankLengthMm?: number;
  notes?: string;
}

export interface RiderProfile {
  name: string;
  weightKg: number;
  bikeWeightKg: number;
  ftp: number;
  maxHr: number;
  restHr: number;
  heightCm?: number;
  bike: BikeFit;
  /** Se marca al guardar el perfil; distingue los valores por defecto de los configurados. */
  configuredAt?: number;
}

/** Perfil local guardado en el dispositivo (estilo Netflix/Zwift). */
export interface LocalProfile extends RiderProfile {
  id: string;
  color: string;
  createdAt: number;
  updatedAt?: number;
  /** Hash del PIN opcional de 4 dígitos (protección casual, no cifra los datos). */
  pinHash?: string;
}

/* ------------------------------------------------------------------ */
/* Entrenamientos                                                      */
/* ------------------------------------------------------------------ */

export type WorkoutBlockType =
  | 'warmup'
  | 'interval'
  | 'recovery'
  | 'ramp'
  | 'cooldown'
  | 'steady';

export type WorkoutTargetMode = 'ftp' | 'watts';

export interface WorkoutBlock {
  id: string;
  type: WorkoutBlockType;
  label?: string;
  duration: number; // segundos
  targetMode: WorkoutTargetMode;
  targetValue: number; // % FTP (0-200) o vatios absolutos
  /** Objetivo final para rampas (mismo modo que targetValue). */
  targetEndValue?: number;
  /** Esfuerzo libre (test FTP): no se envía ERG; el ciclista dosifica. */
  freeEffort?: boolean;
  cadence?: number; // rpm objetivo, opcional
}

export interface Workout {
  id: string;
  name: string;
  description: string;
  blocks: WorkoutBlock[];
  builtin?: boolean;
  /** Perfil propietario (los entrenamientos oficiales son compartidos). */
  profileId?: string;
  createdAt: number;
}

/* ------------------------------------------------------------------ */
/* Marchas virtuales                                                   */
/* ------------------------------------------------------------------ */

export interface GearConfig {
  /** Número de marchas virtuales (por defecto 24, estilo Zwift Cog). */
  count: number;
  /** Dientes del plato virtual de referencia. */
  chainring: number;
  /** Dientes del piñón más pequeño (marcha más dura). */
  smallestCog: number;
  /** Dientes del piñón más grande (marcha más blanda). */
  largestCog: number;
  /** Circunferencia de rueda en metros (por defecto 2.105 m para 700x25). */
  wheelCircumference: number;
}

export interface GearState {
  index: number; // 1..count
  ratio: number;
  development: number; // metros por vuelta de pedal
}

/* ------------------------------------------------------------------ */
/* Sensores BLE                                                        */
/* ------------------------------------------------------------------ */

export type SensorKind = 'trainer' | 'hr' | 'power' | 'cadence' | 'controller';

export interface SensorStatus {
  kind: SensorKind;
  connected: boolean;
  name?: string;
  battery?: number;
}

export interface TrainerMetrics {
  power: number;
  cadence: number;
  speedKmh: number;
  resistance?: number;
}

export type ControlMode = 'erg' | 'sim' | 'resistance';

export type ButtonAction =
  | 'gear_up'
  | 'gear_down'
  | 'pause_resume'
  | 'next_interval'
  | 'change_view'
  | 'toggle_erg'
  | 'power_up'
  | 'power_down'
  | 'lap'
  | 'zoom_map';

export interface ButtonMapping {
  /** Identificador del mando (device name o id). */
  deviceId: string;
  /** Código capturado de la notificación BLE. */
  code: string;
  action: ButtonAction;
  label?: string;
}

export interface FanConfig {
  enabled: boolean;
  webhookUrl: string;
  webhookToken: string;
  hrThreshold: number;
  powerThreshold: number;
  offDelaySec: number;
  /** Control BLE opcional (enchufe/ventilador con GATT genérico). */
  bleServiceUuid: string;
  bleCharacteristicUuid: string;
  bleOnValue: string;
  bleOffValue: string;
}

/* ------------------------------------------------------------------ */
/* Sesión y telemetría                                                 */
/* ------------------------------------------------------------------ */

export type SessionMode = 'route' | 'workout' | 'free';

export interface TelemetrySample {
  t: number; // segundos desde el inicio
  power: number;
  hr: number;
  cadence: number;
  speed: number; // km/h virtual
  distance: number; // m
  grade: number;
  elevation: number;
}

export interface SessionRecord {
  id: string;
  /** Perfil al que pertenece la sesión. */
  profileId?: string;
  date: number;
  mode: SessionMode;
  routeId?: string;
  routeName?: string;
  workoutId?: string;
  workoutName?: string;
  duration: number; // s
  distance: number; // m
  elevationGain: number;
  avgPower: number;
  normalizedPower: number;
  maxPower: number;
  avgHr: number;
  maxHr: number;
  avgCadence: number;
  calories: number;
  tss?: number;
  /** FTP del perfil en el momento de la sesión (para zonas y TSS coherentes). */
  ftp?: number;
  /** Vueltas manuales o automáticas (sólo si hay más de una). */
  laps?: SessionLap[];
  /**
   * Telemetría completa. En IndexedDB vive en un store aparte y NO se carga en
   * la lista del historial: se lee bajo demanda (`getSessionSamples`). En el
   * resumen recién terminado sí está en memoria.
   */
  samples?: TelemetrySample[];
  /** Track temporal para el fantasma (tiempo -> distancia). */
  ghost?: GhostSample[];
  completed: boolean;
}

export interface GhostSample {
  t: number;
  distance: number;
}

/** Vuelta/split de una sesión. */
export interface SessionLap {
  index: number;
  startT: number;
  endT: number;
  duration: number;
  distance: number;
  avgPower: number;
  avgHr: number;
}

export interface GhostTrack {
  /** En la UI es el id real de la ruta; en IndexedDB se guarda como "profileId:routeId". */
  routeId: string;
  realRouteId?: string;
  profileId?: string;
  sessionId: string;
  duration: number;
  samples: GhostSample[];
  date: number;
}

/* ------------------------------------------------------------------ */
/* Logros                                                              */
/* ------------------------------------------------------------------ */

export type AchievementMetric =
  | 'totalDistanceKm'
  | 'totalElevationM'
  | 'streakDays'
  | 'sessions'
  | 'maxAvgPower'
  | 'maxAvgWkg'
  | 'routeCompleted'
  | 'maxDistanceKm'
  | 'profileConfigured'
  | 'sensorConnected';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  metric: AchievementMetric;
  threshold: number;
}

export interface AchievementState {
  /** En la UI es el id del logro; en IndexedDB es "profileId:achievementId". */
  id: string;
  achievementId?: string;
  profileId?: string;
  unlockedAt?: number;
  progress: number;
}

/* ------------------------------------------------------------------ */
/* Ajustes                                                             */
/* ------------------------------------------------------------------ */

export type AppLanguage = 'es' | 'en';
export type Units = 'metric' | 'imperial';

export interface CookieConsent {
  necessary: true;
  ads: boolean;
  analytics: boolean;
  decidedAt?: number;
}

export interface AppSettings {
  units: Units;
  language: AppLanguage;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  voiceLanguage: AppLanguage;
  keepScreenOn: boolean;
  gears: GearConfig;
  fan: FanConfig;
  buttonMappings: ButtonMapping[];
  googleClientId: string;
  adsenseClientId: string;
  adsenseSlotId: string;
  powerMatchEnabled: boolean;
  autoLapEverySec: number;
  theme: 'dark';
  /** Suavizado de la potencia mostrada en el HUD (0, 3 o 10 s). */
  powerSmoothingSec: number;
  /** Escala de la interfaz (1 = normal; útil en TV o pantallas grandes). */
  uiScale: number;
}

/* ------------------------------------------------------------------ */
/* Backup cifrado                                                      */
/* ------------------------------------------------------------------ */

export interface BackupPayload {
  version: 1;
  exportedAt: number;
  app: 'KmsEnCasa';
  /** 'profile' = sólo el perfil activo; 'device' = todos los perfiles del dispositivo. */
  scope?: 'profile' | 'device';
  profiles?: LocalProfile[];
  activeProfileId?: string;
  profile: RiderProfile;
  settings: AppSettings;
  routes: RouteData[];
  workouts: Workout[];
  sessions: SessionRecord[];
  achievements: AchievementState[];
  ghosts: GhostTrack[];
}

export interface EncryptedBackup {
  format: 'kmsencasa-encrypted';
  version: 1;
  createdAt: number;
  kdf: {
    name: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string; // base64
  };
  cipher: {
    name: 'AES-GCM';
    iv: string; // base64
  };
  payload: string; // base64 ciphertext
  /**
   * Verificador opcional heredado. Las versiones nuevas NO lo generan ni lo
   * usan: un hash barato de la contraseña permitiría atacarla sin PBKDF2.
   * La contraseña correcta se valida con la autenticación de AES-GCM.
   */
  check?: string;
}

/* ------------------------------------------------------------------ */
/* Navegación                                                          */
/* ------------------------------------------------------------------ */

export type SettingsSection = 'general' | 'gears' | 'sensors' | 'data' | 'privacy' | 'about';

export type AppView =
  | 'dashboard'
  | 'routes'
  | 'workouts'
  | 'history'
  | 'achievements'
  | 'profile'
  | 'settings'
  | 'help'
  | 'session'
  | 'summary'
  | 'legal';

export interface RoutePreview {
  currentGrade: number;
  nextGrade: number;
  windowMeters: number;
  remaining: number;
  elevationRemaining: number;
  etaSec: number;
}
