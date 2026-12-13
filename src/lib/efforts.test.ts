import { describe, expect, it } from 'vitest';
import { bestAveragePower, estimatedFtpFrom20Min } from './efforts';

describe('efforts', () => {
  it('no encuentra esfuerzos sin datos suficientes', () => {
    expect(bestAveragePower([], 60)).toBeNull();
    expect(bestAveragePower([{ t: 0, power: 100 }], 60)).toBeNull();
    expect(
      bestAveragePower(
        [
          { t: 0, power: 100 },
          { t: 10, power: 100 },
        ],
        0,
      ),
    ).toBeNull();
  });

  it('encuentra la mejor ventana en series constantes', () => {
    const samples = Array.from({ length: 120 }, (_, t) => ({ t, power: 200 }));
    const best = bestAveragePower(samples, 60);
    expect(best?.watts).toBe(200);
    expect(best!.endT - best!.startT).toBeGreaterThanOrEqual(59);
  });

  it('detecta el pico dentro de la serie', () => {
    const samples = Array.from({ length: 200 }, (_, t) => ({ t, power: t < 100 ? 100 : 300 }));
    expect(bestAveragePower(samples, 60)?.watts).toBe(300);
  });

  it('estima el FTP al 95 % del mejor esfuerzo de 20 min', () => {
    expect(estimatedFtpFrom20Min(300)).toBe(285);
    expect(estimatedFtpFrom20Min(0)).toBe(0);
  });
});
