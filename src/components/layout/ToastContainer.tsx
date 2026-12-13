import { CheckCircle2, Info, TriangleAlert, XCircle, X } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  error: XCircle,
} as const;

const COLORS = {
  info: 'border-accent/30 text-accent-soft',
  success: 'border-emerald-500/30 text-emerald-300',
  warning: 'border-amber-500/30 text-amber-300',
  error: 'border-red-500/30 text-red-300',
} as const;

export function ToastContainer() {
  const toasts = useAppStore(s => s.toasts);
  const dismiss = useAppStore(s => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[1200] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map(toast => {
        const Icon = ICONS[toast.kind];
        return (
          <div
            key={toast.id}
            // Los errores se anuncian de inmediato; el resto, en modo cortés.
            role={toast.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-cockpit-900/95 px-3.5 py-3 text-xs shadow-cockpit backdrop-blur',
              COLORS[toast.kind],
            )}
          >
            <Icon size={16} className="mt-0.5 shrink-0" />
            <span className="flex-1 leading-relaxed text-slate-200">{toast.message}</span>
            <button
              onClick={() => dismiss(toast.id)}
              className="touch-target text-slate-400 hover:text-slate-200"
              aria-label="Cerrar aviso"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
