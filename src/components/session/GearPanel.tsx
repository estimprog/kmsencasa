import { ChevronDown, ChevronUp, Cog } from 'lucide-react';
import { Badge } from '@/components/ui';
import { useSessionStore } from '@/store/useSessionStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { gearLabel } from '@/lib/gears';
import { buildGears, gearAtIndex } from '@/lib/gears';
import { useI18n } from '@/i18n';

/** Indicador visual de la marcha virtual actual (estilo Zwift Cog). */
export function GearPanel() {
  const { t } = useI18n();
  const gearIndex = useSessionStore(s => s.gearIndex);
  const gearCount = useSessionStore(s => s.gearCount);
  const gearDevelopment = useSessionStore(s => s.gearDevelopment);
  const shiftGear = useSessionStore(s => s.shiftGear);
  const config = useSettingsStore(s => s.settings.gears);
  const gear = gearAtIndex(buildGears(config), gearIndex);

  return (
    <div className="panel p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-slate-500">
          <Cog size={13} /> {t('gear.title')}
        </div>
        <Badge tone="accent">1×{gearCount}</Badge>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={() => shiftGear(-1)}
          disabled={gearIndex <= 1}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-cockpit-600 bg-cockpit-800 text-slate-300 transition-colors hover:border-accent/50 hover:text-white disabled:opacity-30"
          aria-label={t('session.gearDown')}
        >
          <ChevronDown size={22} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <div className="numeric text-3xl font-bold leading-none text-slate-50">
            {gearIndex}
            <span className="text-base font-medium text-slate-500"> / {gearCount}</span>
          </div>
          <div className="mt-1 truncate font-mono text-[0.625rem] text-slate-500">{gearLabel(gear, config)}</div>
        </div>
        <button
          onClick={() => shiftGear(1)}
          disabled={gearIndex >= gearCount}
          className="flex h-12 w-12 items-center justify-center rounded-xl border border-cockpit-600 bg-cockpit-800 text-slate-300 transition-colors hover:border-accent/50 hover:text-white disabled:opacity-30"
          aria-label={t('session.gearUp')}
        >
          <ChevronUp size={22} />
        </button>
      </div>

      <div className="mt-3 flex gap-[3px]">
        {Array.from({ length: Math.min(gearCount, 28) }).map((_, i) => {
          const active = Math.round(((i + 1) / Math.min(gearCount, 28)) * gearCount) === gearIndex;
          const passed = i + 1 <= (gearIndex / gearCount) * Math.min(gearCount, 28);
          return (
            <span
              key={i}
              className="h-5 flex-1 rounded-sm transition-colors"
              style={{
                background: active ? '#22d3ee' : passed ? 'rgba(34,211,238,0.35)' : '#1b2432',
                boxShadow: active ? '0 0 8px -2px rgba(34,211,238,0.35)' : undefined,
              }}
            />
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[0.625rem] text-slate-500">
        <span>{gearIndex <= gearCount / 2 ? t('gear.short') : t('gear.long')}</span>
        <span>
          {gearDevelopment.toFixed(2)} {t('gear.perTurn')}
        </span>
      </div>
    </div>
  );
}
