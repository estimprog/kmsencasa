import { useCallback, useEffect, useRef, useState } from 'react';
import { Bike, ChevronRight, ExternalLink, HeartPulse, Lock, User, Zap } from 'lucide-react';
import { Badge, Button, Card, CardTitle, Field, SectionTitle, TextInput } from '@/components/ui';
import { AutosavePill, type AutosaveStatus } from '@/components/ui/AutosavePill';
import { useProfileStore } from '@/store/useProfileStore';
import { useAppStore } from '@/store/useAppStore';
import { hrZones, powerZones } from '@/lib/zones';
import { clamp } from '@/lib/utils';
import { APP } from '@/config/app';

function validationErrors(draft: {
  weightKg: number;
  bikeWeightKg: number;
  ftp: number;
  maxHr: number;
  restHr: number;
}): string[] {
  const errors: string[] = [];
  if (!(draft.weightKg > 0)) errors.push('El peso del ciclista debe ser mayor que 0.');
  if (!(draft.bikeWeightKg > 0)) errors.push('El peso de la bici debe ser mayor que 0.');
  if (!(draft.ftp > 0)) errors.push('El FTP debe ser mayor que 0.');
  if (draft.restHr >= draft.maxHr) errors.push('La FC en reposo debe ser menor que la FC máxima.');
  return errors;
}

export function ProfileView() {
  const profile = useProfileStore(s => s.profile);
  const update = useProfileStore(s => s.update);
  const updateBike = useProfileStore(s => s.updateBike);
  const setView = useAppStore(s => s.setView);
  const [draft, setDraft] = useState(profile);
  const [bikeDraft, setBikeDraft] = useState(profile.bike);
  const [status, setStatus] = useState<AutosaveStatus>('saved');
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinStatus, setPinStatus] = useState('');
  const [typing, setTyping] = useState(false);
  const activeLocal = useProfileStore(s => s.profiles.find(p => p.id === s.activeProfileId));
  const setPin = useProfileStore(s => s.setPin);
  const verifyPinFor = useProfileStore(s => s.verifyPinFor);
  const activeProfileId = useProfileStore(s => s.activeProfileId);
  const dirtyRef = useRef(false);
  const latestRef = useRef({ draft, bikeDraft });
  latestRef.current = { draft, bikeDraft };

  // Si se cambia de ciclista desde el selector, el borrador no debe pisar al nuevo.
  useEffect(() => {
    const next = useProfileStore.getState().profile;
    dirtyRef.current = false;
    setDraft(next);
    setBikeDraft(next.bike);
    setStatus('saved');
  }, [activeProfileId]);

  const errors = validationErrors(draft);
  const valid = errors.length === 0;
  const pzones = powerZones(Math.max(1, draft.ftp));
  const hzones = valid ? hrZones(draft.maxHr, draft.restHr) : [];
  const wkg = draft.weightKg > 0 ? draft.ftp / draft.weightKg : 0;

  // Estable (usa refs y acciones de zustand): no reinicia el debounce en cada render.
  const saveNow = useCallback(() => {
    const { draft: latestDraft, bikeDraft: latestBike } = latestRef.current;
    if (validationErrors(latestDraft).length) return;
    const maxHr = Math.round(clamp(latestDraft.maxHr, 100, 240));
    const restHr = Math.min(Math.round(clamp(latestDraft.restHr, 30, 150)), maxHr - 1);
    update({
      name: latestDraft.name.trim() || 'Ciclista',
      weightKg: clamp(latestDraft.weightKg, 30, 250),
      bikeWeightKg: clamp(latestDraft.bikeWeightKg, 1, 40),
      ftp: Math.round(clamp(latestDraft.ftp, 50, 2000)),
      maxHr,
      restHr,
      heightCm: latestDraft.heightCm ? clamp(latestDraft.heightCm, 120, 230) : undefined,
      configuredAt: useProfileStore.getState().profile.configuredAt ?? Date.now(),
    });
    updateBike(latestBike);
    dirtyRef.current = false;
  }, [update, updateBike]);

  // Autoguardado con debounce de 450 ms, sólo cuando el usuario no está
  // escribiendo (evita guardar y clampear valores intermedios, p. ej. «7» en FTP).
  useEffect(() => {
    if (!dirtyRef.current || typing) return;
    if (!valid) {
      setStatus('error');
      return;
    }
    setStatus('saving');
    const id = window.setTimeout(() => {
      saveNow();
      setStatus('saved');
    }, 450);
    return () => window.clearTimeout(id);
  }, [draft, bikeDraft, valid, typing, saveNow]);

  // Vuelca cambios pendientes si el usuario cambia de pantalla antes del debounce.
  useEffect(
    () => () => {
      if (dirtyRef.current) saveNow();
    },
    // saveNow es estable y usa refs: el cleanup no necesita dependencias volátiles.
    [saveNow],
  );

  const edit = (patch: Partial<typeof draft>) => {
    dirtyRef.current = true;
    setDraft(d => ({ ...d, ...patch }));
  };
  const editBike = (patch: Partial<typeof bikeDraft>) => {
    dirtyRef.current = true;
    setBikeDraft(b => ({ ...b, ...patch }));
  };

  const numberField = (
    label: string,
    value: number | undefined,
    onChange: (v: number) => void,
    opts: { min?: number; max?: number; step?: number; suffix?: string; hint?: string; error?: boolean } = {},
  ) => (
    <Field label={label} hint={opts.hint}>
      <div className="flex items-center gap-2">
        <TextInput
          type="number"
          value={Number.isFinite(value) ? value : ''}
          min={opts.min}
          max={opts.max}
          step={opts.step ?? 1}
          onChange={e => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          className={opts.error ? 'border-red-500/60' : undefined}
          aria-invalid={opts.error}
        />
        {opts.suffix ? <span className="text-xs text-slate-500">{opts.suffix}</span> : null}
      </div>
    </Field>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <SectionTitle
          hint={<AutosavePill status={status} message={!valid ? 'Revisa los valores' : undefined} />}
          tip="Tu perfil se guarda sólo en este navegador. Se autoguarda al editar; FTP y frecuencia cardiaca alimentan las zonas y los entrenamientos."
        >
          Perfil del ciclista
        </SectionTitle>
        <p className="text-xs text-slate-500">
          Tus datos nunca salen del navegador salvo que exportes un backup cifrado.
        </p>
      </div>

      {errors.length ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[0.6875rem] text-red-300">
          <ul className="list-disc space-y-0.5 pl-4">
            {errors.map(error => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle
            title="Datos personales"
            subtitle="Se usan para el modelo físico y las zonas"
            icon={<User size={16} />}
            tip="El FTP se usa para % FTP, zonas y TSS. La FC máxima y de reposo calculan las zonas de pulso por Karvonen."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre" className="sm:col-span-2">
              <TextInput value={draft.name} onChange={e => edit({ name: e.target.value })} />
            </Field>
            {numberField('Peso del ciclista', draft.weightKg, v => edit({ weightKg: v }), {
              min: 30,
              max: 200,
              step: 0.1,
              suffix: 'kg',
              error: !(draft.weightKg > 0),
            })}
            {numberField('Peso de la bici', draft.bikeWeightKg, v => edit({ bikeWeightKg: v }), {
              min: 1,
              max: 40,
              step: 0.1,
              suffix: 'kg',
              error: !(draft.bikeWeightKg > 0),
            })}
            {numberField('Altura', draft.heightCm, v => edit({ heightCm: v }), { min: 120, max: 230, suffix: 'cm' })}
            <Field label="FTP" hint="Potencia en umbral de 1 h">
              <div className="flex items-center gap-2">
                <TextInput
                  type="number"
                  value={draft.ftp}
                  min={50}
                  max={600}
                  onChange={e => edit({ ftp: Number(e.target.value) })}
                  className={!(draft.ftp > 0) ? 'border-red-500/60' : undefined}
                  aria-invalid={!(draft.ftp > 0)}
                />
                <span className="text-xs text-slate-500">W</span>
              </div>
              <button
                onClick={() => setView('workouts')}
                className="mt-1 inline-flex items-center gap-0.5 text-[0.6875rem] text-accent hover:underline"
              >
                Ir a Entrenamientos <ChevronRight size={10} />
              </button>
            </Field>
            {numberField('FC máxima', draft.maxHr, v => edit({ maxHr: v }), {
              min: 100,
              max: 230,
              suffix: 'bpm',
              error: draft.restHr >= draft.maxHr,
            })}
            {numberField('FC en reposo', draft.restHr, v => edit({ restHr: v }), {
              min: 30,
              max: 120,
              suffix: 'bpm',
              error: draft.restHr >= draft.maxHr,
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-cockpit-700 bg-cockpit-850/60 px-3 py-2 text-xs text-slate-400">
            <Zap size={14} className="text-accent" /> FTP/kg:{' '}
            <span className="numeric font-semibold text-slate-200">{wkg.toFixed(2)} W/kg</span>
          </div>
        </Card>

        <Card>
          <CardTitle
            title="Medidas de la bicicleta"
            subtitle="Ficha opcional de biomecánica"
            icon={<Bike size={16} />}
            tip="Altura de sillín, retroceso, alcance y bielas. Son datos opcionales que se guardan con tu perfil."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {numberField('Altura del sillín', bikeDraft.saddleHeightMm, v => editBike({ saddleHeightMm: v }), {
              min: 400,
              max: 900,
              suffix: 'mm',
            })}
            {numberField('Retroceso del sillín', bikeDraft.saddleSetbackMm, v => editBike({ saddleSetbackMm: v }), {
              min: 0,
              max: 200,
              suffix: 'mm',
            })}
            {numberField('Alcance (reach)', bikeDraft.reachMm, v => editBike({ reachMm: v }), {
              min: 200,
              max: 600,
              suffix: 'mm',
            })}
            {numberField('Longitud de bielas', bikeDraft.crankLengthMm, v => editBike({ crankLengthMm: v }), {
              min: 140,
              max: 200,
              step: 2.5,
              suffix: 'mm',
            })}
            <Field label="Notas" className="sm:col-span-2">
              <TextInput
                value={bikeDraft.notes ?? ''}
                onChange={e => editBike({ notes: e.target.value })}
                placeholder="Ej. talla M, potencia 100 mm…"
              />
            </Field>
          </div>
          <div className="mt-3 rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 p-3">
            <p className="label mb-1.5">Más apps de ciclismo de estimprog</p>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.6875rem] text-slate-500">
              <ExternalLink size={11} className="shrink-0" />
              <a
                href={APP.medidasBiciPlus}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                Medidas Bici Plus <ExternalLink size={9} />
              </a>
              <span>· calcula tus medidas de forma guiada.</span>
            </div>
          </div>
        </Card>

        <Card>
          <CardTitle title="Zonas de potencia" subtitle={`Basadas en FTP ${draft.ftp} W`} icon={<Zap size={16} />} />
          <ul className="space-y-1.5">
            {pzones.map(z => (
              <li key={z.zone} className="flex items-center gap-3 rounded-lg bg-cockpit-850/50 px-3 py-2">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[0.625rem] font-bold"
                  style={{ background: `${z.color}22`, color: z.color }}
                >
                  Z{z.zone}
                </span>
                <span className="flex-1 text-xs text-slate-300">{z.name}</span>
                <span className="numeric text-[0.6875rem] text-slate-400">
                  {z.min}–{z.zone === 7 ? '∞' : z.max} W
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardTitle
            title="Zonas de pulso"
            subtitle="Método Karvonen (reserva cardiaca)"
            icon={<HeartPulse size={16} />}
          />
          {valid ? (
            <ul className="space-y-1.5">
              {hzones.map(z => (
                <li key={z.zone} className="flex items-center gap-3 rounded-lg bg-cockpit-850/50 px-3 py-2">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[0.625rem] font-bold"
                    style={{ background: `${z.color}22`, color: z.color }}
                  >
                    Z{z.zone}
                  </span>
                  <span className="flex-1 text-xs text-slate-300">{z.name}</span>
                  <span className="numeric text-[0.6875rem] text-slate-400">
                    {z.min}–{z.max} bpm
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-[0.6875rem] text-red-300">
              Corrige la FC máxima y la FC en reposo para calcular las zonas.
            </p>
          )}
          <div className="mt-3 flex items-center gap-2 text-[0.6875rem] text-slate-500">
            <Badge tone="neutral">FC máx {draft.maxHr}</Badge>
            <Badge tone="neutral">Reposo {draft.restHr}</Badge>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardTitle
            title="Protección del perfil"
            subtitle="PIN opcional de 4 dígitos"
            icon={<Lock size={16} />}
            tip="Evita que alguien cambie de perfil o borre tus datos por accidente. Es una protección casual: no cifra la información ni sustituye a un backup."
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <Badge tone={activeLocal?.pinHash ? 'success' : 'neutral'}>
                {activeLocal?.pinHash ? 'PIN activo' : 'Sin PIN'}
              </Badge>
              <TextInput
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinDraft}
                onChange={e => {
                  setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setPinStatus('');
                }}
                placeholder="••••"
                aria-label="PIN de 4 dígitos"
                className="w-24 text-center font-mono tracking-[0.4em]"
              />
              <TextInput
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinConfirm}
                onChange={e => {
                  setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setPinStatus('');
                }}
                placeholder="Repite"
                aria-label="Repite el PIN"
                className="w-24 text-center font-mono tracking-[0.4em]"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  if (!activeLocal) return;
                  if (!/^\d{4}$/.test(pinDraft)) {
                    setPinStatus('El PIN debe tener 4 dígitos.');
                    return;
                  }
                  if (pinDraft !== pinConfirm) {
                    setPinStatus('Los PIN no coinciden.');
                    return;
                  }
                  await setPin(activeLocal.id, pinDraft);
                  setPinDraft('');
                  setPinConfirm('');
                  setPinStatus('PIN guardado.');
                }}
              >
                Guardar PIN
              </Button>
              {activeLocal?.pinHash ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    if (!activeLocal) return;
                    // Quitar el PIN también exige conocerlo.
                    if (!(await verifyPinFor(activeLocal.id, pinDraft))) {
                      setPinStatus('Introduce el PIN actual (arriba) para quitarlo.');
                      return;
                    }
                    await setPin(activeLocal.id, null);
                    setPinDraft('');
                    setPinConfirm('');
                    setPinStatus('PIN eliminado.');
                  }}
                >
                  Quitar
                </Button>
              ) : null}
            </div>
            {pinStatus ? <span className="text-[0.6875rem] text-slate-500">{pinStatus}</span> : null}
          </div>
          <p className="mt-2 text-[0.625rem] leading-relaxed text-slate-500">
            Si activas un PIN, se pedirá al cambiar a este perfil. No se puede recuperar: si lo olvidas, podrás seguir
            usando el perfil activo, pero el selector pedirá el PIN.
          </p>
        </Card>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-cockpit-700/50 bg-cockpit-900/40 px-4 py-3">
        <span className="text-[0.6875rem] text-slate-500">
          Los cambios se guardan automáticamente en este navegador.
        </span>
        <AutosavePill status={status} message={!valid ? 'Revisa los valores' : undefined} />
      </div>
    </div>
  );
}
