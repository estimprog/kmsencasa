import { useState } from 'react';
import { DownloadCloud, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { Spinner } from '@/components/ui/Spinner';
import { useAppUpdate } from '@/hooks/useAppUpdate';

/**
 * Aviso de nueva versión. Sólo se muestra fuera de una sesión activa
 * (AppShell no lo renderiza en la pantalla de entrenamiento) y nunca actualiza
 * sin que el usuario pulse el botón.
 */
export function UpdateBanner() {
  const { updateAvailable, newVersion, updating, error, applyUpdate } = useAppUpdate();
  const [dismissed, setDismissed] = useState(false);

  if (!updateAvailable || dismissed) return null;

  return (
    <div className="px-4 pt-3 md:px-8">
      <div className="flex flex-col gap-2 rounded-xl border border-accent/30 bg-accent/5 px-3.5 py-2.5 sm:flex-row sm:items-center">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
          <DownloadCloud size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-200">
            Hay una nueva versión de KmsEnCasa disponible{newVersion ? ` (v${newVersion})` : ''}.
          </p>
          <p className="text-[0.6875rem] leading-relaxed text-slate-500">
            No se actualizará sola. Termina o guarda tu sesión y pulsa actualizar cuando quieras.
          </p>
          {error ? <p className="mt-0.5 text-[0.625rem] text-red-300">No se pudo actualizar: {error}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button size="sm" variant="primary" disabled={updating} onClick={() => void applyUpdate()}>
            {updating ? <Spinner size={13} /> : <DownloadCloud size={13} />}
            {updating ? 'Actualizando…' : 'Actualizar ahora'}
          </Button>
          <button
            onClick={() => setDismissed(true)}
            aria-label="Posponer actualización"
            className="touch-target rounded-lg p-1.5 text-slate-400 hover:bg-cockpit-800 hover:text-slate-200"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
