import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bike } from 'lucide-react';
import { Button, EmptyState, Modal } from '@/components/ui';
import { SessionTopBar } from '@/components/session/SessionTopBar';
import { SessionHud } from '@/components/session/Telemetry';
import { SessionMap } from '@/components/session/SessionMap';
import type { SessionMapLayer } from '@/lib/mapLayers';
import { ElevationProfile } from '@/components/session/ElevationProfile';
import { RoutePreviewPanel } from '@/components/session/RoutePreviewPanel';
import { WorkoutPanel } from '@/components/session/WorkoutPanel';
import { GearPanel } from '@/components/session/GearPanel';
import { GhostIndicator } from '@/components/session/GhostIndicator';
import { SessionControls } from '@/components/session/SessionControls';
import { SessionLiveOverlay } from '@/components/session/SessionLiveOverlay';
import { ResumeSessionPrompt } from '@/components/session/ResumeSessionPrompt';
import { SessionMobileBar } from '@/components/session/SessionMobileBar';
import { VideoSync } from '@/components/session/VideoSync';
import { cn } from '@/lib/utils';
import { useSessionStore } from '@/store/useSessionStore';
import { useAppStore } from '@/store/useAppStore';
import { actionFromKeyboard, CONTROLLER_ACTIONS } from '@/services/ble/zwift';

/** Pantalla de sesión a pantalla completa: sin anuncios ni distracciones. */
export function SessionView() {
  const active = useSessionStore(s => s.active);
  const finished = useSessionStore(s => s.finished);
  const view = useSessionStore(s => s.view);
  const route = useSessionStore(s => s.route);
  const distance = useSessionStore(s => s.distance);
  const ghostDistance = useSessionStore(s => s.ghostDistance);
  const mapZoom = useSessionStore(s => s.mapZoom);
  const speed = useSessionStore(s => s.speed);
  const workout = useSessionStore(s => s.workout);
  const applyButtonAction = useSessionStore(s => s.applyButtonAction);
  const setAppView = useAppStore(s => s.setView);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [mapLayer, setMapLayer] = useState<SessionMapLayer>('dark');
  const [overlayDimmed, setOverlayDimmed] = useState(false);
  const dimTimer = useRef<number | null>(null);

  // El modo inmersivo sólo tiene sentido en All (mapa a pantalla completa).
  useEffect(() => {
    if (view !== 'all') setImmersive(false);
  }, [view]);

  useEffect(
    () => () => {
      if (dimTimer.current !== null) window.clearTimeout(dimTimer.current);
    },
    [],
  );

  const dimOverlay = () => {
    setOverlayDimmed(true);
    if (dimTimer.current !== null) window.clearTimeout(dimTimer.current);
    dimTimer.current = window.setTimeout(() => setOverlayDimmed(false), 5000);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (target?.isContentEditable) return;
      // «?» muestra la ayuda de atajos en cualquier momento.
      if (event.key === '?') {
        event.preventDefault();
        setShortcutsOpen(open => !open);
        return;
      }
      // Con el foco en un botón, Espacio/Enter ya activan ese botón: no los
      // duplicamos, pero el resto de atajos (marchas, ERG, vistas) siguen vivos.
      if (target?.tagName === 'BUTTON' && (event.key === ' ' || event.key === 'Enter')) return;
      const action = actionFromKeyboard(event);
      if (!action) return;
      event.preventDefault();
      applyButtonAction(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [applyButtonAction]);

  if (!active) {
    const summary = useSessionStore.getState().summary;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
        {/* Tras recargar en #/session: ofrece reanudar lo que quedó a medias. */}
        <ResumeSessionPrompt />
        <EmptyState
          icon={<Bike size={28} />}
          title={finished ? 'Sesión terminada' : 'No hay ninguna sesión activa'}
          description={
            finished
              ? 'La sesión ya se guardó. Puedes ver el resumen completo.'
              : 'Inicia una ruta, un entrenamiento o una sesión libre desde el panel principal.'
          }
          action={
            <Button variant="primary" onClick={() => setAppView(finished && summary ? 'summary' : 'dashboard')}>
              <ArrowLeft size={15} /> {finished && summary ? 'Ver resumen' : 'Volver al inicio'}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {immersive ? null : <SessionTopBar />}
      <div
        className={cn(
          'grid min-h-0 flex-1 gap-2 overflow-y-auto p-2 pb-20 lg:overflow-hidden lg:pb-2',
          view === 'all' ? 'lg:grid-cols-1' : 'lg:grid-cols-[minmax(0,1fr)_370px]',
        )}
      >
        <div
          className={cn(
            'flex min-h-0 min-w-0 flex-col gap-2 lg:pr-1',
            view === 'all' ? 'lg:overflow-hidden' : 'lg:overflow-y-auto',
          )}
        >
          {view === 'all' ? (
            route ? (
              <div
                onPointerDown={dimOverlay}
                className={cn(
                  'relative min-h-[380px] overflow-hidden rounded-2xl border border-cockpit-700/60 bg-cockpit-900 lg:h-auto lg:min-h-0 lg:flex-1',
                  immersive ? 'h-[calc(100dvh-4rem)]' : 'h-[60dvh]',
                )}
              >
                <SessionMap
                  route={route}
                  distance={distance}
                  ghostDistance={ghostDistance}
                  zoom={mapZoom}
                  layer={mapLayer}
                />
                <SessionLiveOverlay
                  hasMap
                  immersive={immersive}
                  onToggleImmersive={() => setImmersive(v => !v)}
                  mapLayer={mapLayer}
                  onChangeLayer={setMapLayer}
                  dimmed={overlayDimmed}
                />
              </div>
            ) : (
              // Sin ruta no hay mapa, pero All sigue mostrando todos los datos
              // (incluido el bloque del entrenamiento) sobre un panel.
              <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-2xl border border-cockpit-700/60 bg-cockpit-900">
                <SessionLiveOverlay
                  hasMap={false}
                  immersive={false}
                  onToggleImmersive={() => undefined}
                  mapLayer={mapLayer}
                  onChangeLayer={setMapLayer}
                  dimmed={false}
                />
              </div>
            )
          ) : null}

          {view === 'hud' ? <SessionHud /> : null}

          {view === 'map' ? (
            <div className="panel h-[52vh] min-h-[320px] overflow-hidden p-0">
              {route ? (
                <SessionMap route={route} distance={distance} ghostDistance={ghostDistance} zoom={mapZoom} />
              ) : (
                <div className="flex h-full items-center justify-center p-6">
                  <EmptyState
                    icon={<Bike size={24} />}
                    title="Sin mapa"
                    description="El modo libre o los entrenamientos no tienen ruta GPS. Carga una ruta GPX/FIT/TCX."
                  />
                </div>
              )}
            </div>
          ) : null}

          {view === 'profile' ? (
            <div className="panel space-y-2 p-3">
              {route ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="label">Perfil de altitud · {route.name}</span>
                    <span className="font-mono text-[0.625rem] text-slate-500">
                      {route.elevationGain} m de desnivel
                    </span>
                  </div>
                  <ElevationProfile route={route} distance={distance} ghostDistance={ghostDistance} height={280} />
                  <RoutePreviewPanel />
                </>
              ) : (
                <EmptyState
                  icon={<Bike size={24} />}
                  title="Sin perfil de ruta"
                  description="Esta vista necesita una ruta con datos de altitud."
                />
              )}
            </div>
          ) : null}

          {view === 'video' ? (
            <div className="panel min-h-[320px] flex-1 p-3">
              <VideoSync speed={speed} />
            </div>
          ) : null}

          {view !== 'profile' && view !== 'all' && route ? <RoutePreviewPanel /> : null}
        </div>

        {view !== 'all' ? (
          <aside className="flex min-h-0 flex-col gap-2 lg:overflow-y-auto lg:pr-1">
            <GearPanel />
            <GhostIndicator />
            {workout ? <WorkoutPanel /> : null}
            <SessionControls />
          </aside>
        ) : null}
      </div>
      <SessionMobileBar />
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Atajos de teclado"
        subtitle="Equivalentes a los botones del mando"
        size="sm"
      >
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CONTROLLER_ACTIONS.map(a => (
            <div
              key={a.action}
              className="flex items-center justify-between gap-2 rounded-lg border border-cockpit-700/60 bg-cockpit-850/50 px-2.5 py-1.5 text-[0.6875rem] text-slate-300"
            >
              <span className="truncate">{a.label}</span>
              <kbd className="rounded border border-cockpit-600 bg-cockpit-800 px-1.5 py-0.5 font-mono text-[0.625rem] text-slate-300">
                {a.key}
              </kbd>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[0.625rem] text-slate-500">
          Pulsa «?» en cualquier momento para abrir o cerrar esta lista.
        </p>
      </Modal>
    </div>
  );
}
