import { lazy, Suspense, useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ProfileGate } from '@/components/profiles/ProfileGate';
import { Spinner } from '@/components/ui/Spinner';
import { DashboardView } from '@/views/DashboardView';
import { WorkoutsView } from '@/views/WorkoutsView';
import { AchievementsView } from '@/views/AchievementsView';
import { ProfileView } from '@/views/ProfileView';
import { LegalView } from '@/views/LegalView';
import { HelpView } from '@/views/HelpView';
import { useAppStore } from '@/store/useAppStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useBootstrap } from '@/hooks/useBootstrap';
import { useBleEvents } from '@/hooks/useBleEvents';
import { useGlobalShortcuts } from '@/hooks/useGlobalShortcuts';
import { useSessionEngine } from '@/hooks/useSessionEngine';
import type { AppView } from '@/types';

/*
 * Las vistas que arrastran librerías pesadas (Leaflet, Recharts, fit-file-parser,
 * Web Crypto/Drive) se cargan bajo demanda. La pantalla inicial queda ligera.
 */
const RoutesView = lazy(() => import('@/views/RoutesView').then(m => ({ default: m.RoutesView })));
const HistoryView = lazy(() => import('@/views/HistoryView').then(m => ({ default: m.HistoryView })));
const SettingsView = lazy(() => import('@/views/SettingsView').then(m => ({ default: m.SettingsView })));
const SessionView = lazy(() => import('@/views/SessionView').then(m => ({ default: m.SessionView })));
const SummaryView = lazy(() => import('@/views/SummaryView').then(m => ({ default: m.SummaryView })));

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cockpit-950">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/10 text-3xl ring-1 ring-accent/30">
        🚴
      </div>
      <div className="text-center">
        <p className="text-lg font-bold tracking-tight text-white">KmsEnCasa</p>
        <p className="mt-1 text-xs text-slate-500">Cargando tus datos locales…</p>
      </div>
      <Spinner size={20} className="text-accent" />
    </div>
  );
}

function ViewFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center gap-2">
        <Spinner size={28} className="text-accent" />
        <span className="text-[0.6875rem] text-slate-500">Cargando módulo…</span>
      </div>
    </div>
  );
}

function renderView(view: AppView) {
  switch (view) {
    case 'dashboard':
      return <DashboardView />;
    case 'routes':
      return <RoutesView />;
    case 'workouts':
      return <WorkoutsView />;
    case 'history':
      return <HistoryView />;
    case 'achievements':
      return <AchievementsView />;
    case 'profile':
      return <ProfileView />;
    case 'settings':
      return <SettingsView />;
    case 'help':
      return <HelpView />;
    case 'session':
      return <SessionView />;
    case 'summary':
      return <SummaryView />;
    case 'legal':
      return <LegalView />;
    default:
      return <DashboardView />;
  }
}

export default function App() {
  useBleEvents();
  // El motor de sesión vive aquí (no en la vista) para que el cronómetro, el
  // control del rodillo y el Wake Lock sigan funcionando al cambiar de vista.
  useSessionEngine();
  useGlobalShortcuts();
  const ready = useBootstrap();
  const view = useAppStore(s => s.view);
  const syncFromHash = useAppStore(s => s.syncFromHash);
  const uiScale = useSettingsStore(s => s.settings.uiScale);
  const language = useSettingsStore(s => s.settings.language);

  // Escala global de la interfaz (útil en TV / pantallas grandes).
  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);

  // Idioma del documento para lectores de pantalla y traducción del navegador.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const onHash = () => syncFromHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [syncFromHash]);

  // Limpia el ?v= que usa el actualizador para forzar contenido fresco.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState(null, '', url.toString());
    }
  }, []);

  if (!ready) return <LoadingScreen />;

  return (
    <ErrorBoundary>
      <AppShell>
        <Suspense fallback={<ViewFallback />}>{renderView(view)}</Suspense>
      </AppShell>
      <ProfileGate />
    </ErrorBoundary>
  );
}
