import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { Button, TextInput } from '@/components/ui';
import { Spinner } from '@/components/ui/Spinner';

/** Entrada de PIN de 4 dígitos para perfiles protegidos. */
export function PinPrompt({
  profileName,
  onSubmit,
  onCancel,
  busy,
}: {
  profileName: string;
  onSubmit: (pin: string) => Promise<boolean>;
  onCancel: () => void;
  busy?: boolean;
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);
  const [locked, setLocked] = useState(false);
  const lockTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (lockTimer.current !== null) window.clearTimeout(lockTimer.current);
    },
    [],
  );

  const submit = async () => {
    if (locked) return;
    if (!/^\d{4}$/.test(pin)) {
      setError(true);
      return;
    }
    setChecking(true);
    try {
      const ok = await onSubmit(pin);
      if (!ok) {
        setError(true);
        setPin('');
        // Pequeño freno tras un PIN incorrecto (protección casual).
        setLocked(true);
        lockTimer.current = window.setTimeout(() => setLocked(false), 3000);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-xl border border-cockpit-700 bg-cockpit-850/80 p-3">
      <p className="flex items-center gap-1.5 text-xs text-slate-300">
        <Lock size={12} className="text-accent" /> PIN de {profileName}
      </p>
      <div className="mt-2 flex gap-2">
        <TextInput
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={4}
          value={pin}
          onChange={e => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
            setError(false);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') void submit();
          }}
          placeholder="••••"
          aria-label="PIN de 4 dígitos"
          className="w-28 text-center font-mono text-lg tracking-[0.4em]"
        />
        <Button size="sm" variant="primary" disabled={busy || checking || locked} onClick={() => void submit()}>
          {checking ? (
            <>
              <Spinner size={13} /> Comprobando…
            </>
          ) : locked ? (
            'Espera 3 s…'
          ) : (
            'Entrar'
          )}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      {error ? <p className="mt-1 text-[0.625rem] text-red-300">PIN incorrecto o incompleto.</p> : null}
    </div>
  );
}
