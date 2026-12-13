import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Download,
  FileDown,
  Flame,
  History,
  Play,
  Route as RouteIcon,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, Metric, Modal, SectionTitle, Select, TextInput } from '@/components/ui';
import { HelpTip } from '@/components/ui/HelpTip';
import { VirtualList } from '@/components/ui/VirtualList';
import { PowerChart } from '@/components/charts/PowerChart';
import { ZoneBars } from '@/components/charts/ZoneBars';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { downloadSession } from '@/services/export';
import { getSessionSamples } from '@/services/storage/db';
import { launchSession } from '@/hooks/useSessionEngine';
import { timeInPowerZones } from '@/lib/zones';
import { formatDate, formatDateTime, formatDistance, formatDuration } from '@/lib/utils';
import { useI18n } from '@/i18n';
import type { TelemetrySample } from '@/types';

export function HistoryView() {
  const { t } = useI18n();
  const sessions = useLibraryStore(s => s.sessions);
  const removeSession = useLibraryStore(s => s.removeSession);
  const selectedId = useAppStore(s => s.historySessionId);
  const openHistorySession = useAppStore(s => s.openHistorySession);
  const clear = useAppStore(s => s.clearHistorySession);
  const setView = useAppStore(s => s.setView);
  const setSettingsSection = useAppStore(s => s.setSettingsSection);
  const toast = useAppStore(s => s.toast);
  const units = useSettingsStore(s => s.settings.units);
  const profileFtp = useProfileStore(s => s.profile.ftp);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedSamples, setSelectedSamples] = useState<TelemetrySample[] | null>(null);
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'route' | 'workout' | 'free'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState(false);

  const selected = sessions.find(s => s.id === selectedId) ?? null;

  const filtered = sessions.filter(
    s =>
      (modeFilter === 'all' || s.mode === modeFilter) &&
      (!query.trim() ||
        (s.routeName ?? s.workoutName ?? 'Sesión libre').toLowerCase().includes(query.trim().toLowerCase())),
  );

  // La selección no sobrevive a un filtro: nunca borrar sesiones que no se ven.
  useEffect(() => {
    setSelectedIds(prev => {
      const next = new Set([...prev].filter(id => filtered.some(s => s.id === id)));
      return next.size === prev.size ? prev : next;
    });
    // `filtered` se deriva de estos tres valores; incluirlo como dependencia
    // crearía un bucle (nueva referencia en cada render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, modeFilter, sessions]);

  // El botón «¿Seguro?» no debe seguir armado al cambiar de sesión.
  useEffect(() => {
    setConfirmDelete(false);
  }, [selectedId]);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkDelete = async () => {
    const ids = [...selectedIds];
    for (const id of ids) await removeSession(id);
    setSelectedIds(new Set());
    setBulkConfirm(false);
    toast(t('hist.sessionsDeleted', { count: ids.length }), 'info');
  };

  // La telemetría no vive en memoria con el historial: se carga al abrir una sesión.
  useEffect(() => {
    let cancelled = false;
    setSelectedSamples(null);
    if (!selectedId) return;
    void getSessionSamples(selectedId)
      .then(samples => {
        if (!cancelled) setSelectedSamples(samples ?? []);
      })
      .catch(() => {
        if (!cancelled) setSelectedSamples([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  if (selected) {
    const zones = selectedSamples ? timeInPowerZones(selected.ftp ?? profileFtp, selectedSamples) : [];
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={clear} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
            <ArrowLeft size={13} /> {t('hist.back')}
          </button>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void downloadSession(selected, 'tcx')}>
              <FileDown size={13} /> TCX
            </Button>
            <Button size="sm" onClick={() => void downloadSession(selected, 'fit')}>
              <Download size={13} /> FIT
            </Button>
            {confirmDelete ? (
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  await removeSession(selected.id);
                  clear();
                  toast(t('hist.deleted'), 'info');
                }}
              >
                {t('hist.sure')}
              </Button>
            ) : (
              <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={13} />
              </Button>
            )}
          </div>
        </div>

        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-100">
                  {selected.routeName ?? selected.workoutName ?? t('preview.freeSession')}
                </h2>
                <Badge tone={selected.completed ? 'success' : 'warning'}>
                  {selected.completed ? t('hist.completed') : t('hist.incomplete')}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {formatDateTime(selected.date)} ·{' '}
                {selected.mode === 'route'
                  ? t('session.modeRoute')
                  : selected.mode === 'workout'
                    ? t('session.modeWorkout')
                    : t('hist.modeFree')}
              </p>
            </div>
            <span className="flex items-center gap-1">
              {selected.tss !== undefined ? <Badge tone="accent">{selected.tss} TSS</Badge> : null}
              <HelpTip
                align="right"
                text="NP = potencia normalizada (media ponderada de 30 s) · IF = intensidad respecto a tu FTP · TSS = carga de entrenamiento de la sesión."
              />
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-cockpit-700/60 pt-4 sm:grid-cols-4">
            <Metric label={t('metric.duration')} value={formatDuration(selected.duration)} size="sm" />
            <Metric label={t('dash.distance')} value={formatDistance(selected.distance, units)} size="sm" />
            <Metric label={t('dash.elevation')} value={`${selected.elevationGain} m`} size="sm" />
            <Metric label={t('metric.calories')} value={selected.calories} unit="kcal" size="sm" />
            <Metric label={t('dash.avgPower')} value={selected.avgPower} unit="W" size="sm" />
            <Metric label={t('session.metricNp')} value={selected.normalizedPower} unit="W" size="sm" />
            <Metric label={t('metric.maxPower')} value={selected.maxPower} unit="W" size="sm" />
            <Metric label={t('metric.avgCadence')} value={selected.avgCadence} unit="rpm" size="sm" />
            <Metric
              label={t('metric.avgHr')}
              value={selected.avgHr || '--'}
              unit={selected.avgHr ? 'bpm' : undefined}
              size="sm"
            />
            <Metric
              label={t('metric.maxHr')}
              value={selected.maxHr || '--'}
              unit={selected.maxHr ? 'bpm' : undefined}
              size="sm"
            />
          </div>
        </Card>

        <Card>
          <h3 className="mb-2 text-sm font-medium text-slate-200">{t('hist.powerHr')}</h3>
          {selectedSamples ? (
            <PowerChart samples={selectedSamples} height={280} />
          ) : (
            <p className="py-8 text-center text-xs text-slate-500">{t('hist.loadingSamples')}</p>
          )}
        </Card>

        <Card>
          <h3 className="mb-3 text-sm font-medium text-slate-200">{t('hist.timeInZones')}</h3>
          {selectedSamples ? (
            <ZoneBars data={zones} />
          ) : (
            <p className="py-4 text-center text-xs text-slate-500">{t('hist.loading')}</p>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <SectionTitle
        hint={t('dash.sessions', { count: sessions.length })}
        tip="Historial local de sesiones completadas o parciales. Abre una para ver gráficas, zonas y exportar a TCX/FIT."
      >
        {t('nav.history')}
      </SectionTitle>

      {sessions.length > 0 ? (
        <Card className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <Metric label={t('metric.sessions')} value={sessions.length} size="sm" />
          <Metric
            label={t('metric.totalDistance')}
            value={formatDistance(
              sessions.reduce((a, s) => a + s.distance, 0),
              units,
            )}
            size="sm"
          />
          <Metric
            label={t('metric.totalTime')}
            value={formatDuration(sessions.reduce((a, s) => a + s.duration, 0))}
            size="sm"
          />
          <Metric
            label={t('metric.tssTotal')}
            value={Math.round(sessions.reduce((a, s) => a + (s.tss ?? 0), 0))}
            size="sm"
          />
        </Card>
      ) : null}

      {sessions.length === 0 ? (
        <EmptyState
          icon={<History size={24} />}
          title={t('hist.noSessions')}
          description={t('hist.noSessionsHint')}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="primary" onClick={() => launchSession({ mode: 'free' })}>
                <Play size={14} /> {t('hist.startFree')}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setSettingsSection('data');
                  setView('settings');
                }}
              >
                <Upload size={14} /> {t('hist.restoreBackup')}
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <TextInput
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t('hist.searchPlaceholder')}
                className="pl-8"
                aria-label={t('hist.searchAria')}
              />
            </div>
            <Select
              value={modeFilter}
              onChange={e => setModeFilter(e.target.value as typeof modeFilter)}
              aria-label={t('hist.filterAria')}
              className="w-auto"
            >
              <option value="all">{t('common.all')}</option>
              <option value="route">{t('hist.filterRoutes')}</option>
              <option value="workout">{t('hist.filterWorkouts')}</option>
              <option value="free">{t('hist.filterFree')}</option>
            </Select>
            <label className="flex items-center gap-1.5 text-[0.6875rem] text-slate-400">
              <input
                type="checkbox"
                className="accent-accent"
                checked={filtered.length > 0 && filtered.every(s => selectedIds.has(s.id))}
                onChange={e => setSelectedIds(e.target.checked ? new Set(filtered.map(s => s.id)) : new Set())}
              />
              {t('hist.selectAll')}
            </label>
          </div>

          {selectedIds.size > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-accent-soft">
              <span className="flex-1">{t('hist.selectedCount', { count: selectedIds.size })}</span>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                {t('hist.clearSelection')}
              </Button>
              <Button size="sm" variant="danger" onClick={() => setBulkConfirm(true)}>
                <Trash2 size={13} /> {t('common.delete')}
              </Button>
            </div>
          ) : null}

          {filtered.length === 0 ? (
            <EmptyState
              icon={<History size={24} />}
              title={t('hist.noMatches')}
              description={t('hist.noMatchesHint')}
            />
          ) : (
            <Card className="p-0">
              <VirtualList
                items={filtered}
                rowHeight={69}
                maxHeight={560}
                ariaLabel={t('hist.sessionsLabel')}
                renderRow={session => (
                  <div
                    key={session.id}
                    className="flex h-[69px] items-center gap-3 border-b border-cockpit-700/50 px-4 hover:bg-cockpit-800/50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(session.id)}
                      onChange={() => toggleSelect(session.id)}
                      aria-label={t('hist.selectSession', { date: formatDate(session.date) })}
                      className="accent-accent"
                    />
                    <button
                      onClick={() => openHistorySession(session.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${session.completed ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300'}`}
                      >
                        {session.mode === 'route' ? (
                          <RouteIcon size={15} />
                        ) : session.mode === 'workout' ? (
                          <Flame size={15} />
                        ) : (
                          <Bike size={15} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-slate-200">
                          {session.routeName ?? session.workoutName ?? t('preview.freeSession')}
                        </span>
                        <span className="block text-[0.6875rem] text-slate-500">
                          {formatDate(session.date)} · {formatDuration(session.duration)} ·{' '}
                          {formatDistance(session.distance, units)}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="numeric block text-sm text-slate-200">{session.avgPower} W</span>
                        <span className="block text-[0.6875rem] text-slate-400">NP {session.normalizedPower} W</span>
                      </span>
                    </button>
                  </div>
                )}
              />
            </Card>
          )}

          <Modal open={bulkConfirm} onClose={() => setBulkConfirm(false)} title={t('hist.deleteSessions')} size="sm">
            <p className="text-xs leading-relaxed text-slate-400">
              {t('hist.deleteSessionsQuestion', { count: selectedIds.size })}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setBulkConfirm(false)}>
                {t('common.cancel')}
              </Button>
              <Button variant="danger" onClick={() => void bulkDelete()}>
                {t('common.delete')}
              </Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
