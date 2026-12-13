import { useRef, useState } from 'react';
import { Dumbbell, Plus, UploadCloud } from 'lucide-react';
import { Badge, Button, EmptyState, Modal } from '@/components/ui';
import { Spinner } from '@/components/ui/Spinner';
import { HelpTip } from '@/components/ui/HelpTip';
import { WorkoutCard } from '@/components/workouts/WorkoutCard';
import { WorkoutBuilder } from '@/components/workouts/WorkoutBuilder';
import { WorkoutSparkline } from '@/components/charts/Sparklines';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useAppStore } from '@/store/useAppStore';
import { launchSession } from '@/hooks/useSessionEngine';
import { importWorkoutFile } from '@/services/parsers/workoutFiles';
import {
  blockTargetEndWatts,
  blockTargetWatts,
  workoutDuration,
  workoutIntensity,
  workoutSteps,
  workoutTss,
} from '@/data/workouts';
import { cn, formatDuration } from '@/lib/utils';
import { BLOCK_COLORS } from '@/lib/colors';
import type { Workout } from '@/types';

type Filter = 'all' | 'short' | 'base' | 'intense';

export function WorkoutsView() {
  const workouts = useLibraryStore(s => s.workouts);
  const addWorkout = useLibraryStore(s => s.addWorkout);
  const removeWorkout = useLibraryStore(s => s.removeWorkout);
  const toast = useAppStore(s => s.toast);
  const ftp = useProfileStore(s => s.profile.ftp);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editing, setEditing] = useState<Workout | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<Workout | null>(null);
  const [previewWorkout, setPreviewWorkout] = useState<Workout | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const cancelImportRef = useRef(false);

  const builtins = workouts.filter(w => w.builtin);
  const custom = workouts.filter(w => !w.builtin);
  const all = [...builtins, ...custom];

  const peakPercent = (workout: Workout): number =>
    workout.blocks.reduce((max, block) => {
      const start = block.targetMode === 'ftp' ? block.targetValue : (block.targetValue / Math.max(1, ftp)) * 100;
      const end =
        block.targetEndValue === undefined
          ? start
          : block.targetMode === 'ftp'
            ? block.targetEndValue
            : (block.targetEndValue / Math.max(1, ftp)) * 100;
      return Math.max(max, start, end);
    }, 0);

  const matches = (workout: Workout, f: Filter): boolean => {
    const duration = workoutDuration(workout);
    const intensity = workoutIntensity(workout, ftp);
    if (f === 'short') return duration < 3600;
    if (f === 'base') return peakPercent(workout) <= 85 && intensity < 0.8;
    if (f === 'intense') return peakPercent(workout) >= 100 || intensity >= 0.8;
    return true;
  };

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'Todos' },
    { id: 'short', label: '< 60 min' },
    { id: 'base', label: 'Base / Z2' },
    { id: 'intense', label: 'Intensos' },
  ];

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || !files.length || importing) return;
    setImporting(true);
    setImportError(null);
    cancelImportRef.current = false;
    try {
      const existing = new Set(useLibraryStore.getState().workouts.map(w => w.name));
      for (const file of Array.from(files)) {
        if (cancelImportRef.current) break;
        try {
          const workout = await importWorkoutFile(file);
          let name = workout.name.trim() || file.name.replace(/\.[^.]+$/, '');
          let i = 2;
          while (existing.has(name)) name = `${workout.name} (${i++})`;
          existing.add(name);
          await addWorkout({ ...workout, name });
          if (workout.blocks.length >= 400) {
            toast(`«${name}» tiene muchos bloques: se han conservado los primeros 400.`, 'warning');
          }
          toast(`Entrenamiento «${name}» importado (${workout.blocks.length} bloques)`, 'success');
        } catch (err) {
          // Error inline junto a la zona de importación, no sólo un toast efímero.
          setImportError(`${file.name}: ${(err as Error).message}`);
        }
      }
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const card = (workout: Workout) => (
    <WorkoutCard
      key={workout.id}
      workout={workout}
      onStart={() => launchSession({ mode: 'workout', workoutId: workout.id })}
      onPreview={() => setPreviewWorkout(workout)}
      onEdit={
        workout.builtin
          ? undefined
          : () => {
              setEditing(workout);
              setBuilderOpen(true);
            }
      }
      onDelete={workout.builtin ? undefined : () => setPendingDelete(workout)}
    />
  );

  const previewSteps = previewWorkout ? workoutSteps(previewWorkout) : [];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {workouts.length} entrenamientos
            </span>
            <HelpTip
              align="left"
              text="Los bloques se definen en % de tu FTP o en vatios fijos. Puedes importar ZWO, ERG y MRC, y en sesión el rodillo se controla en ERG con avisos del siguiente bloque."
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Estructurados por bloques con control ERG, avisos de voz y cuenta atrás.
          </p>
        </div>
        {!builderOpen ? (
          <Button
            variant="primary"
            onClick={() => {
              setEditing(undefined);
              setBuilderOpen(true);
            }}
          >
            <Plus size={15} /> Crear entrenamiento
          </Button>
        ) : null}
      </div>

      <div
        onDragOver={e => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileRef.current?.click()}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Importar entrenamiento ZWO, ERG o MRC"
        className={cn(
          'flex cursor-pointer flex-col gap-2 rounded-2xl border-2 border-dashed px-4 py-3 transition-colors sm:flex-row sm:items-center',
          dragging ? 'border-accent bg-accent/5' : 'border-cockpit-600 bg-cockpit-900/40 hover:border-accent/40',
        )}
      >
        <UploadCloud size={20} className={importing ? 'animate-pulse text-accent' : 'text-slate-500'} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-xs font-medium text-slate-300">
            Importar entrenamiento estándar
            <HelpTip
              align="left"
              text="ZWO (Zwift), ERG y MRC (TrainerRoad, GoldenCheetah, ErgPlanet…). Las rampas y los intervalos repetidos se convierten en bloques editables. También puedes arrastrar los archivos."
            />
          </p>
          <p className="text-[0.6875rem] text-slate-500">
            .zwo · .erg · .mrc · si no indican unidad: ERG en vatios y MRC en % FTP
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={importing}
          onClick={e => {
            e.stopPropagation();
            fileRef.current?.click();
          }}
        >
          {importing ? (
            <>
              <Spinner size={13} /> Importando…
            </>
          ) : (
            'Elegir archivos'
          )}
        </Button>
        {importing ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={e => {
              e.stopPropagation();
              cancelImportRef.current = true;
            }}
          >
            Cancelar
          </Button>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          multiple
          accept=".zwo,.erg,.mrc"
          className="hidden"
          onChange={e => void handleFiles(e.target.files)}
        />
      </div>

      {importError ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-[0.6875rem] leading-relaxed text-red-200">
          <span className="flex-1">{importError}</span>
          <button
            onClick={() => setImportError(null)}
            aria-label="Descartar error"
            className="touch-target shrink-0 text-red-300/70 hover:text-red-200"
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {filters.map(f => {
          const count = all.filter(w => matches(w, f.id)).length;
          return (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={cn(
                'touch-target rounded-full border px-3 py-1 text-[0.6875rem] font-medium transition-colors',
                filter === f.id
                  ? 'border-accent/50 bg-accent/10 text-accent-soft'
                  : 'border-cockpit-700 bg-cockpit-850 text-slate-500 hover:text-slate-300',
              )}
            >
              {f.label}
              <span className="ml-1 text-[0.625rem] opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {builderOpen ? (
        <WorkoutBuilder
          initial={editing}
          onCancel={() => {
            setBuilderOpen(false);
            setEditing(undefined);
          }}
          onSave={async workout => {
            await addWorkout(workout);
            toast(`Entrenamiento «${workout.name}» guardado`, 'success');
            setBuilderOpen(false);
            setEditing(undefined);
          }}
        />
      ) : null}

      {filter === 'all' ? (
        <>
          <section>
            <h3 className="mb-2 text-sm font-medium text-slate-300">Oficiales</h3>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{builtins.map(card)}</div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-medium text-slate-300">Mis entrenamientos</h3>
            {custom.length === 0 ? (
              <EmptyState
                icon={<Dumbbell size={24} />}
                title="Aún no has creado entrenamientos"
                description="Usa el constructor o importa un archivo ZWO, ERG o MRC."
                action={
                  <Button size="sm" onClick={() => setBuilderOpen(true)}>
                    <Plus size={13} /> Crear el primero
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{custom.map(card)}</div>
            )}
          </section>
        </>
      ) : (
        <section>
          <h3 className="mb-2 text-sm font-medium text-slate-300">Resultados</h3>
          {all.filter(w => matches(w, filter)).length === 0 ? (
            <EmptyState
              icon={<Dumbbell size={24} />}
              title="Ningún entrenamiento coincide"
              description="Prueba otro filtro."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {all.filter(w => matches(w, filter)).map(card)}
            </div>
          )}
        </section>
      )}

      <Modal open={!!pendingDelete} onClose={() => setPendingDelete(null)} title="Eliminar entrenamiento" size="sm">
        <p className="text-xs leading-relaxed text-slate-400">
          ¿Eliminar <strong className="text-slate-200">{pendingDelete?.name}</strong>? Esta acción no se puede deshacer
          (las sesiones ya realizadas se conservan en el historial).
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!pendingDelete) return;
              await removeWorkout(pendingDelete.id);
              toast('Entrenamiento eliminado', 'info');
              setPendingDelete(null);
            }}
          >
            Eliminar
          </Button>
        </div>
      </Modal>

      <Modal
        open={!!previewWorkout}
        onClose={() => setPreviewWorkout(null)}
        title={previewWorkout?.name ?? 'Entrenamiento'}
        subtitle={previewWorkout?.description}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.6875rem] text-slate-500">
              {previewWorkout
                ? `${formatDuration(workoutDuration(previewWorkout))} · IF ${workoutIntensity(previewWorkout, ftp).toFixed(2)} · ${workoutTss(previewWorkout, ftp)} TSS`
                : ''}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setPreviewWorkout(null)}>
                Cerrar
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  if (!previewWorkout) return;
                  const id = previewWorkout.id;
                  setPreviewWorkout(null);
                  launchSession({ mode: 'workout', workoutId: id });
                }}
              >
                Empezar
              </Button>
            </div>
          </div>
        }
      >
        {previewWorkout ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="accent">{previewWorkout.blocks.length} bloques</Badge>
              <Badge tone="neutral">FTP {ftp} W</Badge>
              <Badge tone="violet">Vatios calculados con tu FTP actual</Badge>
            </div>
            <WorkoutSparkline blocks={previewWorkout.blocks} ftp={ftp} height={78} />
            <div className="max-h-[45vh] overflow-y-auto rounded-xl border border-cockpit-700/60">
              <table className="w-full text-left text-[0.6875rem]">
                <thead className="sticky top-0 bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-2.5 py-2">#</th>
                    <th className="px-2.5 py-2">Bloque</th>
                    <th className="px-2.5 py-2">Duración</th>
                    <th className="px-2.5 py-2">Objetivo</th>
                    <th className="px-2.5 py-2">Vatios</th>
                    <th className="px-2.5 py-2">Cad.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cockpit-700/40 text-slate-400">
                  {previewSteps.map((step, i) => {
                    const startW = blockTargetWatts(step.block, ftp);
                    const endW = blockTargetEndWatts(step.block, ftp);
                    const label = step.block.label ?? step.block.type;
                    return (
                      <tr key={`${step.block.id}-${i}`} className="hover:bg-cockpit-800/40">
                        <td className="px-2.5 py-1.5 font-mono text-slate-500">{i + 1}</td>
                        <td className="px-2.5 py-1.5">
                          <span className="flex items-center gap-1.5">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ background: BLOCK_COLORS[step.block.type] ?? '#22d3ee' }}
                            />
                            {label}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono">{formatDuration(step.block.duration)}</td>
                        <td className="px-2.5 py-1.5">
                          {step.block.freeEffort ? 'Libre · ' : ''}
                          {step.block.targetMode === 'ftp'
                            ? `${step.block.targetValue}%${step.block.targetEndValue !== undefined ? `→${step.block.targetEndValue}%` : ''}`
                            : `${step.block.targetValue} W${step.block.targetEndValue !== undefined ? `→${step.block.targetEndValue} W` : ''}`}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono text-slate-300">
                          {startW}
                          {endW !== startW ? `→${endW}` : ''} W
                        </td>
                        <td className="px-2.5 py-1.5">{step.block.cadence ? `${step.block.cadence} rpm` : '--'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
