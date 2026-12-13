import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Repeat2, Save, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Field, Select, TextInput } from '@/components/ui';
import { WorkoutSparkline } from '@/components/charts/Sparklines';
import { useProfileStore } from '@/store/useProfileStore';
import { uuid, formatDuration } from '@/lib/utils';
import { useI18n, type MessageKey } from '@/i18n';
import { BLOCK_COLORS } from '@/lib/colors';
import type { Workout, WorkoutBlock, WorkoutBlockType, WorkoutTargetMode } from '@/types';

const TYPE_DEFS: Array<{ id: WorkoutBlockType; labelKey: MessageKey; color: string }> = [
  { id: 'warmup', labelKey: 'block.warmup', color: BLOCK_COLORS.warmup },
  { id: 'interval', labelKey: 'block.interval', color: BLOCK_COLORS.interval },
  { id: 'recovery', labelKey: 'block.recovery', color: BLOCK_COLORS.recovery },
  { id: 'ramp', labelKey: 'block.ramp', color: BLOCK_COLORS.ramp },
  { id: 'steady', labelKey: 'block.steady', color: BLOCK_COLORS.steady },
  { id: 'cooldown', labelKey: 'block.cooldown', color: BLOCK_COLORS.cooldown },
];

function newBlock(type: WorkoutBlockType = 'interval', label?: string): WorkoutBlock {
  return {
    id: uuid(),
    type,
    label,
    duration: 300,
    targetMode: 'ftp',
    targetValue: type === 'recovery' || type === 'cooldown' ? 50 : type === 'warmup' ? 60 : 85,
    cadence: undefined,
  };
}

function formatDurationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function parseDurationText(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  if (clean.includes(':')) {
    const [minutes, seconds] = clean.split(':');
    const m = Number(minutes);
    const s = Number(seconds);
    if (!Number.isFinite(m) || !Number.isFinite(s)) return null;
    return m * 60 + s;
  }
  const minutes = Number(clean);
  return Number.isFinite(minutes) ? minutes * 60 : null;
}

/**
 * Duración en formato mm:ss (también acepta minutos decimales, p. ej. 8.5).
 * Imprescindible para series HIIT de 30 s / 15 s.
 */
function DurationInput({ seconds, onChange }: { seconds: number; onChange: (seconds: number) => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(() => formatDurationText(seconds));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(formatDurationText(seconds));
  }, [seconds, editing]);

  const commit = () => {
    const parsed = parseDurationText(text);
    const next = parsed === null ? seconds : Math.max(5, Math.min(7200, parsed));
    onChange(next);
    setText(formatDurationText(next));
    setEditing(false);
  };

  return (
    <TextInput
      value={text}
      onFocus={() => setEditing(true)}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      className="h-8 w-20 text-xs"
      placeholder="8:30"
      inputMode="decimal"
      aria-label={t('builder.durationAria')}
    />
  );
}

/**
 * Constructor visual de entrenamientos por bloques.
 * Cada bloque define duración, objetivo (% FTP o vatios) y cadencia opcional.
 */
export function WorkoutBuilder({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Workout;
  onSave: (workout: Workout) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const ftp = useProfileStore(s => s.profile.ftp);
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [blocks, setBlocks] = useState<WorkoutBlock[]>(
    initial?.blocks ?? [newBlock('warmup'), newBlock('interval'), newBlock('recovery'), newBlock('cooldown')],
  );
  const [nameError, setNameError] = useState(false);

  const total = blocks.reduce((a, b) => a + b.duration, 0);
  const intensity = useMemo(() => {
    if (!total) return 0;
    const weighted = blocks.reduce((acc, b) => {
      const pct = b.targetMode === 'ftp' ? b.targetValue : (b.targetValue / Math.max(1, ftp)) * 100;
      return acc + (pct / 100) ** 2 * b.duration;
    }, 0);
    return Math.sqrt(weighted / total);
  }, [blocks, total, ftp]);
  const tss = Math.round((total / 3600) * 100 * intensity ** 2);

  const updateBlock = (id: string, patch: Partial<WorkoutBlock>) =>
    setBlocks(prev => prev.map(b => (b.id === id ? { ...b, ...patch } : b)));

  const move = (index: number, direction: -1 | 1) => {
    const next = [...blocks];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBlocks(next);
  };

  const duplicate = (index: number) => {
    setBlocks(prev => {
      const next = [...prev];
      next.splice(index + 1, 0, { ...prev[index], id: uuid() });
      return next;
    });
  };

  /** Duplica de golpe la pareja Intervalo + Recuperación (×2 por clic). */
  const repeatSeries = (index: number) => {
    setBlocks(prev => {
      const block = prev[index];
      if (!block || block.type !== 'interval') return prev;
      const following = prev[index + 1];
      const pair: WorkoutBlock[] = [{ ...block, id: uuid() }];
      if (following && following.type === 'recovery') pair.push({ ...following, id: uuid() });
      const next = [...prev];
      next.splice(index + 1 + (following?.type === 'recovery' ? 1 : 0), 0, ...pair);
      return next;
    });
  };

  const save = () => {
    if (!name.trim()) {
      setNameError(true);
      document.getElementById('workout-name')?.focus();
      return;
    }
    if (blocks.length === 0) return;
    setNameError(false);
    onSave({
      id: initial?.id ?? uuid(),
      name: name.trim(),
      description: description.trim() || t('builder.customWorkout'),
      blocks,
      builtin: initial?.builtin ?? false,
      createdAt: initial?.createdAt ?? Date.now(),
    });
  };

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            {initial ? t('builder.editTitle') : t('builder.newTitle')}
          </h2>
          <p className="text-xs text-slate-500">{t('builder.subtitle')}</p>
        </div>
        <Button size="icon" variant="ghost" onClick={onCancel} aria-label={t('builder.close')}>
          <X size={16} />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('builder.name')}>
          <TextInput
            id="workout-name"
            value={name}
            onChange={e => {
              setName(e.target.value);
              if (e.target.value.trim()) setNameError(false);
            }}
            placeholder={t('builder.namePlaceholder')}
            className={nameError ? 'border-red-500/70' : undefined}
            aria-invalid={nameError}
          />
          {nameError ? <span className="mt-1 block text-[0.625rem] text-red-300">{t('builder.nameError')}</span> : null}
        </Field>
        <Field label={t('builder.description')}>
          <TextInput
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder={t('builder.descriptionPlaceholder')}
          />
        </Field>
      </div>

      <div className="sticky top-24 z-10 rounded-xl border border-cockpit-700/60 bg-cockpit-900/95 p-3 shadow-cockpit backdrop-blur md:top-14">
        <div className="mb-2 flex items-center justify-between text-[0.6875rem] text-slate-500">
          <span>{t('builder.forecast')}</span>
          <span className="font-mono">
            {formatDuration(total)} · IF {intensity.toFixed(2)} · {tss} TSS
          </span>
        </div>
        <WorkoutSparkline blocks={blocks} ftp={ftp} height={64} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {TYPE_DEFS.map(def => (
          <button
            key={def.id}
            onClick={() => setBlocks(prev => [...prev, newBlock(def.id, t(def.labelKey))])}
            className="flex items-center gap-1 rounded-full border border-cockpit-700 bg-cockpit-850 px-2.5 py-1 text-[0.6875rem] text-slate-400 hover:border-accent/40 hover:text-slate-200"
          >
            <Plus size={11} />
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: def.color }} />
            {t(def.labelKey)}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {blocks.map((block, index) => {
          const type = TYPE_DEFS.find(def => def.id === block.type);
          return (
            <div key={block.id} className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: type?.color }} />
                <span className="w-6 shrink-0 font-mono text-[0.625rem] text-slate-500">{index + 1}</span>
                <Select
                  value={block.type}
                  onChange={e => updateBlock(block.id, { type: e.target.value as WorkoutBlockType })}
                  className="h-8 w-36 text-xs"
                  aria-label={t('builder.blockType')}
                >
                  {TYPE_DEFS.map(def => (
                    <option key={def.id} value={def.id}>
                      {t(def.labelKey)}
                    </option>
                  ))}
                </Select>
                <div className="flex items-center gap-1">
                  <DurationInput seconds={block.duration} onChange={duration => updateBlock(block.id, { duration })} />
                  <span className="text-[0.625rem] text-slate-500">{t('builder.minSec')}</span>
                </div>
                <Select
                  value={block.targetMode}
                  onChange={e => updateBlock(block.id, { targetMode: e.target.value as WorkoutTargetMode })}
                  className="h-8 w-24 text-xs"
                  aria-label={t('builder.targetMode')}
                >
                  <option value="ftp">% FTP</option>
                  <option value="watts">{t('builder.watts')}</option>
                </Select>
                <div className="flex items-center gap-1">
                  <TextInput
                    type="number"
                    min={20}
                    max={400}
                    value={block.targetValue}
                    onChange={e => updateBlock(block.id, { targetValue: Math.max(0, Number(e.target.value)) })}
                    className="h-8 w-20 text-xs"
                    aria-label={t('builder.target')}
                  />
                  <span className="text-[0.625rem] text-slate-500">{block.targetMode === 'ftp' ? '%' : 'W'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <TextInput
                    type="number"
                    min={30}
                    max={160}
                    value={block.cadence ?? ''}
                    onChange={e =>
                      updateBlock(block.id, { cadence: e.target.value ? Number(e.target.value) : undefined })
                    }
                    placeholder={t('builder.cadencePlaceholder')}
                    className="h-8 w-20 text-xs"
                    aria-label={t('builder.cadenceAria')}
                  />
                </div>
                <div className="ml-auto flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => duplicate(index)}
                    aria-label={t('builder.duplicate')}
                  >
                    <Copy size={13} />
                  </Button>
                  {block.type === 'interval' ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => repeatSeries(index)}
                      aria-label={t('builder.repeat')}
                    >
                      <Repeat2 size={13} />
                    </Button>
                  ) : null}
                  <Button size="icon" variant="ghost" onClick={() => move(index, -1)} aria-label={t('builder.moveUp')}>
                    <ArrowUp size={13} />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => move(index, 1)} aria-label={t('builder.moveDown')}>
                    <ArrowDown size={13} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setBlocks(prev => prev.filter(b => b.id !== block.id))}
                    aria-label={t('builder.remove')}
                  >
                    <Trash2 size={13} className="text-red-300/80" />
                  </Button>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 pl-9 text-[0.625rem] text-slate-500">
                <span>
                  {block.targetMode === 'ftp'
                    ? t('builder.wattsAt', { w: Math.round((block.targetValue / 100) * ftp), ftp })
                    : t('builder.percentOfFtp', { pct: Math.round((block.targetValue / Math.max(1, ftp)) * 100) })}
                  {block.cadence ? ` · ${block.cadence} rpm` : ''}
                </span>
                {block.targetEndValue !== undefined ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-violet-300">
                    {t('builder.ramp', {
                      value: `${block.targetEndValue}${block.targetMode === 'ftp' ? '%' : ' W'}`,
                    })}
                    <button
                      onClick={() => updateBlock(block.id, { targetEndValue: undefined })}
                      className="text-violet-300/70 hover:text-violet-200"
                      aria-label={t('builder.removeRampEnd')}
                    >
                      <X size={10} />
                    </button>
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cockpit-700/50 pt-3">
        <div className="flex items-center gap-2 text-[0.6875rem] text-slate-500">
          <Badge tone="accent">{t('builder.blocksCount', { count: blocks.length })}</Badge>
          <span>{formatDuration(total)}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" onClick={save} disabled={blocks.length === 0}>
            <Save size={14} /> {t('builder.save')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
