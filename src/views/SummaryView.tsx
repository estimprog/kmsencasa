import { ArrowLeft, Award, Bike, Download, FileDown, Gauge, RotateCcw, Trophy, Zap } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Metric, SectionTitle } from '@/components/ui';
import { HelpTip } from '@/components/ui/HelpTip';
import { PowerChart } from '@/components/charts/PowerChart';
import { ZoneBars } from '@/components/charts/ZoneBars';
import { useSessionStore } from '@/store/useSessionStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { downloadSession } from '@/services/export';
import { launchSession } from '@/hooks/useSessionEngine';
import { timeInPowerZones } from '@/lib/zones';
import { bestAveragePower, estimatedFtpFrom20Min } from '@/lib/efforts';
import { formatDate, formatDateTime, formatDistance, formatDuration } from '@/lib/utils';
import { ACHIEVEMENTS } from '@/data/achievements';

export function SummaryView() {
  const summary = useSessionStore(s => s.summary);
  const resetSession = useSessionStore(s => s.resetSession);
  const profile = useProfileStore(s => s.profile);
  const updateProfile = useProfileStore(s => s.update);
  const units = useSettingsStore(s => s.settings.units);
  const achievements = useLibraryStore(s => s.achievements);
  const ghost = useLibraryStore(s =>
    summary?.routeId ? s.ghosts.find(g => g.routeId === summary.routeId) : undefined,
  );
  const setView = useAppStore(s => s.setView);
  const toast = useAppStore(s => s.toast);

  if (!summary) {
    return (
      <div className="mx-auto max-w-xl py-16">
        <EmptyState
          icon={<Bike size={28} />}
          title="No hay resumen que mostrar"
          description="Termina una sesión para ver aquí tus estadísticas."
          action={
            <Button variant="primary" onClick={() => setView('dashboard')}>
              <ArrowLeft size={15} /> Volver al inicio
            </Button>
          }
        />
      </div>
    );
  }

  const samples = summary.samples ?? [];
  const sessionFtp = summary.ftp ?? profile.ftp;
  const zones = timeInPowerZones(sessionFtp, samples);
  const intensity = sessionFtp > 0 ? summary.normalizedPower / sessionFtp : 0;
  const best20 = summary.duration >= 1200 ? bestAveragePower(samples, 1200) : null;
  const suggestedFtp = best20 ? estimatedFtpFrom20Min(best20.watts) : null;
  const newAchievements = achievements.filter(a => a.unlockedAt && a.unlockedAt >= summary.date);
  const isRecord = ghost?.sessionId === summary.id;
  const ghostDelta = ghost ? summary.duration - ghost.duration : null;

  const repeat = () => {
    const ok = summary.routeId
      ? launchSession({ mode: 'route', routeId: summary.routeId })
      : summary.workoutId
        ? launchSession({ mode: 'workout', workoutId: summary.workoutId })
        : launchSession({ mode: 'free' });
    if (!ok) toast('La ruta o el entrenamiento ya no existe en tu biblioteca.', 'warning');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionTitle
            hint={formatDate(summary.date)}
            tip="Resumen de la sesión guardado en tu historial local. Puedes exportarlo a TCX o FIT y repetir la misma ruta o entrenamiento."
          >
            Resumen de la sesión
          </SectionTitle>
          <div className="flex items-center gap-2">
            <h3 className="text-sm text-slate-300">{summary.routeName ?? summary.workoutName ?? 'Sesión libre'}</h3>
            <Badge tone={summary.completed ? 'success' : 'warning'}>
              {summary.completed ? 'Completada' : 'Incompleta'}
            </Badge>
            {isRecord ? <Badge tone="warning">🏆 Nuevo récord</Badge> : null}
          </div>
          <p className="mt-0.5 text-[0.6875rem] text-slate-500">
            {formatDateTime(summary.date)} · guardada en tu historial local
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void downloadSession(summary, 'tcx')}>
            <FileDown size={13} /> TCX
          </Button>
          <Button size="sm" onClick={() => void downloadSession(summary, 'fit')}>
            <Download size={13} /> FIT
          </Button>
          <Button size="sm" variant="primary" onClick={repeat}>
            <RotateCcw size={13} /> Repetir
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              resetSession();
              setView('dashboard');
            }}
          >
            Inicio
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <Metric label="Tiempo" value={formatDuration(summary.duration)} size="md" />
        </Card>
        <Card className="p-4">
          <Metric label="Distancia" value={formatDistance(summary.distance, units)} size="md" />
        </Card>
        <Card className="p-4">
          <Metric label="Desnivel" value={`${summary.elevationGain}`} unit="m" size="md" />
        </Card>
        <Card className="p-4">
          <Metric label="Calorías" value={summary.calories} unit="kcal" size="md" />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Zap size={15} className="text-accent" /> Potencia y pulso
            </h3>
            <span className="font-mono text-[0.625rem] text-slate-500">{samples.length} muestras · 1 Hz</span>
          </div>
          <PowerChart samples={samples} height={280} />
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-medium text-slate-200">
            Métricas clave
            <HelpTip
              align="left"
              text="NP = potencia normalizada; IF = NP/FTP (intensidad); TSS = carga de entrenamiento. Los valores se calculan a partir de la telemetría de 1 Hz."
            />
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <Metric label="Potencia media" value={summary.avgPower} unit="W" size="sm" />
            <Metric label="Potencia normalizada" value={summary.normalizedPower} unit="W" size="sm" />
            <Metric label="Potencia máxima" value={summary.maxPower} unit="W" size="sm" />
            <Metric label="Intensidad (IF)" value={intensity.toFixed(2)} size="sm" />
            <Metric
              label="Pulso medio"
              value={summary.avgHr || '--'}
              unit={summary.avgHr ? 'bpm' : undefined}
              size="sm"
            />
            <Metric
              label="Pulso máximo"
              value={summary.maxHr || '--'}
              unit={summary.maxHr ? 'bpm' : undefined}
              size="sm"
            />
            <Metric label="Cadencia media" value={summary.avgCadence} unit="rpm" size="sm" />
            <Metric label="TSS" value={summary.tss ?? '--'} size="sm" />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-medium text-slate-200">
            Distribución por zonas de potencia
            <HelpTip
              align="left"
              text="Tiempo acumulado en cada zona Z1-Z7 según tu FTP actual. Sirve para ver si el entrenamiento fue suave, umbral o explosivo."
            />
          </h3>
          <ZoneBars data={zones} />
        </Card>

        <Card>
          <h3 className="mb-3 text-sm font-medium text-slate-200">Fantasma y logros</h3>
          {ghost ? (
            <div className="mb-3 rounded-xl border border-cockpit-700/60 bg-cockpit-850/50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Mejor marca de la ruta</span>
                <span className="numeric font-semibold text-slate-100">{formatDuration(ghost.duration)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[0.6875rem] text-slate-500">
                <span>{formatDate(ghost.date)}</span>
                {ghostDelta !== null ? (
                  <span className={ghostDelta <= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {ghostDelta <= 0
                      ? `${Math.abs(Math.round(ghostDelta))} s más rápido`
                      : `${Math.round(ghostDelta)} s por detrás`}
                  </span>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="mb-3 text-xs text-slate-500">Esta ruta aún no tiene fantasma. Tu marca quedará guardada.</p>
          )}

          <div className="flex items-center gap-2">
            <Trophy size={15} className="text-amber-300" />
            <span className="text-xs text-slate-300">
              {newAchievements.length > 0
                ? `¡${newAchievements.length} logro${newAchievements.length === 1 ? '' : 's'} desbloqueado${newAchievements.length === 1 ? '' : 's'}!`
                : 'Sin logros nuevos en esta sesión'}
            </span>
          </div>
          {newAchievements.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {newAchievements.map(a => {
                const def = ACHIEVEMENTS.find(d => d.id === a.id);
                return (
                  <Badge key={a.id} tone="warning">
                    {def?.icon} {def?.name ?? a.id}
                  </Badge>
                );
              })}
            </div>
          ) : null}
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setView('achievements')}>
              <Award size={13} /> Ver logros
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                toast('Sesión guardada en el historial', 'success');
                setView('history');
              }}
            >
              Historial
            </Button>
          </div>
        </Card>
      </div>

      {summary.laps && summary.laps.length > 1 ? (
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-200">Vueltas</h3>
            <span className="font-mono text-[0.625rem] text-slate-500">{summary.laps.length} splits</span>
          </div>
          <div className="max-h-64 overflow-y-auto rounded-xl border border-cockpit-700/60">
            <table className="w-full text-left text-[0.6875rem]">
              <thead className="sticky top-0 bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Tiempo</th>
                  <th className="px-2.5 py-2">Distancia</th>
                  <th className="px-2.5 py-2">Potencia</th>
                  <th className="px-2.5 py-2">Pulso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-700/40 text-slate-400">
                {summary.laps.map(lap => (
                  <tr key={lap.index} className="hover:bg-cockpit-800/40">
                    <td className="px-2.5 py-1.5 font-mono text-slate-500">{lap.index}</td>
                    <td className="px-2.5 py-1.5 font-mono">{formatDuration(lap.duration)}</td>
                    <td className="px-2.5 py-1.5">{formatDistance(lap.distance, units)}</td>
                    <td className="px-2.5 py-1.5 font-mono text-slate-300">{lap.avgPower} W</td>
                    <td className="px-2.5 py-1.5">{lap.avgHr ? `${lap.avgHr} bpm` : '--'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {best20 && suggestedFtp ? (
        <Card className="flex flex-col gap-3 border-accent/20 bg-accent/5 sm:flex-row sm:items-center">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Gauge size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-100">Test de FTP estimado</p>
            <p className="text-[0.6875rem] leading-relaxed text-slate-500">
              Mejor esfuerzo de 20 min: <strong className="text-slate-300">{best20.watts} W</strong> · FTP sugerido:{' '}
              <strong className="text-accent-soft">{suggestedFtp} W</strong> (95% del mejor esfuerzo). Sólo es válido si
              el bloque fue a tope.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              updateProfile({ ftp: suggestedFtp });
              toast(`FTP actualizado a ${suggestedFtp} W`, 'success');
            }}
          >
            Aplicar al perfil
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
