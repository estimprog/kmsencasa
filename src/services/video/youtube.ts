/**
 * Carga bajo demanda de la IFrame Player API de YouTube.
 * Sólo se descarga cuando el usuario pega una URL de YouTube, nunca al inicio.
 */

export interface YTPlayer {
  setPlaybackRate(rate: number): void;
  getAvailablePlaybackRates?(): number[];
  playVideo?(): void;
  pauseVideo?(): void;
  destroy(): void;
}

interface YTPlayerOptions {
  videoId: string;
  playerVars?: Record<string, string | number>;
  events?: { onReady?: () => void; onStateChange?: (event: { data: number }) => void };
}

interface YTNamespace {
  Player: new (element: HTMLElement | string, options: YTPlayerOptions) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error('YouTube API no disponible'));
    };
    if (!document.querySelector('script[src*="iframe_api"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiPromise = null;
        reject(new Error('No se pudo cargar la API de YouTube'));
      };
      document.head.appendChild(script);
    }
  });
  return apiPromise;
}

/** Tasas de reproducción que admite el reproductor de YouTube. */
export const YOUTUBE_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function nearestYouTubeRate(rate: number): number {
  return YOUTUBE_RATES.reduce(
    (best, candidate) => (Math.abs(candidate - rate) < Math.abs(best - rate) ? candidate : best),
    YOUTUBE_RATES[0],
  );
}
