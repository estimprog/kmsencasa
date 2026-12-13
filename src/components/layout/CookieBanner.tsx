import { Cookie, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useConsentStore } from '@/store/useConsentStore';
import { useAppStore } from '@/store/useAppStore';

/**
 * Banner de consentimiento (RGPD / LSSI-CE).
 * - "Sólo necesarias": no carga AdSense ni ningún tercero opcional.
 * - "Aceptar publicidad": habilita AdSense.
 * - Nunca se muestra dentro de una sesión de entrenamiento.
 */
export function CookieBanner() {
  const view = useAppStore(s => s.view);
  const { bannerVisible, consent, decide, openSettings, closeSettings, settingsOpen } = useConsentStore();
  const [ads, setAds] = useState(consent.ads);

  useEffect(() => {
    if (!settingsOpen) return;
    setAds(consent.ads);
  }, [settingsOpen, consent.ads]);

  if (!bannerVisible || view === 'session') return null;

  return (
    <>
      {/* Reserva espacio para que la barra fija no tape el final del contenido. */}
      <div aria-hidden className="h-32" />
      <div className="fixed inset-x-0 bottom-0 z-[900] border-t border-cockpit-700/80 bg-cockpit-900/95 px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-cockpit backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 md:flex-row md:items-center">
          <Cookie size={20} className="hidden shrink-0 text-accent md:block" />
          <div className="flex-1 text-xs leading-relaxed text-slate-400">
            <p className="font-medium text-slate-200">Cookies y almacenamiento local</p>
            <p className="mt-1 max-w-prose">
              KmsEnCasa funciona con almacenamiento técnico necesario (tus datos se quedan en tu navegador). Si lo
              permites, mostramos anuncios de Google AdSense fuera de las sesiones. Puedes cambiar tu elección cuando
              quieras en{' '}
              <button className="text-accent underline-offset-2 hover:underline" onClick={openSettings}>
                Privacidad y cookies
              </button>
              .
            </p>
            {settingsOpen ? (
              <div className="mt-3 space-y-2 rounded-xl border border-cockpit-700 bg-cockpit-850 p-3">
                <label className="flex items-center gap-2 text-slate-300">
                  <input type="checkbox" checked disabled className="accent-accent" /> Necesarias (siempre activas)
                </label>
                <label className="flex items-center gap-2 text-slate-300">
                  <input
                    type="checkbox"
                    checked={ads}
                    onChange={e => setAds(e.target.checked)}
                    className="accent-accent"
                  />{' '}
                  Publicidad (Google AdSense)
                </label>
                <p className="text-[0.6875rem] text-slate-500">
                  No usamos analítica de terceros: sólo hay almacenamiento técnico necesario y, si lo aceptas,
                  publicidad.
                </p>
              </div>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {settingsOpen ? (
              <>
                <Button size="sm" variant="ghost" onClick={closeSettings}>
                  Cancelar
                </Button>
                <Button size="sm" variant="primary" onClick={() => decide({ ads, analytics: false })}>
                  Guardar elección
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" onClick={() => decide({ ads: false, analytics: false })}>
                  Sólo necesarias
                </Button>
                <Button size="sm" variant="ghost" onClick={openSettings}>
                  <Settings2 size={13} /> Configurar
                </Button>
                <Button size="sm" variant="secondary" onClick={() => decide({ ads: true, analytics: false })}>
                  Aceptar publicidad
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
