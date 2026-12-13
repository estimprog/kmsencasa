import { Minus, Pause, Play, Plus } from 'lucide-react';
import { useSessionStore } from '@/store/useSessionStore';
import { cn } from '@/lib/utils';

/**
 * Barra de control fija en móvil: lo que se usa mientras se rueda queda al
 * alcance del pulgar en lugar de quedar bajo los paneles del aside.
 */
export function SessionMobileBar() {
  const paused = useSessionStore(s => s.paused);
  const togglePause = useSessionStore(s => s.togglePause);
  const nudgePower = useSessionStore(s => s.nudgePower);
  const shiftGear = useSessionStore(s => s.shiftGear);
  const gearIndex = useSessionStore(s => s.gearIndex);
  const gearCount = useSessionStore(s => s.gearCount);
  const controlMode = useSessionStore(s => s.controlMode);

  const base =
    'touch-target flex h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-cockpit-600 bg-cockpit-800 text-[0.6875rem] font-medium text-slate-200 active:scale-95';

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-1.5 border-t border-cockpit-700/70 bg-cockpit-950/95 px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      <button
        onClick={togglePause}
        aria-label={paused ? 'Reanudar la sesión' : 'Pausar la sesión'}
        className={cn(base, 'flex-1', paused ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : '')}
      >
        {paused ? <Play size={16} /> : <Pause size={16} />}
        {paused ? 'Seguir' : 'Pausa'}
      </button>
      <button
        onClick={() => shiftGear(-1)}
        disabled={gearIndex <= 1}
        aria-label="Bajar marcha"
        className={cn(base, 'disabled:opacity-30')}
      >
        <Minus size={14} /> M
      </button>
      <button
        onClick={() => shiftGear(1)}
        disabled={gearIndex >= gearCount}
        aria-label="Subir marcha"
        className={cn(base, 'disabled:opacity-30')}
      >
        <Plus size={14} /> M
      </button>
      {controlMode === 'erg' ? (
        <>
          <button onClick={() => nudgePower(-10)} aria-label="Bajar 10 vatios" className={base}>
            <Minus size={14} /> 10
          </button>
          <button onClick={() => nudgePower(10)} aria-label="Subir 10 vatios" className={base}>
            <Plus size={14} /> 10
          </button>
        </>
      ) : null}
    </div>
  );
}
