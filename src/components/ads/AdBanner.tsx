import { useEffect, useRef } from 'react';
import { AD_CONFIG, AD_ALLOWED_VIEWS } from '@/config/ads';
import { ENV } from '@/config/env';
import { useConsentStore } from '@/store/useConsentStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useAppStore } from '@/store/useAppStore';
import { loadAdsense, pushAd } from '@/services/ads/adsense';

/**
 * Anuncio discreto de AdSense.
 * Sólo se renderiza en Dashboard y Resumen post-sesión, y únicamente con
 * consentimiento publicitario. Nunca dentro de la sesión ni en modales.
 */
export function AdBanner({ className = '' }: { className?: string }) {
  const view = useAppStore(s => s.view);
  const consent = useConsentStore(s => s.consent);
  const settings = useSettingsStore(s => s.settings);
  const insRef = useRef<HTMLModElement | null>(null);
  const pushed = useRef(false);
  const lastKey = useRef('');

  const client = settings.adsenseClientId || AD_CONFIG.adClient || ENV.adsenseClientId;
  const slot = settings.adsenseSlotId || AD_CONFIG.adSlot || ENV.adsenseSlotId;
  const allowed =
    AD_CONFIG.enabled && (AD_ALLOWED_VIEWS as readonly string[]).includes(view) && !!consent.decidedAt && consent.ads;
  const configured = !!client && !!slot;

  useEffect(() => {
    if (!allowed || !configured) return;
    const key = `${client}:${slot}`;
    if (lastKey.current !== key) {
      lastKey.current = key;
      pushed.current = false;
    }
    loadAdsense(client);
    if (insRef.current && !pushed.current) {
      pushed.current = true;
      pushAd();
    }
  }, [allowed, configured, client, slot]);

  if (!allowed || !configured) return null;

  return (
    <div
      className={`overflow-hidden rounded-2xl border border-cockpit-700/50 bg-cockpit-900/40 px-3 py-2 ${className}`}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-slate-500">Publicidad</span>
        <span className="text-[0.625rem] text-slate-500">Google AdSense</span>
      </div>
      <ins
        ref={insRef}
        key={`${client}-${slot}`}
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format={AD_CONFIG.format}
        data-full-width-responsive={String(AD_CONFIG.responsive)}
      />
    </div>
  );
}
