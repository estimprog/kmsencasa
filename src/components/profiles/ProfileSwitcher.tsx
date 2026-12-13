import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Lock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { useProfileStore } from '@/store/useProfileStore';
import { useAppStore } from '@/store/useAppStore';
import { useSessionStore } from '@/store/useSessionStore';
import { safeProfileColor } from '@/data/defaultProfile';
import { cn } from '@/lib/utils';
import type { LocalProfile } from '@/types';
import { PinPrompt } from './PinPrompt';
import { ProfileCreator } from './ProfileCreator';

function initials(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || 'C';
}

/** Selector rápido de ciclista en la barra superior (estilo Netflix/Zwift). */
export function ProfileSwitcher() {
  const profiles = useProfileStore(s => s.profiles);
  const activeProfileId = useProfileStore(s => s.activeProfileId);
  const switchProfile = useProfileStore(s => s.switchProfile);
  const verifyPinFor = useProfileStore(s => s.verifyPinFor);
  const deleteProfile = useProfileStore(s => s.deleteProfile);
  const setView = useAppStore(s => s.setView);
  const sessionActive = useSessionStore(s => s.active);
  const [open, setOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [pinProfile, setPinProfile] = useState<LocalProfile | null>(null);
  const [pinIntent, setPinIntent] = useState<'switch' | 'delete'>('switch');
  const [pinBusy, setPinBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LocalProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  const active = profiles.find(p => p.id === activeProfileId) ?? profiles[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setPinProfile(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinProfile(null);
      }
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const afterSwitch = () => {
    useSessionStore.getState().resetSession();
    useAppStore.getState().clearHistorySession();
    setPinProfile(null);
    setOpen(false);
  };

  const choose = async (profile: LocalProfile) => {
    if (sessionActive) {
      useAppStore.getState().toast('Termina o descarta la sesión antes de cambiar de perfil.', 'warning');
      return;
    }
    if (profile.id === activeProfileId) {
      setOpen(false);
      return;
    }
    if (profile.pinHash) {
      setPinIntent('switch');
      setPinProfile(profile);
      return;
    }
    switchProfile(profile.id);
    afterSwitch();
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Cambiar de ciclista · ${active?.name ?? 'Ciclista'}`}
        className="focus-ring flex items-center gap-2 rounded-full border border-cockpit-700 bg-cockpit-850 py-1 pl-1 pr-3 text-xs text-slate-300 hover:border-accent/40"
      >
        <span
          className="flex h-6 w-6 items-center justify-center rounded-full text-[0.625rem] font-bold text-cockpit-950"
          style={{ background: safeProfileColor(active?.color) }}
        >
          {initials(active?.name ?? 'Ciclista')}
        </span>
        <span className="hidden max-w-[110px] truncate sm:inline">{active?.name ?? 'Ciclista'}</span>
        <ChevronDown size={12} className={cn('text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-2xl border border-cockpit-700 bg-cockpit-900/98 shadow-cockpit backdrop-blur">
          <div className="flex items-center gap-2 border-b border-cockpit-700/60 px-3 py-2 text-[0.625rem] uppercase tracking-wider text-slate-500">
            <Users size={12} /> Perfiles de este dispositivo
          </div>
          <ul className="max-h-64 overflow-y-auto p-1.5">
            {profiles.map(profile => {
              const isActive = profile.id === activeProfileId;
              return (
                <li
                  key={profile.id}
                  className={cn('flex items-center gap-1 rounded-xl pr-1', isActive && 'bg-accent/10')}
                >
                  <button
                    onClick={() => void choose(profile)}
                    className={cn(
                      'flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors',
                      !isActive && 'hover:bg-cockpit-800',
                    )}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-cockpit-950"
                      style={{ background: safeProfileColor(profile.color) }}
                    >
                      {initials(profile.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-200">{profile.name}</span>
                      <span className="block text-[0.625rem] text-slate-500">
                        {profile.ftp} W · {(profile.ftp / Math.max(1, profile.weightKg)).toFixed(2)} W/kg
                      </span>
                    </span>
                    {isActive ? (
                      <Check size={14} className="shrink-0 text-accent" />
                    ) : profile.pinHash ? (
                      <Lock size={12} className="shrink-0 text-slate-500" />
                    ) : null}
                  </button>
                  {profiles.length > 1 ? (
                    <button
                      onClick={() => {
                        // Borrar un perfil protegido también exige su PIN.
                        if (profile.pinHash) {
                          setPinIntent('delete');
                          setPinProfile(profile);
                        } else {
                          setDeleteTarget(profile);
                        }
                      }}
                      className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-red-500/10 hover:text-red-300"
                      aria-label={`Eliminar perfil ${profile.name}`}
                      title="Eliminar perfil"
                    >
                      <Trash2 size={13} />
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>

          {pinProfile ? (
            <div className="border-t border-cockpit-700/60 p-2">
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
                      if (pinIntent === 'delete') {
                        setDeleteTarget(pinProfile);
                        setPinProfile(null);
                      } else {
                        switchProfile(pinProfile.id);
                        afterSwitch();
                      }
                    }
                    return ok;
                  } finally {
                    setPinBusy(false);
                  }
                }}
              />
            </div>
          ) : null}

          <div className="border-t border-cockpit-700/60 p-1.5">
            <button
              onClick={() => {
                if (sessionActive) {
                  useAppStore.getState().toast('Termina o descarta la sesión antes de añadir un ciclista.', 'warning');
                  return;
                }
                setCreatorOpen(true);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-cockpit-800"
            >
              <Plus size={14} className="text-accent" /> Añadir ciclista
            </button>
            <button
              onClick={() => {
                setOpen(false);
                setView('profile');
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-cockpit-800"
            >
              <Pencil size={13} className="text-slate-500" /> Editar perfil actual
            </button>
          </div>
        </div>
      ) : null}

      <Modal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Eliminar perfil"
        subtitle={deleteTarget ? `Perfil «${deleteTarget.name}»` : undefined}
        size="sm"
      >
        <p className="text-xs leading-relaxed text-slate-400">
          Se borrarán{' '}
          <strong className="text-slate-200">sus sesiones, logros, entrenamientos propios y fantasmas</strong>. Las
          rutas compartidas, los entrenamientos oficiales y los ajustes del dispositivo se conservan. Esta acción no se
          puede deshacer.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={deleting}
            onClick={async () => {
              if (!deleteTarget) return;
              setDeleting(true);
              try {
                const deletingActive = deleteTarget.id === activeProfileId;
                const ok = await deleteProfile(deleteTarget.id);
                if (ok) {
                  useAppStore.getState().toast(`Perfil «${deleteTarget.name}» eliminado`, 'info');
                  setDeleteTarget(null);
                  if (deletingActive) afterSwitch();
                }
              } catch (err) {
                useAppStore.getState().toast(`No se pudo eliminar el perfil: ${(err as Error).message}`, 'error');
              } finally {
                setDeleting(false);
              }
            }}
          >
            <Trash2 size={13} /> {deleting ? 'Eliminando…' : 'Eliminar perfil'}
          </Button>
        </div>
      </Modal>

      <ProfileCreator
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => {
          useSessionStore.getState().resetSession();
          useAppStore.getState().clearHistorySession();
        }}
      />
    </div>
  );
}
