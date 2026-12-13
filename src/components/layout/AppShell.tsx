import { useEffect, useRef, type ReactNode } from 'react';
import { Bike, CircleHelp, Play, Radio, Settings2 } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Footer } from './Footer';
import { CookieBanner } from './CookieBanner';
import { ToastContainer } from './ToastContainer';
import { GlobalModals } from './GlobalModals';
import { CompatibilityNotice } from './CompatibilityNotice';
import { UpdateBanner } from './UpdateBanner';
import { SensorStatusPills } from '@/components/sensors/SensorStatusPills';
import { ProfileSwitcher } from '@/components/profiles/ProfileSwitcher';
import { ResumeSessionPrompt } from '@/components/session/ResumeSessionPrompt';
import { useAppStore } from '@/store/useAppStore';
import { launchSession } from '@/hooks/useSessionEngine';
import { cn } from '@/lib/utils';
import type { AppView } from '@/types';
import { NavChip } from '@/components/ui/NavLink';

const TITLES: Record<AppView, string> = {
  dashboard: 'Inicio',
  routes: 'Rutas',
  workouts: 'Entrenamientos',
  history: 'Historial',
  achievements: 'Logros',
  profile: 'Perfil',
  settings: 'Ajustes',
  help: 'Ayuda',
  session: 'Sesión',
  summary: 'Resumen',
  legal: 'Privacidad y legal',
};

const MOBILE_NAV: Array<{ view: AppView; label: string }> = [
  { view: 'dashboard', label: 'Inicio' },
  { view: 'routes', label: 'Rutas' },
  { view: 'workouts', label: 'Entrenamientos' },
  { view: 'history', label: 'Historial' },
  { view: 'achievements', label: 'Logros' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const view = useAppStore(s => s.view);
  const setView = useAppStore(s => s.setView);
  const openModal = useAppStore(s => s.openModal);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    document.title = `${TITLES[view]} · KmsEnCasa`;
    // Mueve el foco al contenido sólo si el usuario no estaba interactuando
    // con un control (evita robar el foco a quien escribe).
    if (document.activeElement === document.body) mainRef.current?.focus();
  }, [view]);

  if (view === 'session') {
    return (
      <div className="min-h-screen bg-cockpit-950">
        {/* Mismo landmark que en el resto de vistas: el skip link apunta a #main. */}
        <main id="main" ref={mainRef} tabIndex={-1} className="focus:outline-none">
          {children}
        </main>
        <ToastContainer />
        <GlobalModals />
      </div>
    );
  }

  return (
    <div className="min-h-screen md:pl-60">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[1600] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-cockpit-950"
      >
        Saltar al contenido
      </a>
      <Sidebar />
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-cockpit-700/60 bg-cockpit-950/85 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 md:px-8">
            <button onClick={() => setView('dashboard')} className="flex items-center gap-2 md:hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Bike size={18} />
              </span>
              <span className="text-sm font-bold text-white">KmsEnCasa</span>
            </button>
            <div className="hidden md:block">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-slate-400">KmsEnCasa</p>
              <h1 className="text-sm font-semibold text-slate-200">{TITLES[view]}</h1>
            </div>
            <div className="ml-auto flex items-center gap-3">
              <div className="hidden xl:block">
                <SensorStatusPills compact />
              </div>
              <button
                onClick={() => launchSession({ mode: 'free' })}
                className={cn(
                  'focus-ring touch-target flex min-h-[48px] items-center gap-1.5 rounded-full bg-accent px-3 text-sm font-semibold text-cockpit-950 hover:bg-accent-soft lg:px-5',
                )}
                aria-label="Iniciar sesión libre"
              >
                <Play size={14} /> <span className="hidden lg:inline">Sesión libre</span>
              </button>
              <button
                onClick={() => openModal('sensors')}
                className="focus-ring touch-target flex h-8 w-8 items-center justify-center rounded-full border border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-accent xl:hidden"
                aria-label="Sensores"
              >
                <Radio size={14} />
              </button>
              <button
                onClick={() => setView('settings')}
                className="focus-ring touch-target flex h-8 w-8 items-center justify-center rounded-full border border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-accent"
                aria-label="Ajustes"
              >
                <Settings2 size={14} />
              </button>
              <button
                onClick={() => setView('help')}
                className="focus-ring touch-target flex h-8 w-8 items-center justify-center rounded-full border border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-accent md:hidden"
                aria-label="Ayuda"
              >
                <CircleHelp size={14} />
              </button>
              <ProfileSwitcher />
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto px-4 pb-2 md:hidden">
            {MOBILE_NAV.map(item => (
              <NavChip key={item.view} active={view === item.view} onClick={() => setView(item.view)}>
                {item.label}
              </NavChip>
            ))}
          </div>
        </header>

        {/* Un único slot de avisos: se muestra el más prioritario (compatibilidad
            antes que versión) en lugar de apilarlos. */}
        <div className="[&>*+*]:hidden">
          <CompatibilityNotice />
          <UpdateBanner />
        </div>
        <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 px-4 py-5 focus:outline-none md:px-8 md:py-7">
          <ResumeSessionPrompt />
          {children}
        </main>
        <Footer />
      </div>
      <CookieBanner />
      <ToastContainer />
      <GlobalModals />
    </div>
  );
}
