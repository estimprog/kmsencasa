import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button, Field, Modal, TextInput } from '@/components/ui';
import { Spinner } from '@/components/ui/Spinner';
import { useProfileStore } from '@/store/useProfileStore';
import { useAppStore } from '@/store/useAppStore';
import { PROFILE_COLORS } from '@/data/defaultProfile';
import type { LocalProfile } from '@/types';

/** Alta de un nuevo ciclista local (sin cuentas ni contraseñas). */
export function ProfileCreator({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (profile: LocalProfile) => void;
}) {
  const addProfile = useProfileStore(s => s.addProfile);
  const toast = useAppStore(s => s.toast);
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('72');
  const [ftp, setFtp] = useState('200');
  const [maxHr, setMaxHr] = useState('185');
  const [restHr, setRestHr] = useState('55');
  const [color, setColor] = useState<string>(PROFILE_COLORS[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    const weightKg = Number(weight);
    const ftpValue = Number(ftp);
    if (!name.trim()) {
      setError('Ponle un nombre al ciclista.');
      return;
    }
    if (!(weightKg > 0) || !(ftpValue > 0)) {
      setError('El peso y el FTP deben ser mayores que 0.');
      return;
    }
    setBusy(true);
    try {
      const created = await addProfile({
        name: name.trim(),
        weightKg,
        ftp: ftpValue,
        maxHr: Number(maxHr) || undefined,
        restHr: Number(restHr) || undefined,
        color,
      });
      toast(`Perfil «${created.name}» creado`, 'success');
      setName('');
      setError('');
      onCreated?.(created);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo ciclista"
      subtitle="Perfil local en este dispositivo"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void create()}>
            {busy ? <Spinner size={14} /> : <UserPlus size={14} />} {busy ? 'Creando…' : 'Crear ciclista'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3">
        <Field label="Nombre">
          <TextInput value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Ana" autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Peso" hint="kg">
            <TextInput type="number" min={30} max={250} value={weight} onChange={e => setWeight(e.target.value)} />
          </Field>
          <Field label="FTP" hint="vatios">
            <TextInput type="number" min={50} max={2000} value={ftp} onChange={e => setFtp(e.target.value)} />
          </Field>
          <Field label="FC máxima" hint="bpm">
            <TextInput type="number" min={100} max={240} value={maxHr} onChange={e => setMaxHr(e.target.value)} />
          </Field>
          <Field label="FC reposo" hint="bpm">
            <TextInput type="number" min={30} max={150} value={restHr} onChange={e => setRestHr(e.target.value)} />
          </Field>
        </div>
        <div>
          <span className="label mb-1.5 block">Color del perfil</span>
          <div className="flex flex-wrap gap-2">
            {PROFILE_COLORS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                aria-pressed={color === c}
                className={`h-8 w-8 rounded-full transition-transform ${color === c ? 'scale-110 ring-2 ring-white/80 ring-offset-2 ring-offset-cockpit-900' : 'hover:scale-105'}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        {error ? <p className="text-[0.6875rem] text-red-300">{error}</p> : null}
        <p className="text-[0.625rem] leading-relaxed text-slate-500">
          El perfil se guarda en este navegador. Rutas y sensores son compartidos; historial, logros, entrenamientos y
          fantasmas son de cada ciclista.
        </p>
      </div>
    </Modal>
  );
}
