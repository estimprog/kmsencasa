/**
 * Tokens de color del producto compartidos entre componentes y canvas.
 * Antes cada componente repetía los mismos literales (#22d3ee, colores por
 * tipo de bloque), lo que hacía imposible cambiarlos de forma coherente.
 */
export const ACCENT = '#22d3ee';

/** Color por tipo de bloque de entrenamiento (UI, gráficas y canvas). */
export const BLOCK_COLORS: Record<string, string> = {
  warmup: '#38bdf8',
  interval: '#f97316',
  recovery: '#22c55e',
  ramp: '#a855f7',
  cooldown: '#64748b',
  steady: '#eab308',
};
