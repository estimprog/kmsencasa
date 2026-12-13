/**
 * Detección de compatibilidad del navegador/sistema.
 * No bloquea la app: informa de qué funciones están disponibles y con qué
 * probabilidad funcionará todo (sobre todo Web Bluetooth).
 */

export type CapabilityLevel = 'full' | 'partial' | 'none';

export interface CapabilityCheck {
  id: string;
  label: string;
  level: CapabilityLevel;
  detail: string;
  weight: number;
}

export type CompatibilityVerdict = 'excellent' | 'good' | 'limited' | 'unsupported';

export interface CompatibilityReport {
  browser: string;
  os: string;
  deviceClass: 'smartphone' | 'tablet' | 'desktop' | 'tv' | 'unknown';
  secureContext: boolean;
  score: number;
  verdict: CompatibilityVerdict;
  verdictLabel: string;
  summary: string;
  bluetooth: CapabilityCheck;
  checks: CapabilityCheck[];
  recommendations: string[];
  isApple: boolean;
  isAndroid: boolean;
  isWindows: boolean;
  isMobile: boolean;
  isTv: boolean;
}

function detectBrowser(ua: string): string {
  if (/Bluefy/.test(ua)) return 'Bluefy';
  if (/WebBLE/.test(ua)) return 'WebBLE';
  if (/Edg\//.test(ua)) return 'Microsoft Edge';
  if (/OPR\//.test(ua) || /Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox\//.test(ua) || /FxiOS/.test(ua)) return 'Firefox';
  if (/CriOS/.test(ua)) return 'Chrome (iOS)';
  if (/Chrome\//.test(ua)) return 'Google Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Navegador desconocido';
}

function detectOs(ua: string): string {
  if (/Android TV|GoogleTV|AFT[A-Z]/.test(ua)) return 'Android TV';
  if (/Tizen|SmartTV/.test(ua)) return 'Smart TV (Tizen)';
  if (/webOS|Web0S/.test(ua)) return 'Smart TV (webOS)';
  if (/Windows/.test(ua)) return 'Windows';
  if (/iPad|iPhone|iPod/.test(ua)) return 'iOS / iPadOS';
  if (/Macintosh|Mac OS X/.test(ua)) return 'macOS';
  if (/Android/.test(ua)) return 'Android';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/PlayStation/.test(ua)) return 'PlayStation';
  if (/Xbox/.test(ua)) return 'Xbox';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Sistema desconocido';
}

function detectDeviceClass(ua: string): CompatibilityReport['deviceClass'] {
  if (
    /SmartTV|Tizen|Web0S|webOS|BRAVIA|HbbTV|NetCast|Roku|AppleTV|Xbox|PlayStation|Android TV|GoogleTV|AFT[A-Z]|Fire TV/i.test(
      ua,
    )
  ) {
    return 'tv';
  }
  if (
    /iPad|Tablet/i.test(ua) ||
    (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
  ) {
    return 'tablet';
  }
  if (/Mobi|iPhone|iPod|Android/.test(ua)) return 'smartphone';
  if (typeof window !== 'undefined' && window.screen?.width) return 'desktop';
  return 'unknown';
}

function level(ok: boolean, partial = false): CapabilityLevel {
  if (ok) return 'full';
  return partial ? 'partial' : 'none';
}

export function detectCompatibility(): CompatibilityReport {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const browser = detectBrowser(ua);
  const os = detectOs(ua);
  const deviceClass = detectDeviceClass(ua);
  const isApple = /iOS|iPadOS|macOS/.test(os);
  const isAndroid = /Android/.test(os);
  const isWindows = /Windows/.test(os);
  const isMobile = deviceClass === 'smartphone' || deviceClass === 'tablet';
  const isTv = deviceClass === 'tv';
  const secureContext = typeof window !== 'undefined' ? window.isSecureContext : false;

  const hasBluetooth = typeof navigator !== 'undefined' && !!navigator.bluetooth;
  const bluetoothLevel: CapabilityLevel = hasBluetooth && secureContext ? 'full' : hasBluetooth ? 'partial' : 'none';

  const checks: CapabilityCheck[] = [
    {
      id: 'bluetooth',
      label: 'Web Bluetooth (sensores y rodillo)',
      level: bluetoothLevel,
      weight: 25,
      detail:
        bluetoothLevel === 'full'
          ? 'Disponible: podrás conectar rodillo, pulsómetro, potenciómetro y mandos.'
          : bluetoothLevel === 'partial'
            ? 'La API existe pero necesitas HTTPS o localhost para usarla.'
            : 'No disponible en este navegador. Podrás usar la app en modo demo (potencia simulada) pero sin hardware real.',
    },
    {
      id: 'secure',
      label: 'Contexto seguro (HTTPS)',
      level: level(secureContext),
      weight: 15,
      detail: secureContext
        ? 'La página se sirve de forma segura.'
        : 'Abre la app por HTTPS o localhost: Web Bluetooth, cifrado y otras APIs lo necesitan.',
    },
    {
      id: 'indexeddb',
      label: 'IndexedDB (historial y rutas)',
      level: level(typeof indexedDB !== 'undefined'),
      weight: 15,
      detail: 'Guarda perfil, rutas, entrenamientos, sesiones y logros en tu navegador.',
    },
    {
      id: 'crypto',
      label: 'Web Crypto (backups cifrados)',
      level: level(typeof crypto !== 'undefined' && !!crypto.subtle),
      weight: 10,
      detail: 'Necesario para cifrar y descifrar los backups AES-GCM.',
    },
    {
      id: 'audio',
      label: 'Web Audio (pitidos)',
      level: level(
        typeof window !== 'undefined' &&
          !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext),
      ),
      weight: 10,
      detail: 'Cuenta atrás sonora en los entrenamientos.',
    },
    {
      id: 'speech',
      label: 'Web Speech (avisos de voz)',
      level: level(typeof window !== 'undefined' && 'speechSynthesis' in window),
      weight: 5,
      detail: 'Anuncios de bloque y vatios objetivo en español o inglés.',
    },
    {
      id: 'wakelock',
      label: 'Wake Lock (pantalla encendida)',
      level: level(typeof navigator !== 'undefined' && 'wakeLock' in navigator),
      weight: 5,
      detail: 'Evita que la pantalla se apague durante la sesión.',
    },
    {
      id: 'canvas',
      label: 'Canvas 2D (perfiles y gráficas)',
      level: level(typeof document !== 'undefined' && !!document.createElement('canvas').getContext),
      weight: 5,
      detail: 'Perfil de altitud y gráficas de rendimiento.',
    },
    {
      id: 'storage',
      label: 'Almacenamiento local',
      level: level(typeof localStorage !== 'undefined'),
      weight: 5,
      detail: 'Consentimiento de cookies y caché del contador de visitas.',
    },
    {
      id: 'files',
      label: 'File API (GPX/FIT/TCX)',
      level: level(typeof FileReader !== 'undefined' && typeof Blob !== 'undefined'),
      weight: 5,
      detail: 'Importación de rutas y exportación de sesiones.',
    },
    {
      id: 'worker',
      label: 'Web Worker (cronómetro de sesión)',
      level: typeof Worker !== 'undefined' ? 'full' : 'partial',
      weight: 0,
      detail:
        'Mantiene el temporizador de la sesión estable cuando cambias de pestaña. Si no está disponible, se usa un temporizador normal con los mismos datos.',
    },
  ];

  const score = Math.round(
    checks.reduce((acc, c) => acc + c.weight * (c.level === 'full' ? 1 : c.level === 'partial' ? 0.5 : 0), 0),
  );
  const verdict: CompatibilityVerdict =
    score >= 85 ? 'excellent' : score >= 65 ? 'good' : score >= 40 ? 'limited' : 'unsupported';
  const verdictLabel =
    verdict === 'excellent'
      ? 'Compatibilidad excelente'
      : verdict === 'good'
        ? 'Compatible con matices'
        : verdict === 'limited'
          ? 'Compatibilidad limitada'
          : 'Navegador no compatible';

  const recommendations: string[] = [];
  if (!hasBluetooth) {
    if (isApple && isMobile) {
      recommendations.push(
        'En iPhone/iPad, Safari y Chrome usan WebKit y no soportan Web Bluetooth. Puedes usar la app en modo demo, o probar un navegador con soporte BLE (Bluefy/WebBLE) o un ordenador con Chrome/Edge.',
      );
    } else if (/Safari|Firefox/.test(browser)) {
      recommendations.push(
        'Web Bluetooth no existe en Safari ni Firefox. Usa Chrome o Edge para conectar tus sensores.',
      );
    } else if (isTv) {
      recommendations.push(
        'Los televisores rara vez exponen Web Bluetooth. Usa la TV como pantalla grande y conecta los sensores desde el móvil/ordenador.',
      );
    } else {
      recommendations.push(
        'Este navegador no soporta Web Bluetooth: podrás entrenar en modo demo, pero no conectar hardware.',
      );
    }
  }
  if (!secureContext) recommendations.push('Sirve la app por HTTPS o localhost para habilitar Bluetooth y cifrado.');
  if (!('wakeLock' in navigator))
    recommendations.push(
      'Sin Wake Lock la pantalla podría apagarse durante la sesión: ajusta el tiempo de bloqueo del sistema.',
    );
  if (isTv)
    recommendations.push(
      'Para TV, sube la escala de interfaz en Ajustes → General y usa las vistas HUD/Perfil con números grandes.',
    );
  if (verdict === 'excellent') recommendations.push('Todo listo: conecta tus sensores y elige ruta o entrenamiento.');

  const btPercent =
    bluetoothLevel === 'full' ? 'soporte BLE completo' : bluetoothLevel === 'partial' ? 'BLE parcial' : 'sin BLE';
  const summary = `${browser} en ${os}: ${score}% de compatibilidad (${btPercent}). ${verdictLabel}.`;

  return {
    browser,
    os,
    deviceClass,
    secureContext,
    score,
    verdict,
    verdictLabel,
    summary,
    bluetooth: checks[0],
    checks,
    recommendations,
    isApple,
    isAndroid,
    isWindows,
    isMobile,
    isTv,
  };
}

export interface SupportRow {
  platform: string;
  browser: string;
  ble: 'yes' | 'no' | 'maybe';
  note: string;
}

/** Matriz orientativa mostrada en la pantalla de ayuda. */
export const SUPPORT_MATRIX: SupportRow[] = [
  { platform: 'Android', browser: 'Chrome / Edge / Samsung Internet', ble: 'yes', note: 'Soporte completo con HTTPS.' },
  { platform: 'Windows', browser: 'Chrome / Edge', ble: 'yes', note: 'Soporte completo con HTTPS o localhost.' },
  { platform: 'macOS', browser: 'Chrome / Edge', ble: 'yes', note: 'Soporte completo con HTTPS o localhost.' },
  { platform: 'macOS', browser: 'Safari', ble: 'no', note: 'Sin Web Bluetooth: modo demo.' },
  { platform: 'iOS / iPadOS', browser: 'Safari / Chrome', ble: 'no', note: 'WebKit no expone Web Bluetooth.' },
  {
    platform: 'iOS / iPadOS',
    browser: 'Bluefy / WebBLE',
    ble: 'maybe',
    note: 'Navegadores alternativos con BLE; depende de la versión.',
  },
  { platform: 'Linux', browser: 'Chrome / Chromium', ble: 'yes', note: 'Requiere BlueZ y permisos del sistema.' },
  {
    platform: 'Smart TV',
    browser: 'Navegadores de TV',
    ble: 'no',
    note: 'Usa la TV como pantalla y controla desde otro dispositivo.',
  },
];
