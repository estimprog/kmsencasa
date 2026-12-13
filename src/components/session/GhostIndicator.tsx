import { Ghost } from 'lucide-react';
import { useSessionStore } from '@/store/useSessionStore';
import { formatGhostDelta } from '@/lib/ghost';
import { formatDuration } from '@/lib/utils';
import { cn } from '@/lib/utils';

/** Comparativa en directo contra tu mejor marca (fantasma) en la ruta. */
export function GhostIndicator() {
  const ghost = useSessionStore(s => s.ghost);
  const delta = useSessionStore(s => s.ghostDelta);
  const ghostTime = useSessionStore(s => s.ghostTime);
  const elapsed = useSessionStore(s => s.elapsed);
  const route = useSessionStore(s => s.route);

  // En sesión libre sin ruta no tiene sentido mostrar "Sin fantasma".
  if (!ghost && !route) return null;

  if (!ghost) {
    return (
      <div className="panel flex items-center gap-3 p-3">
        <Ghost size={18} className="text-slate-600" />
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-300">Sin fantasma</p>
          <p className="truncate text-[0.625rem] text-slate-500">Completa la ruta para guardar tu mejor tiempo.</p>
        </div>
      </div>
    );
  }

  const unknown = delta === null;
  const ahead = !unknown && (delta as number) <= 0;
  return (
    <div
      className={cn(
        'panel p-3',
        unknown ? 'border-cockpit-700' : ahead ? 'border-emerald-500/25' : 'border-amber-500/20',
      )}
    >
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'flex h-9 w-9 items-center justify-center rounded-lg',
            unknown
              ? 'bg-cockpit-800 text-slate-500'
              : ahead
                ? 'bg-emerald-500/10 text-emerald-300'
                : 'bg-amber-500/10 text-amber-300',
          )}
        >
          <Ghost size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="label">Fantasma · mejor marca</div>
          <div
            className={cn(
              'numeric text-xl font-bold leading-tight',
              unknown ? 'text-slate-400' : ahead ? 'text-emerald-300' : 'text-amber-300',
            )}
          >
            {formatGhostDelta(delta)}
            <span className="ml-1 text-[0.625rem] font-medium text-slate-500">
              {unknown ? 'comparando…' : ahead ? 'por delante' : 'por detrás'}
            </span>
          </div>
        </div>
        <div className="text-right text-[0.625rem] text-slate-500">
          <div>Fantasma {ghostTime !== null ? formatDuration(ghostTime) : '--'}</div>
          <div>Tú {formatDuration(elapsed)}</div>
          <div>Récord {formatDuration(ghost.duration)}</div>
        </div>
      </div>
    </div>
  );
}
