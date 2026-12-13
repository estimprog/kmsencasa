import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Lista virtualizada simple para filas de altura fija: sólo pinta las filas
 * visibles (más un margen), así el historial con miles de sesiones no crea
 * miles de nodos DOM ni bloquea el scroll.
 */
export function VirtualList<T>({
  items,
  rowHeight,
  maxHeight,
  renderRow,
  overscan = 4,
  className,
  ariaLabel,
}: {
  items: T[];
  rowHeight: number;
  maxHeight: number;
  renderRow: (item: T, index: number) => ReactNode;
  overscan?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(maxHeight);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setHeight(el.clientHeight || maxHeight);
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [maxHeight]);

  const total = items.length;
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(total, Math.ceil((scrollTop + height) / rowHeight) + overscan);

  return (
    <div
      ref={ref}
      onScroll={e => setScrollTop(e.currentTarget.scrollTop)}
      style={{ maxHeight }}
      className={className ?? 'overflow-y-auto'}
      role="list"
      aria-label={ariaLabel}
    >
      <div style={{ height: total * rowHeight, position: 'relative' }}>
        <div style={{ position: 'absolute', top: start * rowHeight, left: 0, right: 0 }}>
          {items.slice(start, end).map((item, i) => renderRow(item, start + i))}
        </div>
      </div>
    </div>
  );
}
