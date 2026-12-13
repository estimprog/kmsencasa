import { useEffect, useState } from 'react';
import { ChevronRight, Lock, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui';
import { useProfileStore } from '@/store/useProfileStore';
import { PROFILE_GATE_KEY, safeProfileColor } from '@/data/defaultProfile';
import type { LocalProfile } from '@/types';
import { PinPrompt } from './PinPrompt';
import { ProfileCreator } from './ProfileCreator';

function initials(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'C';
}

/**
 * Pantalla «¿Quién va a rodar hoy?»: sólo aparece si hay 2+ perfiles y todavía
 * no se ha elegido en esta pestaña. Con un único perfil no hay fricción.
 */
export function ProfileGate() {
  const profiles = useProfileStore(s => s.profiles);
  const activeProfileId = useProfileStore(s => s.activeProfileId);
  const switchProfile = useProfileStore(s => s.switchProfile);
  const verifyPinFor = useProfileStore(s => s.verifyPinFor);
  const [open, setOpen] = useState(() => {
    try {
      return profiles.length > 1 && !sessionStorage.getItem(PROFILE_GATE_KEY);
    } catch {
      return profiles.length > 1;
    }
  });
  const [pinProfile, setPinProfile] = useState<LocalProfile | null>(null);
  const [pinBusy, setPinBusy] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const finish = () => {
    try {
      sessionStorage.setItem(PROFILE_GATE_KEY, '1');
    } catch {
      /* ignorado */
    }
    setOpen(false);
    setPinProfile(null);
  };

  if (!open || profiles.length < 2) return null;
  const active = profiles.find(p => p.id === activeProfileId) ?? profiles[0];

  // «Continuar» con el perfil activo tampoco puede saltarse su PIN.
  const continueWithActive = () => {
    if (active?.pinHash) {
      setPinProfile(active);
      return;
    }
    finish();
  };

  const choose = async (profile: LocalProfile) => {
    if (profile.pinHash) {
      setPinProfile(profile);
      return;
    }
    switchProfile(profile.id);
    finish();
  };

  return (
    <div className="fixed inset-0 z-[1400] flex items-center justify-center overflow-y-auto bg-cockpit-950/95 p-4 backdrop-blur">
      <div className="w-full max-w-3xl">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent ring-1 ring-accent/30">
            <Users size={26} />
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">¿Quién va a rodar hoy?</h2>
          <p className="mt-1 text-xs text-slate-500">
            Elige tu perfil. Todo se queda en este dispositivo: sin cuentas ni contraseñas.
          </p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {profiles.map(profile => {
            const isActive = profile.id === activeProfileId;
            return (
              <button
                key={profile.id}
                onClick={() => void choose(profile)}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${
                  isActive
                    ? 'border-accent/40 bg-accent/5'
                    : 'border-cockpit-700 bg-cockpit-900/80 hover:border-accent/30'
                }`}
              >
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold text-cockpit-950"
                  style={{ background: safeProfileColor(profile.color) }}
                >
                  {initials(profile.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-slate-100">
                    {profile.name}
                    {profile.pinHash ? <Lock size={11} className="shrink-0 text-slate-500" /> : null}
                  </span>
                  <span className="block text-[0.6875rem] text-slate-500">
                    FTP {profile.ftp} W · {(profile.ftp / Math.max(1, profile.weightKg)).toFixed(2)} W/kg
                  </span>
                  <span className="block text-[0.625rem] text-slate-500">
                    {profile.weightKg} kg · FC máx {profile.maxHr}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-slate-500" />
              </button>
            );
          })}

          <button
            onClick={() => setCreatorOpen(true)}
            className="flex min-h-[88px] items-center justify-center gap-2 rounded-2xl border border-dashed border-cockpit-600 p-4 text-xs text-slate-400 transition-colors hover:border-accent/40 hover:text-slate-200"
          >
            <Plus size={16} /> Nuevo ciclista
          </button>
        </div>

        {pinProfile ? (
          <div className="mx-auto mt-4 max-w-md">
            <PinPrompt
              key={pinProfile.id}
              profileName={pinProfile.name}
              busy={pinBusy}
              onCancel={() => setPinProfile(null)}
              onSubmit={async pin => {
                setPinBusy(true);
                try {
                  const ok = await verifyPinFor(pinProfile.id, pin);
                  if (ok) {
                    switchProfile(pinProfile.id);
                    finish();
                  }
                  return ok;
                } finally {
                  setPinBusy(false);
                }
              }}
            />
          </div>
        ) : null}

        <div className="mt-5 text-center">
          <Button variant="ghost" size="sm" onClick={continueWithActive}>
            Continuar con {active?.name ?? 'el perfil activo'} <ChevronRight size={12} />
          </Button>
        </div>
      </div>

      <ProfileCreator open={creatorOpen} onClose={() => setCreatorOpen(false)} onCreated={() => finish()} />
    </div>
  );
}
