import { useEffect, useRef } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { useSessionStore } from '@/store/useSessionStore';
import type { AppView } from '@/types';

/** Secuencias estilo Gmail: «g» y luego la letra del destino. */
const SEQUENCE: Record<string, AppView> = {
  d: 'dashboard',
  r: 'routes',
  w: 'workouts',
  h: 'history',
  l: 'achievements',
  s: 'settings',
  a: 'help',
};

/**
 * Atajos globales de navegación (fuera de una sesión activa): g+d Inicio,
 * g+r Rutas, g+w Entrenamientos, g+h Historial, g+l Logros, g+s Ajustes,
 * g+a Ayuda.
 */
export function useGlobalShortcuts(): void {
  const pending = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (useSessionStore.getState().active) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (target?.isContentEditable) return;

      const key = event.key.toLowerCase();
      if (pending.current !== null) {
        window.clearTimeout(pending.current);
        pending.current = null;
        const view = SEQUENCE[key];
        if (view) {
          event.preventDefault();
          useAppStore.getState().setView(view);
        }
        return;
      }
      if (key === 'g') {
        pending.current = window.setTimeout(() => {
          pending.current = null;
        }, 1000);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (pending.current !== null) window.clearTimeout(pending.current);
    };
  }, []);
}
