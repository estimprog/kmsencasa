import { useState } from 'react';
import { Bluetooth, ChevronRight, Info, X } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { detectCompatibility } from '@/services/compat/compatibility';
import { useAppStore } from '@/store/useAppStore';

const DISMISS_KEY = 'kmsencasa_compat_dismissed';

/**
 * Aviso no intrusivo cuando el navegador no es 100% compatible.
 * Explica qué falta y qué posibilidades hay; se oculta durante la sesión actual.
 */
export function CompatibilityNotice() {
  const setView = useAppStore(s => s.setView);
  const view = useAppStore(s => s.view);
  const report = detectCompatibility();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const hasBluetooth = typeof navigator !== 'undefined' && !!navigator.bluetooth;
  // Aviso preventivo sólo en Inicio y sólo si el navegador no expone Web Bluetooth.
  if (dismissed || hasBluetooth || view !== 'dashboard') return null;
  const severe = report.bluetooth.level === 'none' || !report.secureContext;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignorado */
    }
    setDismissed(true);
  };

  return (
    <div className="px-4 pt-3 md:px-8">
      <div
        className={`flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center ${
          severe ? 'border-amber-500/30 bg-amber-500/5' : 'border-cockpit-700 bg-cockpit-900/60'
        }`}
      >
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${severe ? 'bg-amber-500/10 text-amber-300' : 'bg-accent/10 text-accent'}`}
        >
          {report.bluetooth.level === 'none' ? <Bluetooth size={16} /> : <Info size={16} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-slate-200">
              Compatibilidad detectada: {report.score}% · {report.verdictLabel}
            </p>
            <Badge tone={severe ? 'warning' : 'accent'}>{report.browser}</Badge>
            <Badge tone="neutral">{report.os}</Badge>
          </div>
          <p className="mt-0.5 max-w-prose text-[0.6875rem] leading-relaxed text-slate-400">
            {report.bluetooth.level === 'none'
              ? 'Este navegador no soporta Web Bluetooth: podrás usar la app en modo demo (potencia simulada), pero no conectar rodillo ni sensores. '
              : report.bluetooth.level === 'partial'
                ? 'Web Bluetooth existe pero necesitas HTTPS o localhost para usarlo. '
                : ''}
            {!report.secureContext ? 'Abre la app en un contexto seguro. ' : ''}
            Puedes seguir usando el resto de funciones.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setView('help')}>
            Ver informe <ChevronRight size={12} />
          </Button>
          <button
            onClick={dismiss}
            className="touch-target rounded-lg p-1.5 text-slate-400 hover:bg-cockpit-800 hover:text-slate-200"
            aria-label="Ocultar aviso de compatibilidad"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
