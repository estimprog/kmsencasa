import type { GhostSample, GhostTrack } from '@/types';
import { clamp } from './utils';

/** Tiempo del fantasma cuando estaba a una distancia dada (interpolado). */
export function ghostTimeAtDistance(samples: GhostSample[], distance: number): number {
  if (!samples.length) return 0;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].distance < distance) lo = mid + 1;
    else hi = mid;
  }
  const b = samples[lo];
  const a = samples[Math.max(0, lo - 1)];
  if (b.distance === a.distance) return b.t;
  const f = clamp((distance - a.distance) / (b.distance - a.distance), 0, 1);
  return a.t + (b.t - a.t) * f;
}

/** Distancia recorrida por el fantasma en un tiempo dado (interpolada). */
export function ghostDistanceAtTime(samples: GhostSample[], time: number): number {
  if (!samples.length) return 0;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < time) lo = mid + 1;
    else hi = mid;
  }
  const b = samples[lo];
  const a = samples[Math.max(0, lo - 1)];
  if (b.t === a.t) return b.distance;
  const f = clamp((time - a.t) / (b.t - a.t), 0, 1);
  return a.distance + (b.distance - a.distance) * f;
}

/** Delta en segundos: negativo = vas por delante del fantasma. */
export function ghostDelta(elapsed: number, ghostTime: number): number {
  return Math.round((elapsed - ghostTime) * 10) / 10;
}

export function formatGhostDelta(delta: number | null): string {
  if (delta === null) return '--';
  const abs = Math.abs(delta);
  const text =
    abs >= 60 ? `${Math.floor(abs / 60)}:${String(Math.round(abs % 60)).padStart(2, '0')}` : `${abs.toFixed(0)} s`;
  return delta <= 0 ? `−${text}` : `+${text}`;
}

export function bestGhostForRoute(ghosts: GhostTrack[], routeId: string): GhostTrack | undefined {
  return ghosts.filter(g => g.routeId === routeId).sort((a, b) => a.duration - b.duration)[0];
}
