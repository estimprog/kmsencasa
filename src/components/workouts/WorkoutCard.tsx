import { Clock, Pencil, Play, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { WorkoutSparkline } from '@/components/charts/Sparklines';
import { useProfileStore } from '@/store/useProfileStore';
import { workoutDuration, workoutIntensity, workoutTss } from '@/data/workouts';
import { formatDuration } from '@/lib/utils';
import type { Workout } from '@/types';

export function WorkoutCard({
  workout,
  onStart,
  onDelete,
  onEdit,
  onPreview,
}: {
  workout: Workout;
  onStart: () => void;
  onDelete?: () => void;
  onEdit?: () => void;
  onPreview?: () => void;
}) {
  const ftp = useProfileStore(s => s.profile.ftp);
  const duration = workoutDuration(workout);
  const intensity = workoutIntensity(workout, ftp);
  const tss = workoutTss(workout, ftp);

  return (
    <div
      className={`panel flex min-w-0 flex-col p-3 ${onPreview ? 'cursor-pointer transition-colors hover:border-accent/30' : ''}`}
      onClick={onPreview}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-100">{workout.name}</h3>
          <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{workout.description}</p>
        </div>
        {workout.builtin ? <Badge tone="accent">Oficial</Badge> : <Badge>Propio</Badge>}
      </div>
      <button
        type="button"
        className="my-2 block w-full rounded-lg text-left"
        onClick={e => {
          e.stopPropagation();
          onPreview?.();
        }}
        aria-label={`Ver bloques de ${workout.name}`}
      >
        <WorkoutSparkline blocks={workout.blocks} ftp={ftp} height={56} />
      </button>
      <div className="flex items-center gap-2 border-t border-cockpit-700/60 pt-2 text-xs text-slate-400">
        <Clock size={12} /> {formatDuration(duration)}
        <span>·</span>
        <span>{workout.blocks.length} bloques</span>
        <span className="ml-auto font-mono text-[0.6875rem]">
          IF {intensity.toFixed(2)} · {tss} TSS
        </span>
      </div>
      <div className="mt-2 flex gap-2" onClick={e => e.stopPropagation()}>
        <Button size="sm" variant="primary" className="flex-1" onClick={onStart}>
          <Play size={13} /> Empezar
        </Button>
        {onEdit ? (
          <Button size="sm" variant="secondary" onClick={onEdit} aria-label="Editar entrenamiento">
            <Pencil size={13} />
          </Button>
        ) : null}
        {onDelete ? (
          <Button size="sm" variant="danger" onClick={onDelete} aria-label="Eliminar entrenamiento">
            <Trash2 size={13} />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
