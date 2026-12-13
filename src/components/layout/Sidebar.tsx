import { NavLink } from '@/components/ui/NavLink';
import {
  LayoutDashboard,
  Map,
  Dumbbell,
  History,
  Trophy,
  User,
  Settings,
  Bike,
  Radio,
  CircleHelp,
  ChevronRight,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useSensorStore } from '@/store/useSensorStore';
import { APP } from '@/config/app';
import { cn } from '@/lib/utils';
import { useI18n, type MessageKey } from '@/i18n';
import type { AppView } from '@/types';

/** Navegación primaria: 5 destinos (el resto vive agrupado abajo). */
const NAV: Array<{ view: AppView; labelKey: MessageKey; icon: typeof LayoutDashboard }> = [
  { view: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard },
  { view: 'routes', labelKey: 'nav.routes', icon: Map },
  { view: 'workouts', labelKey: 'nav.workouts', icon: Dumbbell },
  { view: 'history', labelKey: 'nav.history', icon: History },
  { view: 'achievements', labelKey: 'nav.achievements', icon: Trophy },
];

/** Acceso secundario (cuenta y sistema), agrupado en el pie del sidebar. */
const SECONDARY_NAV: Array<{ view: AppView; labelKey: MessageKey; icon: typeof LayoutDashboard }> = [
  { view: 'profile', labelKey: 'nav.profile', icon: User },
  { view: 'settings', labelKey: 'nav.settings', icon: Settings },
  { view: 'help', labelKey: 'nav.help', icon: CircleHelp },
];

export function Sidebar() {
  const { t } = useI18n();
  const view = useAppStore(s => s.view);
  const setView = useAppStore(s => s.setView);
  const openModal = useAppStore(s => s.openModal);
  const connected = useSensorStore(s => Object.values(s.statuses).filter(x => x.connected).length);
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-cockpit-700/60 bg-cockpit-900/60 px-3 py-5 backdrop-blur md:flex">
      <button onClick={() => setView('dashboard')} className="mb-7 flex items-center gap-3 px-2 text-left">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent ring-1 ring-accent/30">
          <Bike size={22} />
        </span>
        <span>
          <span className="block text-base font-bold tracking-tight text-white">{APP.name}</span>
          <span className="block text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-slate-400">
            {t('shell.subtitle')}
          </span>
        </span>
      </button>

      <nav className="flex-1 space-y-1">
        {NAV.map(({ view: v, labelKey, icon: Icon }) => (
          <NavLink key={v} active={view === v} onClick={() => setView(v)}>
            <Icon size={18} className={cn(view === v ? 'text-accent' : 'text-slate-500')} />
            <span>{t(labelKey)}</span>
          </NavLink>
        ))}
      </nav>

      <div className="mt-4 grid grid-cols-3 gap-1">
        {SECONDARY_NAV.map(({ view: v, labelKey, icon: Icon }) => (
          <button
            key={v}
            onClick={() => setView(v)}
            aria-pressed={view === v}
            className={cn(
              'flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[0.6875rem] transition-colors',
              view === v ? 'bg-accent/10 text-accent-soft' : 'text-slate-400 hover:bg-cockpit-800 hover:text-slate-200',
            )}
          >
            <Icon size={15} /> {t(labelKey)}
          </button>
        ))}
      </div>

      <button
        onClick={() => openModal('sensors')}
        className="group mt-3 flex cursor-pointer items-center gap-3 rounded-xl border border-cockpit-700/70 bg-cockpit-850 px-3 py-2.5 text-left transition-colors hover:border-accent/40"
      >
        <Radio size={17} className={connected ? 'text-emerald-400' : 'text-slate-500'} />
        <span className="flex-1">
          <span className="block text-xs font-medium text-slate-300">{t('shell.sensors')}</span>
          <span className="block text-[0.6875rem] text-slate-400">
            {connected
              ? t(connected === 1 ? 'shell.connectedCount' : 'shell.connectedCountPlural', { count: connected })
              : t('shell.noneConnected')}
          </span>
        </span>
        <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-emerald-400' : 'bg-slate-600')} />
        <ChevronRight
          size={14}
          className="text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </button>

      <div className="mt-4 px-2 text-[0.6875rem] leading-relaxed text-slate-400">
        <div>
          v{APP.version} · {APP.developer}
        </div>
        <div>
          <a className="hover:text-slate-400" href={APP.website} target="_blank" rel="noreferrer">
            Web personal
          </a>
        </div>
      </div>
    </aside>
  );
}
