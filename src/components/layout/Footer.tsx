import { useEffect, useState } from 'react';
import { Eye, Globe, Mail, ShieldCheck } from 'lucide-react';
import { APP } from '@/config/app';
import { useAppStore } from '@/store/useAppStore';
import { cachedVisitCount, fetchVisitCount } from '@/services/visits/abacus';
import { useI18n } from '@/i18n';

let visitPromise: Promise<number | null> | null = null;

export function Footer() {
  const { t } = useI18n();
  const [visits, setVisits] = useState<number | null>(cachedVisitCount());
  const setView = useAppStore(s => s.setView);

  useEffect(() => {
    if (!visitPromise) visitPromise = fetchVisitCount();
    void visitPromise.then(count => {
      if (count !== null) setVisits(count);
    });
  }, []);

  return (
    <footer className="mt-auto border-t border-cockpit-700/50 px-4 py-5 md:px-8">
      <div className="flex flex-col gap-3 text-[0.6875rem] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium text-slate-400">
            © {new Date().getFullYear()} {APP.developer} · {APP.name}
          </span>
          <a className="inline-flex items-center gap-1 hover:text-slate-400" href={`mailto:${APP.email}`}>
            <Mail size={11} /> {APP.email}
          </a>
          <a
            className="inline-flex items-center gap-1 hover:text-slate-400"
            href={APP.website}
            target="_blank"
            rel="noreferrer"
          >
            <Globe size={11} /> {t('footer.personalSite')}
          </a>
          {visits !== null ? (
            <span className="inline-flex items-center gap-1" title="Visitas anónimas (Abacus)">
              <Eye size={11} /> {t('footer.visits')}: {visits.toLocaleString()}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button onClick={() => setView('legal')} className="inline-flex items-center gap-1 hover:text-slate-400">
            <ShieldCheck size={11} /> {t('footer.privacy')}
          </button>
          <span className="hidden text-slate-700 sm:inline">·</span>
          <button
            onClick={() => {
              window.location.hash = '/legal/terms';
            }}
            className="hover:text-slate-400"
          >
            {t('footer.terms')}
          </button>
          <span className="hidden text-slate-700 sm:inline">·</span>
          <span>{t('footer.localData')}</span>
        </div>
      </div>
    </footer>
  );
}
