import type { GeoPoint, RouteData, RoutePoint, RouteSource } from '@/types';
import { clamp } from './utils';

const EARTH_RADIUS_M = 6371000;

/** Distancia ortodrómica entre dos coordenadas (metros). */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Reduce la resolución de una ruta manteniendo los puntos extremos. */
function downsample(points: GeoPoint[], maxPoints = 6000): GeoPoint[] {
  if (points.length <= maxPoints) return points;
  const step = Math.ceil(points.length / maxPoints);
  const out: GeoPoint[] = [];
  for (let i = 0; i < points.length; i += step) out.push(points[i]);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/**
 * Pendiente máxima robusta: se calcula en ventanas de 100 m y se toma el
 * percentil 99 para descartar picos de ruido del GPS (en vez del máximo bruto).
 */
function robustMaxGrade(points: RoutePoint[], windowM = 100, percentile = 0.99): number {
  if (points.length < 2) return 0;
  const grades: number[] = [];
  let j = 1;
  for (let i = 0; i < points.length - 1; i++) {
    if (j < i + 1) j = i + 1;
    while (j < points.length - 1 && points[j].distance - points[i].distance < windowM) j++;
    const run = points[j].distance - points[i].distance;
    if (run > 10) grades.push(((points[j].ele - points[i].ele) / run) * 100);
  }
  if (!grades.length) return 0;
  grades.sort((a, b) => a - b);
  const value = grades[Math.min(grades.length - 1, Math.floor((grades.length - 1) * percentile))];
  return clamp(value, 0, 30);
}

/**
 * Convierte puntos GPS crudos en una RouteData lista para usar:
 * distancia acumulada, pendiente suavizada, desnivel y estadísticas.
 */
export function buildRoute(params: {
  id: string;
  name: string;
  description?: string;
  source: RouteSource;
  points: GeoPoint[];
  createdAt?: number;
}): RouteData {
  const raw = downsample(params.points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)));
  const points: RoutePoint[] = [];
  let distance = 0;
  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    if (i > 0) distance += haversine(raw[i - 1], p);
    points.push({ ...p, ele: Number.isFinite(p.ele) ? p.ele : 0, distance, grade: 0 });
  }

  // Pendiente suavizada en una ventana de ~40 m para evitar ruido del GPS.
  const windowM = 40;
  for (let i = 0; i < points.length; i++) {
    const here = points[i];
    let j = i;
    while (j < points.length - 1 && points[j].distance - here.distance < windowM) j++;
    const other = points[j];
    const run = other.distance - here.distance;
    const rise = other.ele - here.ele;
    here.grade = run > 1 ? clamp((rise / run) * 100, -30, 30) : 0;
  }

  const total = points.length ? points[points.length - 1].distance : 0;

  // Desnivel con elevación suavizada (ventana de 5 puntos en rutas densas, de 3
  // en archivos con puntos muy espaciados) para no sumar el ruido del GPS.
  const spacing = total / Math.max(1, points.length - 1);
  const radius = spacing > 40 ? 1 : 2;
  let gain = 0;
  let loss = 0;
  let previousSmoothed: number | null = null;
  for (let i = 0; i < points.length; i++) {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(points.length - 1, i + radius); j++) {
      sum += points[j].ele;
      n++;
    }
    const smoothed = sum / n;
    if (previousSmoothed !== null) {
      const delta = smoothed - previousSmoothed;
      if (delta > 0) gain += delta;
      else loss -= delta;
    }
    previousSmoothed = smoothed;
  }

  // Pendiente media de subida: desnivel positivo / distancia. Para rutas
  // circulares el desnivel neto sería 0 y no representaría el esfuerzo real.
  const avgGrade = total > 0 ? (gain / total) * 100 : 0;
  const maxGrade = robustMaxGrade(points);

  return {
    id: params.id,
    name: params.name,
    description: params.description,
    source: params.source,
    points,
    distance: total,
    elevationGain: Math.round(gain),
    elevationLoss: Math.round(loss),
    maxGrade: Math.round(maxGrade * 10) / 10,
    avgGrade: Math.round(avgGrade * 10) / 10,
    createdAt: params.createdAt ?? Date.now(),
  };
}

/** Índice del punto inmediatamente anterior a una distancia dada (búsqueda binaria). */
export function indexAtDistance(route: RouteData, distance: number): number {
  const pts = route.points;
  if (pts.length < 2) return 0;
  const d = clamp(distance, 0, route.distance);
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].distance <= d) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface RoutePosition {
  lat: number;
  lng: number;
  ele: number;
  grade: number;
  index: number;
}

/** Posición interpolada sobre la ruta a una distancia concreta. */
export function positionAtDistance(route: RouteData, distance: number): RoutePosition {
  const pts = route.points;
  if (!pts.length) return { lat: 0, lng: 0, ele: 0, grade: 0, index: 0 };
  if (pts.length === 1) {
    const p = pts[0];
    return { lat: p.lat, lng: p.lng, ele: p.ele, grade: p.grade, index: 0 };
  }
  const i = indexAtDistance(route, distance);
  const a = pts[i];
  const b = pts[Math.min(i + 1, pts.length - 1)];
  const span = b.distance - a.distance;
  const t = span > 0 ? clamp((distance - a.distance) / span, 0, 1) : 0;
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
    ele: a.ele + (b.ele - a.ele) * t,
    grade: a.grade + (b.grade - a.grade) * t,
    index: i,
  };
}

/** Pendiente media en la ventana [distance, distance + window]. */
export function gradeInWindow(route: RouteData, distance: number, windowM: number): number {
  const end = Math.min(distance + windowM, route.distance);
  if (end - distance < 1) return 0;
  const a = positionAtDistance(route, distance);
  const b = positionAtDistance(route, end);
  return ((b.ele - a.ele) / (end - distance)) * 100;
}

/** Desnivel positivo restante desde una distancia hasta el final. */
export function remainingElevationGain(route: RouteData, distance: number): number {
  const start = indexAtDistance(route, distance);
  let gain = 0;
  for (let i = start + 1; i < route.points.length; i++) {
    const delta = route.points[i].ele - route.points[i - 1].ele;
    if (delta > 0) gain += delta;
  }
  return gain;
}

/** Estimación de tiempo restante a una velocidad media dada (km/h). */
export function estimateRemainingTime(route: RouteData, distance: number, speedKmh: number): number {
  const remaining = Math.max(0, route.distance - distance);
  if (speedKmh <= 0.5) return Number.POSITIVE_INFINITY;
  return (remaining / 1000 / speedKmh) * 3600;
}

/** Punto de la ruta más cercano a una coordenada (para recortar rutas). */
export function nearestRouteDistance(route: RouteData, lat: number, lng: number): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const p of route.points) {
    const d = haversine({ lat, lng }, p);
    if (d < bestDist) {
      bestDist = d;
      best = p.distance;
    }
  }
  return best;
}

/** Recorta una ruta entre dos distancias (útil para repetir tramos). */
export function sliceRoute(route: RouteData, from: number, to: number): RouteData {
  const points = route.points.filter(p => p.distance >= from && p.distance <= to);
  const base = points.length ? points[0].distance : 0;
  const shifted = points.map(p => ({ ...p, distance: p.distance - base }));
  const total = shifted.length ? shifted[shifted.length - 1].distance : 0;
  let gain = 0;
  for (let i = 1; i < shifted.length; i++) {
    const d = shifted[i].ele - shifted[i - 1].ele;
    if (d > 0) gain += d;
  }
  return {
    ...route,
    points: shifted,
    distance: total,
    elevationGain: Math.round(gain),
    elevationLoss: 0,
    maxGrade: shifted.reduce((m, p) => Math.max(m, p.grade), 0),
  };
}

/** Elevaciones mínima y máxima (para escalar el perfil). */
export function elevationBounds(route: RouteData): { min: number; max: number } {
  if (!route.points.length) return { min: 0, max: 1 };
  let min = Infinity;
  let max = -Infinity;
  for (const p of route.points) {
    if (p.ele < min) min = p.ele;
    if (p.ele > max) max = p.ele;
  }
  if (max - min < 1) max = min + 1;
  return { min, max };
}
