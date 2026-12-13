import { Award, ChevronRight, Lock, Trophy } from 'lucide-react';
import { Badge, Card, ProgressBar, SectionTitle } from '@/components/ui';
import { ACHIEVEMENTS, computeAchievementStats } from '@/data/achievements';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { formatDate } from '@/lib/utils';
import type { AchievementMetric, AppView } from '@/types';

function destinationFor(metric: AchievementMetric): { view?: AppView; sensors?: boolean } {
  switch (metric) {
    case 'profileConfigured':
      return { view: 'profile' };
    case 'sensorConnected':
      return { sensors: true };
    case 'routeCompleted':
      return { view: 'routes' };
    default:
      return { view: 'history' };
  }
}

export function AchievementsView() {
  const sessions = useLibraryStore(s => s.sessions);
  const achievements = useLibraryStore(s => s.achievements);
  const setView = useAppStore(s => s.setView);
  const openModal = useAppStore(s => s.openModal);
  const stats = computeAchievementStats(sessions);
  const unlocked = achievements.filter(a => a.unlockedAt).length;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <SectionTitle
          hint={`${unlocked}/${ACHIEVEMENTS.length} desbloqueados`}
          tip="Medallas que se desbloquean con tu historial local: distancia, desnivel, racha de días, sesiones y potencia relativa."
        >
          Logros
        </SectionTitle>
        <p className="text-xs text-slate-500">
          Medallas locales guardadas en tu navegador. Sin cuentas ni servidores. Pulsa una medalla pendiente para ir a
          donde se consigue.
        </p>
      </div>

      <Card className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <div className="label">Distancia total</div>
          <div className="numeric mt-1 text-xl font-bold text-slate-100">{stats.totalDistanceKm.toFixed(1)} km</div>
        </div>
        <div>
          <div className="label">Desnivel total</div>
          <div className="numeric mt-1 text-xl font-bold text-slate-100">{stats.totalElevationM} m</div>
        </div>
        <div>
          <div className="label">Racha</div>
          <div className="numeric mt-1 text-xl font-bold text-slate-100">{stats.streakDays} días</div>
        </div>
        <div>
          <div className="label">Sesiones</div>
          <div className="numeric mt-1 text-xl font-bold text-slate-100">{stats.sessions}</div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map(def => {
          const state = achievements.find(a => a.id === def.id);
          const isUnlocked = !!state?.unlockedAt;
          const progress = state?.progress ?? 0;
          const pct = Math.round(progress * 100);
          const destination = destinationFor(def.metric);
          const go = () => {
            if (isUnlocked) return;
            if (destination.sensors) openModal('sensors');
            else if (destination.view) setView(destination.view);
          };
          return (
            <Card
              key={def.id}
              onClick={isUnlocked ? undefined : go}
              role={isUnlocked ? undefined : 'button'}
              tabIndex={isUnlocked ? undefined : 0}
              onKeyDown={
                isUnlocked
                  ? undefined
                  : e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        go();
                      }
                    }
              }
              aria-label={isUnlocked ? undefined : `Ir a la sección para conseguir ${def.name}`}
              className={`relative overflow-hidden transition-colors ${
                isUnlocked
                  ? 'border-amber-500/25'
                  : 'cursor-pointer opacity-90 hover:border-accent/40 hover:opacity-100'
              }`}
            >
              {isUnlocked ? (
                <div className="absolute right-0 top-0 h-24 w-24 rounded-full bg-amber-500/5 blur-2xl" />
              ) : null}
              <div className="relative flex items-start gap-3">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${
                    isUnlocked ? 'bg-amber-500/10 ring-1 ring-amber-500/30' : 'bg-cockpit-800 grayscale'
                  }`}
                >
                  {isUnlocked ? def.icon : <Lock size={18} className="text-slate-600" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-semibold text-slate-100">{def.name}</h3>
                    {isUnlocked ? <Award size={14} className="shrink-0 text-amber-300" /> : null}
                  </div>
                  <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-slate-500">{def.description}</p>
                  <ProgressBar
                    className="mt-2"
                    value={pct}
                    max={100}
                    height={5}
                    color={isUnlocked ? '#eab308' : '#22d3ee'}
                    label={`Progreso del logro ${def.name}`}
                  />
                  <div className="mt-1 flex items-center justify-between gap-2 text-[0.625rem]">
                    <span className="text-slate-500">
                      {isUnlocked ? 'Conseguido' : pct === 0 ? 'Sin iniciar' : `En progreso · ${pct}%`}
                    </span>
                    {state?.unlockedAt ? (
                      <Badge tone="warning">{formatDate(state.unlockedAt)}</Badge>
                    ) : (
                      <span className="flex items-center gap-0.5 text-accent/80">
                        Ir <ChevronRight size={10} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-cockpit-700/50 bg-cockpit-900/40 p-4 text-[0.6875rem] text-slate-500">
        <Trophy size={14} className="text-amber-300" />
        {unlocked} de {ACHIEVEMENTS.length} medallas conseguidas. Se recalculan al terminar cada sesión, al guardar tu
        perfil y al conectar un sensor.
      </div>
    </div>
  );
}
