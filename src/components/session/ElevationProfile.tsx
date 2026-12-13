import { useEffect, useMemo, useRef, useState } from 'react';
import type { RouteData } from '@/types';
import { cn } from '@/lib/utils';
import { elevationBounds } from '@/lib/geo';
import { ACCENT } from '@/lib/colors';

/**
 * Perfil de altitud dibujado en Canvas (alto rendimiento, se actualiza a 4 Hz
 * durante la sesión). Muestra la ruta completa, la ventana de vista previa de
 * 1 km, la posición actual y el fantasma.
 */
export function ElevationProfile({
  route,
  distance,
  ghostDistance,
  height = 260,
  previewWindow = 1000,
  className,
}: {
  route: RouteData;
  distance: number;
  ghostDistance?: number | null;
  height?: number;
  previewWindow?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const bounds = useMemo(() => elevationBounds(route), [route]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      setWidth(Math.max(0, Math.floor(entries[0].contentRect.width)));
    });
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || route.points.length < 2) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padTop = 10;
    const padBottom = 20;
    const plotH = height - padTop - padBottom;
    let min = Infinity;
    let max = -Infinity;
    for (const p of route.points) {
      if (p.ele < min) min = p.ele;
      if (p.ele > max) max = p.ele;
    }
    const span = Math.max(1, max - min);
    const total = route.distance || 1;
    const x = (d: number) => (d / total) * width;
    const y = (ele: number) => padTop + (1 - (ele - min) / span) * plotH;

    const step = Math.max(1, Math.ceil(route.points.length / Math.max(200, width)));
    const sampled = route.points.filter((_, i) => i % step === 0 || i === route.points.length - 1);

    // Rejilla horizontal
    ctx.strokeStyle = 'rgba(148,163,184,0.10)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gy = padTop + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    // Ventana de vista previa
    const previewStart = Math.min(distance, total);
    const previewEnd = Math.min(previewStart + previewWindow, total);
    if (previewEnd > previewStart) {
      ctx.fillStyle = 'rgba(34,211,238,0.09)';
      ctx.fillRect(x(previewStart), padTop, Math.max(1, x(previewEnd) - x(previewStart)), plotH);
      ctx.strokeStyle = 'rgba(34,211,238,0.40)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x(previewStart), padTop);
      ctx.lineTo(x(previewStart), padTop + plotH);
      ctx.moveTo(x(previewEnd), padTop);
      ctx.lineTo(x(previewEnd), padTop + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Área
    const gradient = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    gradient.addColorStop(0, 'rgba(34,211,238,0.32)');
    gradient.addColorStop(1, 'rgba(34,211,238,0.02)');
    ctx.beginPath();
    ctx.moveTo(0, padTop + plotH);
    for (const p of sampled) ctx.lineTo(x(p.distance), y(p.ele));
    ctx.lineTo(width, padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Línea de perfil
    ctx.beginPath();
    sampled.forEach((p, i) => {
      const px = x(p.distance);
      const py = y(p.ele);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Posición actual
    const cx = x(previewStart);
    ctx.strokeStyle = 'rgba(248,250,252,0.85)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, padTop);
    ctx.lineTo(cx, padTop + plotH);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx - 4.5, padTop);
    ctx.lineTo(cx + 4.5, padTop);
    ctx.lineTo(cx, padTop + 7);
    ctx.closePath();
    ctx.fill();

    // Fantasma
    if (ghostDistance !== undefined && ghostDistance !== null) {
      const gx = x(Math.min(ghostDistance, total));
      ctx.strokeStyle = 'rgba(168,85,247,0.85)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(gx, padTop);
      ctx.lineTo(gx, padTop + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(gx, padTop + 12, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Etiquetas
    ctx.fillStyle = '#64748b';
    ctx.font = '10px ui-monospace, monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(`${Math.round(max)} m`, 6, padTop + 2);
    ctx.fillText(`${Math.round(min)} m`, 6, padTop + plotH - 12);
    for (let km = 0; km <= total / 1000; km += Math.max(1, Math.round(total / 5000))) {
      ctx.fillText(`${km} km`, Math.min(width - 26, x(km * 1000)), padTop + plotH + 5);
    }
  }, [route, distance, ghostDistance, width, height, previewWindow]);

  return (
    <div ref={containerRef} className={cn('w-full', className)} style={{ height }}>
      <p className="sr-only">
        Perfil de altitud de {route.name}: de {Math.round(bounds.min)} a {Math.round(bounds.max)} m en{' '}
        {(route.distance / 1000).toFixed(1)} km.
      </p>
      <canvas ref={canvasRef} style={{ width: '100%', height }} aria-hidden="true" />
    </div>
  );
}
