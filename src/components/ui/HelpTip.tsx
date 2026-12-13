import { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Coords {
  left: number;
  top: number;
  width: number;
}

/**
 * Interrogante de ayuda contextual. Se muestra al pasar el ratón, al enfocar o
 * al pulsar (útil en pantallas táctiles). El tooltip se posiciona en coordenadas
 * fijas y se limita al viewport, así funciona también en móviles y TV.
 */
export function HelpTip({
  text,
  title,
  placement = 'top',
  align = 'center',
  size = 14,
  className,
}: {
  text: string;
  title?: string;
  placement?: 'top' | 'bottom';
  align?: 'center' | 'left' | 'right';
  size?: number;
  className?: string;
}) {
  const id = useId();
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const open = hover || pinned;

  // Cierra al hacer clic fuera cuando está fijado.
  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPinned(false);
    };
    const onPointer = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setPinned(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [pinned]);

  // Calcula la posición del tooltip dentro del viewport.
  useEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    const update = () => {
      const button = rootRef.current?.querySelector('button');
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const width = Math.min(256, Math.max(160, viewportWidth - 16));
      let left =
        align === 'left' ? rect.left : align === 'right' ? rect.right - width : rect.left + rect.width / 2 - width / 2;
      left = Math.max(8, Math.min(left, viewportWidth - width - 8));
      const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8;
      setCoords({ left, top, width });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, align, placement]);

  return (
    <span ref={rootRef} className={cn('relative inline-flex align-middle', className)}>
      <button
        type="button"
        aria-label={title ? `Ayuda: ${title}` : 'Ayuda'}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => {
          setHover(false);
          setPinned(false);
        }}
        onClick={e => {
          e.stopPropagation();
          setPinned(p => !p);
        }}
        className="touch-target -m-1 rounded-full p-1 text-slate-500 transition-colors hover:text-accent focus-visible:text-accent"
      >
        <HelpCircle size={size} />
      </button>
      {open && coords ? (
        <span
          role="tooltip"
          id={id}
          style={{
            position: 'fixed',
            left: coords.left,
            top: coords.top,
            width: coords.width,
            transform: placement === 'top' ? 'translateY(-100%)' : undefined,
          }}
          className="z-[1300] rounded-xl border border-accent/25 bg-cockpit-850/95 p-2.5 text-left text-[0.6875rem] font-normal normal-case leading-relaxed tracking-normal text-slate-300 shadow-cockpit backdrop-blur"
        >
          {title ? (
            <strong className="mb-0.5 block text-[0.6875rem] font-semibold text-slate-100">{title}</strong>
          ) : null}
          {text}
        </span>
      ) : null}
    </span>
  );
}
