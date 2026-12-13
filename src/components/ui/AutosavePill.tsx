import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Píldora común de estado de autoguardado (Ajustes y Perfil). */
export function AutosavePill({ status, message }: { status: AutosaveStatus; message?: string }) {
  if (status === 'idle') return null;
  const config = {
    saving: {
      icon: <Loader2 size={11} className="animate-spin" />,
      text: message ?? 'Guardando…',
      tone: 'border-accent/30 bg-accent/10 text-accent-soft',
    },
    saved: {
      icon: <CheckCircle2 size={11} />,
      text: message ?? 'Guardado en tu navegador',
      tone: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    },
    error: {
      icon: <AlertTriangle size={11} />,
      text: message ?? 'Revisa los valores',
      tone: 'border-red-500/30 bg-red-500/10 text-red-300',
    },
  }[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.625rem] font-medium',
        config.tone,
      )}
    >
      {config.icon}
      {config.text}
    </span>
  );
}
