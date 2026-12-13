import { useEffect, useState } from 'react';
import { Github, Mail, ShieldCheck } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { APP } from '@/config/app';
import { useConsentStore } from '@/store/useConsentStore';
import { useAppStore } from '@/store/useAppStore';

export function CookieSettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { consent, decide, resetConsent } = useConsentStore();
  const [ads, setAds] = useState(consent.ads);
  const [analytics, setAnalytics] = useState(consent.analytics);
  const setView = useAppStore(s => s.setView);

  useEffect(() => {
    if (open) {
      setAds(consent.ads);
      setAnalytics(consent.analytics);
    }
  }, [open, consent.ads, consent.analytics]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Privacidad y cookies"
      subtitle="Tú decides qué se carga en tu navegador"
      size="md"
      footer={
        <div className="flex items-center justify-between gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              resetConsent();
              onClose();
            }}
          >
            Restablecer
          </Button>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                decide({ ads, analytics });
                onClose();
              }}
            >
              Guardar
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="rounded-xl border border-cockpit-700 bg-cockpit-850/60 p-3">
          <p className="text-xs font-medium text-slate-200">Necesarias (siempre activas)</p>
          <p className="mt-1 text-[0.6875rem] leading-relaxed text-slate-500">
            Almacenamiento local de tu perfil, rutas, entrenamientos, historial, logros y ajustes en IndexedDB. No se
            envía nada a ningún servidor.
          </p>
        </div>
        <label className="flex items-start gap-3 rounded-xl border border-cockpit-700 bg-cockpit-850/60 p-3">
          <input
            type="checkbox"
            checked={ads}
            onChange={e => setAds(e.target.checked)}
            className="mt-1 accent-accent"
          />
          <span>
            <span className="block text-xs font-medium text-slate-200">Publicidad (Google AdSense)</span>
            <span className="mt-1 block text-[0.6875rem] leading-relaxed text-slate-500">
              Muestra anuncios discretos sólo en el inicio y en el resumen post-sesión. Nunca durante el entrenamiento.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 rounded-xl border border-cockpit-700 bg-cockpit-850/60 p-3">
          <input
            type="checkbox"
            checked={analytics}
            onChange={e => setAnalytics(e.target.checked)}
            className="mt-1 accent-accent"
          />
          <span>
            <span className="block text-xs font-medium text-slate-200">Medición</span>
            <span className="mt-1 block text-[0.6875rem] leading-relaxed text-slate-500">
              Reservado para futuras métricas agregadas. Actualmente KmsEnCasa no carga ninguna analítica de terceros.
            </span>
          </span>
        </label>
        <button
          onClick={() => {
            onClose();
            setView('legal');
          }}
          className="text-xs text-accent hover:underline"
        >
          Leer la política de privacidad completa →
        </button>
      </div>
    </Modal>
  );
}

export function AboutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={`Acerca de ${APP.name}`} size="sm">
      <div className="space-y-4 text-sm text-slate-400">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-2xl">🚴</div>
          <div>
            <p className="font-semibold text-slate-100">{APP.name}</p>
            <p className="text-xs text-slate-500">Versión {APP.version} · Simulador indoor</p>
          </div>
        </div>
        <p className="text-xs leading-relaxed">
          Simulador y controlador de rodillos interactivos con Web Bluetooth, rutas GPX/FIT/TCX, entrenamientos
          estructurados, fantasmas personales, logros y backups cifrados. Funciona 100% en el navegador.
        </p>
        <div className="space-y-1.5 text-xs">
          <p>
            Desarrollado por <span className="text-slate-200">{APP.developer}</span>
          </p>
          <a className="flex items-center gap-2 text-accent hover:underline" href={`mailto:${APP.email}`}>
            <Mail size={13} /> {APP.email}
          </a>
          <a
            className="flex items-center gap-2 text-accent hover:underline"
            href={APP.portfolio}
            target="_blank"
            rel="noreferrer"
          >
            <Github size={13} /> {APP.portfolio}
          </a>
          <a
            className="flex items-center gap-2 text-accent hover:underline"
            href={APP.medidasBiciPlus}
            target="_blank"
            rel="noreferrer"
          >
            <ShieldCheck size={13} /> Medidas Bici Plus (otra app de {APP.developer})
          </a>
        </div>
        <p className="text-[0.625rem] leading-relaxed text-slate-500">
          KmsEnCasa no está afiliada a Zwift, Garmin, Strava ni a ningún fabricante de rodillos. Las marcas pertenecen a
          sus titulares.
        </p>
      </div>
    </Modal>
  );
}
