import { describe, expect, it } from 'vitest';
import {
  buildRoute,
  elevationBounds,
  gradeInWindow,
  haversine,
  indexAtDistance,
  positionAtDistance,
  remainingElevationGain,
  sliceRoute,
} from './geo';

const points = [
  { lat: 43.0, lng: -2.0, ele: 100 },
  { lat: 43.001, lng: -2.0, ele: 110 },
  { lat: 43.002, lng: -2.0, ele: 105 },
  { lat: 43.003, lng: -2.0, ele: 120 },
];

describe('geo', () => {
  it('haversine mide distancias razonables', () => {
    const d = haversine({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
    expect(haversine({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
  });

  it('buildRoute acumula distancia y desnivel', () => {
    const route = buildRoute({ id: 'r', name: 'Test', source: 'gpx', points });
    expect(route.points).toHaveLength(4);
    expect(route.distance).toBeGreaterThan(300);
    expect(route.points[3].distance).toBeCloseTo(route.distance, 5);
    expect(route.elevationGain).toBeGreaterThan(0);
  });

  it('interpola la posición y localiza el índice', () => {
    const route = buildRoute({ id: 'r', name: 'Test', source: 'gpx', points });
    const mid = positionAtDistance(route, route.distance / 2);
    expect(mid.lat).toBeGreaterThan(43.0);
    expect(indexAtDistance(route, route.distance)).toBe(route.points.length - 1);
    expect(positionAtDistance(route, -100).index).toBe(0);
  });

  it('calcula pendiente en ventana y desnivel restante', () => {
    const route = buildRoute({ id: 'r', name: 'Test', source: 'gpx', points });
    expect(typeof gradeInWindow(route, 0, 100)).toBe('number');
    expect(remainingElevationGain(route, 0)).toBeGreaterThanOrEqual(0);
  });

  it('recorta rutas y calcula límites de elevación', () => {
    const route = buildRoute({ id: 'r', name: 'Test', source: 'gpx', points });
    const sliced = sliceRoute(route, route.points[1].distance, route.points[2].distance);
    expect(sliced.points[0].distance).toBe(0);
    expect(sliced.distance).toBeLessThan(route.distance);
    const bounds = elevationBounds(route);
    expect(bounds.max).toBeGreaterThan(bounds.min);
  });
});
