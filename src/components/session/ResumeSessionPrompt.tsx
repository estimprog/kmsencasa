import { useEffect, useState } from 'react';
import { History, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { clearActiveSession, loadActiveSession, type SavedSession } from '@/services/session/recovery';
import { useSessionStore } from '@/store/useSessionStore';
import { useAppStore } from '@/store/useAppStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { formatDistance, formatDuration } from '@/lib/utils';

/**
 * Aviso para reanudar una sesión que quedó a medias por una recarga o cierre
 * de la pestaña. Sólo aparece fuera de una sesión activa.
 */
export function ResumeSessionPrompt() {
  const [saved, setSaved] = useState<SavedSession | null>(null);
  const active = useSessionStore(s => s.active);
  const units = useSettingsStore(s => s.settings.units);
  const toast = useAppStore(s => s.toast);

  useEffect(() => {
    void loadActiveSession()
      .then(setSaved)
      .catch(() => undefined);
  }, []);

  if (!saved || active) return null;

  const resume = () => {
    const ok = useSessionStore.getState().resumeSession(saved);
    if (!ok) {
      toast('La ruta o el entrenamiento de esa sesión ya no existe.', 'warning');
      setSaved(null);
      void clearActiveSession();
      return;
    }
    void clearActiveSession();
    setSaved(null);
    useAppStore.getState().setView('session');
  };

  const discard = () => {
    setSaved(null);
    void clearActiveSession();
  };

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3">
      <History size={16} className="text-accent" />
      <div className="min-w-0 flex-1 text-xs text-slate-300">
        Tienes una sesión sin terminar: <strong>{formatDuration(saved.elapsed)}</strong> ·{' '}
        {formatDistance(saved.distance, units)}
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" onClick={discard}>
          <Trash2 size={13} /> Descartar
        </Button>
        <Button size="sm" variant="primary" onClick={resume}>
          <Play size={13} /> Reanudar
        </Button>
      </div>
    </div>
  );
}
