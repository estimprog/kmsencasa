import { useEffect, useRef, useState } from 'react';
import {
  Bike,
  Bluetooth,
  Cloud,
  CloudDownload,
  CloudUpload,
  Cookie,
  Database,
  ExternalLink,
  Fan,
  FileDown,
  FileUp,
  Gamepad2,
  Github,
  HardDriveDownload,
  Info,
  Lock,
  Mail,
  MapPin,
  Radio,
  Settings2,
  ShieldCheck,
  Trash2,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card, CardTitle, Field, Modal, SectionTitle, Select, TextInput, Toggle } from '@/components/ui';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useConsentStore } from '@/store/useConsentStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { useSessionStore } from '@/store/useSessionStore';
import { Spinner } from '@/components/ui/Spinner';
import { beep, ensureAudio, speak } from '@/lib/audio';
import { APP, DEFAULT_GEAR_CONFIG } from '@/config/app';
import { ENV } from '@/config/env';
import { buildGears } from '@/lib/gears';
import { powerMatch } from '@/services/ble/powermatch';
import { connectFanBle, fanBleConnected } from '@/services/ble/fan';
import { clearAllData } from '@/services/storage/db';
import { backupBlob, decryptBackup, encryptBackup, parseBackupFile } from '@/services/crypto/backup';
import {
  currentToken,
  downloadBackup,
  ensureBackupFolder,
  listBackups,
  signInWithGoogle,
  signOutGoogle,
  uploadBackup,
  type DriveFile,
} from '@/services/drive/googleDrive';
import { applyBackupPayload, currentBackupPayload, type BackupScope } from '@/services/backup/backupData';
import { formatDate, readFileAsText, saveBlob } from '@/lib/utils';
import { useI18n } from '@/i18n';
import type { AppLanguage, BackupPayload, SettingsSection } from '@/types';

type Tab = SettingsSection;

const TABS: Array<{ id: Tab; label: string; icon: typeof Settings2 }> = [
  { id: 'general', label: 'General', icon: Settings2 },
  { id: 'gears', label: 'Marchas', icon: Bike },
  { id: 'sensors', label: 'Sensores y control', icon: Radio },
  { id: 'data', label: 'Datos y backup', icon: Database },
  { id: 'privacy', label: 'Privacidad y anuncios', icon: ShieldCheck },
  { id: 'about', label: 'Acerca de', icon: Info },
];

export function SettingsView() {
  const [tab, setTab] = useState<Tab>(() => useAppStore.getState().settingsSection ?? 'general');

  useEffect(() => {
    if (useAppStore.getState().settingsSection) useAppStore.getState().setSettingsSection(null);
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <SectionTitle tip="Todos los ajustes se guardan en IndexedDB de este navegador. Puedes exportarlos cifrados desde Datos y backup.">
          Ajustes
        </SectionTitle>
        <p className="text-xs text-slate-500">Configura la app, tus sensores, backups cifrados y privacidad.</p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Secciones de ajustes">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              role="tab"
              id={`settings-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`settings-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={e => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                const index = TABS.findIndex(x => x.id === tab);
                const next = TABS[(index + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
                setTab(next.id);
                document.getElementById(`settings-tab-${next.id}`)?.focus();
              }}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'border-accent/40 bg-accent/10 text-accent-soft'
                  : 'border-cockpit-700 bg-cockpit-850 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon size={13} /> {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`}>
        {tab === 'general' ? <GeneralTab /> : null}
        {tab === 'gears' ? <GearsTab /> : null}
        {tab === 'sensors' ? <SensorsTab /> : null}
        {tab === 'data' ? <DataTab /> : null}
        {tab === 'privacy' ? <PrivacyTab /> : null}
        {tab === 'about' ? <AboutTab /> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* General                                                             */
/* ------------------------------------------------------------------ */

function GeneralTab() {
  const { t } = useI18n();
  const settings = useSettingsStore(s => s.settings);
  const update = useSettingsStore(s => s.update);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle
          title={t('settings.interface')}
          subtitle={t('settings.interfaceSub')}
          icon={<Settings2 size={16} />}
          tip={t('settings.interfaceTip')}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('settings.language')} hint={t('settings.languageHint')}>
            <Select value={settings.language} onChange={e => update({ language: e.target.value as AppLanguage })}>
              <option value="es">Español</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <Field label={t('settings.units')}>
            <Select value={settings.units} onChange={e => update({ units: e.target.value as 'metric' | 'imperial' })}>
              <option value="metric">{t('settings.metric')}</option>
              <option value="imperial">{t('settings.imperial')}</option>
            </Select>
          </Field>
          <Field label={t('settings.autoLap')} hint={t('settings.autoLapHint')}>
            <Select
              value={settings.autoLapEverySec}
              onChange={e => update({ autoLapEverySec: Number(e.target.value) })}
            >
              <option value={0}>{t('settings.off')}</option>
              <option value={300}>{t('settings.every5')}</option>
              <option value={600}>{t('settings.every10')}</option>
              <option value={1200}>{t('settings.every20')}</option>
            </Select>
          </Field>
          <Field label={t('settings.smoothing')} hint={t('settings.smoothingHint')}>
            <Select
              value={settings.powerSmoothingSec}
              onChange={e => update({ powerSmoothingSec: Number(e.target.value) })}
            >
              <option value={0}>{t('settings.instant')}</option>
              <option value={3}>{t('settings.avg3')}</option>
              <option value={10}>{t('settings.avg10')}</option>
            </Select>
          </Field>
          <Field label={t('settings.uiScale')} hint={t('settings.uiScaleHint')}>
            <Select value={settings.uiScale} onChange={e => update({ uiScale: Number(e.target.value) })}>
              <option value={1}>{t('settings.normal')}</option>
              <option value={1.125}>{t('settings.large')}</option>
              <option value={1.25}>{t('settings.veryLarge')}</option>
              <option value={1.5}>{t('settings.tv')}</option>
            </Select>
          </Field>
        </div>
        <p className="mt-3 text-[0.6875rem] text-slate-500">{t('settings.spanishNote')}</p>
      </Card>

      <Card>
        <CardTitle
          title={t('settings.soundVoice')}
          subtitle={t('settings.soundVoiceSub')}
          icon={<Volume2 size={16} />}
          tip={t('settings.soundVoiceTip')}
        />
        <div className="space-y-4">
          <Toggle
            checked={settings.soundEnabled}
            onChange={soundEnabled => update({ soundEnabled })}
            label={t('settings.beeps')}
            description={t('settings.beepsDesc')}
          />
          <Toggle
            checked={settings.voiceEnabled}
            onChange={voiceEnabled => update({ voiceEnabled })}
            label={t('settings.voice')}
            description={t('settings.voiceDesc')}
          />
          <Field label={t('settings.voiceLang')} hint={t('settings.voiceLangHint')}>
            <div className="flex gap-2">
              <Select
                value={settings.voiceLanguage}
                onChange={e => update({ voiceLanguage: e.target.value as 'es' | 'en' })}
                className="flex-1"
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </Select>
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0"
                onClick={() => {
                  ensureAudio();
                  beep(880, 120);
                  speak(
                    settings.voiceLanguage === 'es'
                      ? 'Prueba de voz de KmsEnCasa. Objetivo, 200 vatios.'
                      : 'KmsEnCasa voice test. Target, 200 watts.',
                    settings.voiceLanguage,
                    true,
                  );
                }}
              >
                <Volume2 size={13} /> {t('settings.test')}
              </Button>
            </div>
          </Field>
          <Toggle
            checked={settings.keepScreenOn}
            onChange={keepScreenOn => update({ keepScreenOn })}
            label={t('settings.keepScreenOn')}
            description={t('settings.keepScreenOnDesc')}
          />
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Marchas                                                             */
/* ------------------------------------------------------------------ */

function GearsTab() {
  const gears = useSettingsStore(s => s.settings.gears);
  const updateGears = useSettingsStore(s => s.updateGears);
  const built = buildGears(gears);
  const num = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    opts: { min: number; max: number; step?: number; suffix?: string; hint?: string },
  ) => (
    <Field label={label} hint={opts.hint}>
      <div className="flex items-center gap-2">
        <TextInput
          type="number"
          value={value}
          min={opts.min}
          max={opts.max}
          step={opts.step ?? 1}
          onChange={e => onChange(Number(e.target.value))}
        />
        {opts.suffix ? <span className="text-xs text-slate-500">{opts.suffix}</span> : null}
      </div>
    </Field>
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle
          title="Caja de cambios virtual"
          subtitle="Compatible con Zwift Cog (1×24 por defecto)"
          icon={<Bike size={16} />}
          tip="La marcha 1 es la más blanda y la última la más dura. El desarrollo (m) es lo que avanza la bici por vuelta de pedal."
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {num(
            'Número de marchas',
            gears.count,
            v => updateGears({ count: Math.max(1, Math.min(36, Math.round(v))) }),
            { min: 1, max: 36 },
          )}
          {num('Dientes del plato', gears.chainring, v => updateGears({ chainring: Math.max(20, Math.min(70, v)) }), {
            min: 20,
            max: 70,
          })}
          {num(
            'Piñón más pequeño',
            gears.smallestCog,
            v => updateGears({ smallestCog: Math.max(8, Math.min(30, v)) }),
            { min: 8, max: 30, hint: 'Marcha más dura' },
          )}
          {num('Piñón más grande', gears.largestCog, v => updateGears({ largestCog: Math.max(10, Math.min(52, v)) }), {
            min: 10,
            max: 52,
            hint: 'Marcha más blanda',
          })}
          {num(
            'Circunferencia de rueda',
            gears.wheelCircumference,
            v => updateGears({ wheelCircumference: Math.max(1.2, Math.min(2.6, v)) }),
            { min: 1.2, max: 2.6, step: 0.001, suffix: 'm' },
          )}
        </div>
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => updateGears({ ...DEFAULT_GEAR_CONFIG })}>
            Restaurar 1×24
          </Button>
        </div>
      </Card>

      <Card>
        <CardTitle title="Desarrollos resultantes" subtitle={`${built.length} marchas`} icon={<Wrench size={16} />} />
        <div className="max-h-80 overflow-y-auto rounded-xl border border-cockpit-700/60">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-right">Ratio</th>
                <th className="px-3 py-2 text-right">Desarrollo</th>
                <th className="px-3 py-2 text-right">@ 90 rpm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-700/40 font-mono text-[0.6875rem] text-slate-400">
              {built.map(g => (
                <tr
                  key={g.index}
                  className={g.index === Math.ceil(built.length / 2) ? 'bg-accent/5 text-accent-soft' : ''}
                >
                  <td className="px-3 py-1.5">{g.index}</td>
                  <td className="px-3 py-1.5 text-right">{g.ratio.toFixed(2)}</td>
                  <td className="px-3 py-1.5 text-right">{g.development.toFixed(2)} m</td>
                  <td className="px-3 py-1.5 text-right">{((g.development * 90 * 60) / 1000).toFixed(1)} km/h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sensores                                                            */
/* ------------------------------------------------------------------ */

function SensorsTab() {
  const settings = useSettingsStore(s => s.settings);
  const update = useSettingsStore(s => s.update);
  const updateFan = useSettingsStore(s => s.updateFan);
  const openModal = useAppStore(s => s.openModal);
  const toast = useAppStore(s => s.toast);
  const [fanConnected, setFanConnected] = useState(fanBleConnected());

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle
          title="Sensores y mandos"
          subtitle="Conexiones BLE simultáneas"
          icon={<Radio size={16} />}
          tip="Rodillo FTMS, pulso, potencia, cadencia y mando. PowerMatch usa el potenciómetro externo como referencia."
        />
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => openModal('sensors')}>
              <Bluetooth size={13} /> Gestionar sensores
            </Button>
            <Button size="sm" onClick={() => openModal('button-mapper')}>
              <Gamepad2 size={13} /> Mapear botones
            </Button>
          </div>
          <Toggle
            checked={settings.powerMatchEnabled}
            onChange={checked => {
              update({ powerMatchEnabled: checked });
              powerMatch.setEnabled(checked);
            }}
            label="PowerMatch"
            description="Usa el potenciómetro externo como referencia y corrige la resistencia del rodillo."
          />
          <div className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/50 p-3 text-[0.6875rem] leading-relaxed text-slate-500">
            El rodillo se controla por FTMS: ERG (vatios), simulación (pendiente + Crr + CdA) y resistencia manual. Los
            mandos Zwift Click/Play se capturan por sus servicios BLE propietarios y se mapean a acciones.
          </div>
        </div>
      </Card>

      <Card>
        <CardTitle
          title="Ventilador inteligente"
          subtitle="Webhook local o enchufe BLE"
          icon={<Fan size={16} />}
          tip="Se enciende al superar el pulso o la potencia configurados y se apaga tras el retardo. El webhook debe ser HTTPS o localhost."
        />
        <div className="space-y-3">
          <Toggle
            checked={settings.fan.enabled}
            onChange={enabled => updateFan({ enabled })}
            label="Activar control del ventilador"
            description="Se enciende al superar el umbral de pulso o potencia y se apaga tras el retardo."
          />
          <Field
            label="Webhook (Home Assistant, enchufe WiFi…)"
            hint="Debe ser HTTPS o localhost: los navegadores bloquean HTTP desde una página HTTPS."
          >
            <TextInput
              value={settings.fan.webhookUrl}
              onChange={e => updateFan({ webhookUrl: e.target.value })}
              placeholder="https://homeassistant.local:8123/api/webhook/…"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Token (opcional)">
              <TextInput
                type="password"
                value={settings.fan.webhookToken}
                onChange={e => updateFan({ webhookToken: e.target.value })}
                placeholder="Bearer…"
              />
            </Field>
            <Field label="Retardo de apagado">
              <div className="flex items-center gap-2">
                <TextInput
                  type="number"
                  min={0}
                  max={600}
                  value={settings.fan.offDelaySec}
                  onChange={e => updateFan({ offDelaySec: Math.max(0, Number(e.target.value)) })}
                />
                <span className="text-xs text-slate-500">s</span>
              </div>
            </Field>
            <Field label="Umbral de pulso">
              <div className="flex items-center gap-2">
                <TextInput
                  type="number"
                  min={0}
                  value={settings.fan.hrThreshold}
                  onChange={e => updateFan({ hrThreshold: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className="text-xs text-slate-500">bpm</span>
              </div>
            </Field>
            <Field label="Umbral de potencia">
              <div className="flex items-center gap-2">
                <TextInput
                  type="number"
                  min={0}
                  value={settings.fan.powerThreshold}
                  onChange={e => updateFan({ powerThreshold: Math.max(0, Number(e.target.value) || 0) })}
                />
                <span className="text-xs text-slate-500">W</span>
              </div>
            </Field>
          </div>
          <details className="rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 p-3">
            <summary className="cursor-pointer text-xs text-slate-400">Control BLE opcional (GATT genérico)</summary>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Field label="Servicio UUID">
                <TextInput
                  value={settings.fan.bleServiceUuid}
                  onChange={e => updateFan({ bleServiceUuid: e.target.value })}
                  placeholder="0000fff0-0000-1000-8000-00805f9b34fb"
                />
              </Field>
              <Field label="Característica UUID">
                <TextInput
                  value={settings.fan.bleCharacteristicUuid}
                  onChange={e => updateFan({ bleCharacteristicUuid: e.target.value })}
                  placeholder="0000fff1-…"
                />
              </Field>
              <Field label="Valor ON (hex)">
                <TextInput
                  value={settings.fan.bleOnValue}
                  onChange={e => updateFan({ bleOnValue: e.target.value })}
                  placeholder="01"
                />
              </Field>
              <Field label="Valor OFF (hex)">
                <TextInput
                  value={settings.fan.bleOffValue}
                  onChange={e => updateFan({ bleOffValue: e.target.value })}
                  placeholder="00"
                />
              </Field>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="mt-3"
              onClick={async () => {
                const ok = await connectFanBle(settings.fan);
                setFanConnected(ok);
                toast(
                  ok ? 'Ventilador BLE conectado' : 'No se pudo conectar el ventilador BLE',
                  ok ? 'success' : 'error',
                );
              }}
            >
              <Bluetooth size={13} /> {fanConnected ? 'Reconectar ventilador' : 'Conectar ventilador BLE'}
            </Button>
          </details>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Datos y backups                                                     */
/* ------------------------------------------------------------------ */

function DataTab() {
  const settings = useSettingsStore(s => s.settings);
  const update = useSettingsStore(s => s.update);
  const resetSettings = useSettingsStore(s => s.reset);
  const resetProfile = useProfileStore(s => s.reset);
  const profiles = useProfileStore(s => s.profiles);
  const activeProfileId = useProfileStore(s => s.activeProfileId);
  const activeProfile = profiles.find(p => p.id === activeProfileId);
  const toast = useAppStore(s => s.toast);
  const openModal = useAppStore(s => s.openModal);
  const library = useLibraryStore();

  const [backupScope, setBackupScope] = useState<BackupScope>('profile');

  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(currentToken());
  const [driveFiles, setDriveFiles] = useState<DriveFile[]>([]);
  const [selectedFile, setSelectedFile] = useState('');
  const [driveError, setDriveError] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ payload: BackupPayload; source: 'file' | 'drive' } | null>(
    null,
  );
  const [pendingReset, setPendingReset] = useState<'settings' | 'profile' | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const requirePassword = (forEncrypt = false): string | null => {
    if (password.length < 6) {
      toast('Introduce una contraseña de al menos 6 caracteres para cifrar/descifrar el backup.', 'warning');
      return null;
    }
    if (forEncrypt && password !== passwordConfirm) {
      toast('Las contraseñas no coinciden. Revísalas antes de crear el backup.', 'warning');
      return null;
    }
    return password;
  };

  const exportLocal = async (skipConfirm = false) => {
    const pass = skipConfirm ? (password.length >= 6 ? password : null) : requirePassword(true);
    if (!pass) {
      if (skipConfirm) setBackupError('Introduce la contraseña del backup para exportar el estado actual.');
      return;
    }
    setBackupError(null);
    setBusy('export');
    try {
      const encrypted = await encryptBackup(await currentBackupPayload(backupScope), pass);
      const saved = await saveBlob(
        backupBlob(encrypted),
        `kmsencasa-${backupScope}-${new Date().toISOString().slice(0, 10)}.kmscasa`,
        'Backup cifrado de KmsEnCasa',
      );
      if (saved === 'cancelled') return;
      toast(saved === 'picker' ? 'Backup cifrado guardado' : 'Backup cifrado descargado', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const importLocal = async (file: File | undefined) => {
    if (!file) return;
    const pass = requirePassword();
    if (!pass) return;
    setBusy('import');
    try {
      const encrypted = parseBackupFile(await readFileAsText(file));
      const payload = await decryptBackup(encrypted, pass);
      setBackupError(null);
      // Nunca se aplica en el mismo gesto: primero se confirma el alcance.
      setPendingRestore({ payload, source: 'file' });
    } catch (err) {
      const message = (err as Error).message;
      setBackupError(message);
      toast(message, 'error');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const refreshDrive = async (token: string) => {
    const folder = await ensureBackupFolder(token);
    const files = await listBackups(token, folder);
    setDriveFiles(files);
    setSelectedFile(prev => prev || files[0]?.id || '');
  };

  const failDrive = (err: unknown) => {
    const message = (err as Error).message;
    setBackupError(message);
    if (/\b401\b/.test(message)) {
      setDriveToken(null);
      setDriveFiles([]);
      setSelectedFile('');
      const friendly = 'La sesión de Google ha caducado. Vuelve a iniciar sesión.';
      setDriveError(friendly);
      toast(friendly, 'warning');
    } else {
      setDriveError(message);
      toast(message, 'error');
    }
  };

  const signIn = async () => {
    const clientId = settings.googleClientId.trim() || ENV.googleClientId;
    if (!clientId) {
      toast('Añade primero tu Google Client ID (en .env o en este campo).', 'warning');
      return;
    }
    setBusy('signin');
    try {
      const token = await signInWithGoogle(clientId);
      setDriveToken(token);
      setDriveError(null);
      await refreshDrive(token);
      toast('Sesión de Google iniciada', 'success');
    } catch (err) {
      const message = (err as Error).message;
      const blocked = /access_denied|acceso bloqueado|verificaci[oó]n|tester|policy/i.test(message);
      if (blocked) {
        const friendly =
          'Google bloqueó el acceso (403 access_denied). Añade tu cuenta como usuario de prueba en la pantalla de consentimiento OAuth o publica la app.';
        setDriveError(friendly);
        toast(friendly, 'error');
      } else {
        failDrive(err);
      }
    } finally {
      setBusy(null);
    }
  };

  const uploadDrive = async () => {
    if (!driveToken) return;
    const pass = requirePassword(true);
    if (!pass) return;
    setBusy('upload');
    try {
      const encrypted = await encryptBackup(await currentBackupPayload(backupScope), pass);
      const folder = await ensureBackupFolder(driveToken);
      const name = `KmsEnCasa_${backupScope}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.kmscasa`;
      await uploadBackup(driveToken, folder, name, backupBlob(encrypted));
      await refreshDrive(driveToken);
      toast('Backup cifrado subido a Google Drive', 'success');
    } catch (err) {
      failDrive(err);
    } finally {
      setBusy(null);
    }
  };

  const restoreDrive = async () => {
    if (!driveToken || !selectedFile) return;
    const pass = requirePassword();
    if (!pass) return;
    setBusy('restore');
    try {
      const text = await downloadBackup(driveToken, selectedFile);
      const encrypted = parseBackupFile(text);
      const payload = await decryptBackup(encrypted, pass);
      setBackupError(null);
      setPendingRestore({ payload, source: 'drive' });
    } catch (err) {
      failDrive(err);
    } finally {
      setBusy(null);
    }
  };

  const confirmRestore = async () => {
    if (!pendingRestore) return;
    setBusy('restore-apply');
    try {
      const result = await applyBackupPayload(pendingRestore.payload);
      useSessionStore.getState().resetSession();
      useAppStore.getState().clearHistorySession();
      toast(`Backup restaurado (${result.scope === 'device' ? 'todo el dispositivo' : 'perfil'})`, 'success');
      setPendingRestore(null);
    } catch (err) {
      const message = (err as Error).message;
      setBackupError(message);
      toast(message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const wipe = async () => {
    try {
      await clearAllData();
      window.localStorage.removeItem('kmsencasa-consent');
      window.location.reload();
    } catch (err) {
      toast(`No se pudieron borrar los datos: ${(err as Error).message}`, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardTitle
          title="Contraseña del backup"
          subtitle="Nunca se guarda ni se envía: no se puede recuperar"
          icon={<Lock size={16} />}
          tip="Deriva la clave con PBKDF2-SHA256 (310.000 iteraciones) y cifra con AES-GCM 256. Si olvidas la contraseña, el backup es irrecuperable."
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <TextInput
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Contraseña o PIN (mín. 6 caracteres)"
            autoComplete="new-password"
          />
          <TextInput
            type={showPassword ? 'text' : 'password'}
            value={passwordConfirm}
            onChange={e => setPasswordConfirm(e.target.value)}
            placeholder="Repite la contraseña"
            autoComplete="new-password"
          />
          <Button size="sm" variant="ghost" onClick={() => setShowPassword(v => !v)}>
            {showPassword ? 'Ocultar' : 'Mostrar'}
          </Button>
        </div>
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-slate-500">
          AES-GCM 256 bits + PBKDF2-SHA256 (310.000 iteraciones). La repetición sólo se usa al exportar o subir. Si
          olvidas la contraseña, el backup será irrecuperable: guárdala en un gestor de contraseñas.
        </p>
        <Field
          label="Alcance del backup"
          hint="Se aplica al exportar y al subir a Drive. Al importar se usa el alcance guardado dentro del archivo."
          className="mt-3"
        >
          <Select value={backupScope} onChange={e => setBackupScope(e.target.value as BackupScope)}>
            <option value="profile">Perfil activo ({activeProfile?.name ?? 'sin perfil'})</option>
            <option value="device">Todo el dispositivo ({profiles.length} perfiles)</option>
          </Select>
        </Field>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardTitle title="Backup local" subtitle="Archivo .kmscasa cifrado" icon={<HardDriveDownload size={16} />} />
          {backupError ? (
            <div className="mb-3 flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-[0.6875rem] leading-relaxed text-red-200">
              <span className="flex-1">{backupError}</span>
              <button
                onClick={() => setBackupError(null)}
                aria-label="Descartar error"
                className="touch-target shrink-0 text-red-300/70 hover:text-red-200"
              >
                ×
              </button>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => void exportLocal(false)} disabled={busy !== null}>
              {busy === 'export' ? <Spinner size={13} /> : <FileDown size={14} />}
              {busy === 'export' ? 'Cifrando…' : 'Exportar backup'}
            </Button>
            <Button onClick={() => fileRef.current?.click()} disabled={busy !== null}>
              {busy === 'import' ? <Spinner size={13} /> : <FileUp size={14} />}
              {busy === 'import' ? 'Restaurando…' : 'Importar backup'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".kmscasa,application/json"
              className="hidden"
              onChange={e => void importLocal(e.target.files?.[0])}
            />
          </div>
          <p className="mt-3 text-[0.6875rem] leading-relaxed text-slate-500">
            El backup de perfil incluye su historial, logros, entrenamientos y fantasmas (las rutas son compartidas). El
            completo incluye todos los perfiles del dispositivo. Guárdalo donde quieras: sólo tú puedes abrirlo.{' '}
            <strong className="text-amber-300/80">
              Restaurar sustituye los datos del alcance correspondiente (un perfil o todo el dispositivo).
            </strong>
          </p>
        </Card>

        <Card>
          <CardTitle
            title="Google Drive"
            subtitle="Carpeta KmsEnCasa_Backups · scope drive.file"
            icon={<Cloud size={16} />}
            tip="Sólo se sube el backup ya cifrado. El scope drive.file limita el acceso a la carpeta que crea la app y el token vive en memoria."
          />
          {ENV.googleClientId ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[0.6875rem] text-slate-400">
              <Badge tone="success">.env</Badge> Google Client ID configurado por el desarrollador.
            </div>
          ) : (
            <Field label="Google Client ID" hint="Sólo se guarda en este navegador.">
              <TextInput
                value={settings.googleClientId}
                onChange={e => update({ googleClientId: e.target.value })}
                placeholder="1234567890-abc.apps.googleusercontent.com"
              />
            </Field>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {driveToken ? (
              <>
                <Button size="sm" variant="primary" onClick={() => void uploadDrive()} disabled={busy !== null}>
                  {busy === 'upload' ? <Spinner size={13} /> : <CloudUpload size={13} />}
                  {busy === 'upload' ? 'Subiendo…' : 'Subir backup'}
                </Button>
                <Button size="sm" onClick={() => void restoreDrive()} disabled={!selectedFile || busy !== null}>
                  {busy === 'restore' ? <Spinner size={13} /> : <CloudDownload size={13} />}
                  {busy === 'restore' ? 'Restaurando…' : 'Restaurar seleccionado'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    signOutGoogle();
                    setDriveToken(null);
                    setDriveFiles([]);
                    setSelectedFile('');
                    setDriveError(null);
                  }}
                >
                  Salir
                </Button>
              </>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void signIn()} disabled={busy !== null}>
                {busy === 'signin' ? <Spinner size={13} /> : <Cloud size={13} />}
                {busy === 'signin' ? 'Conectando…' : 'Iniciar sesión con Google'}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => openModal('google-help')}>
              <Info size={13} /> Cómo configurarlo
            </Button>
          </div>
          {driveError ? (
            <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[0.6875rem] leading-relaxed text-amber-200">
              {driveError}{' '}
              <button
                onClick={() => openModal('google-help')}
                className="underline underline-offset-2 hover:text-amber-100"
              >
                Ver guía
              </button>
            </div>
          ) : null}
          {driveToken && driveFiles.length > 0 ? (
            <div className="mt-3 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-cockpit-700/60 p-1.5">
              {driveFiles.map(f => (
                <label
                  key={f.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[0.6875rem] ${
                    selectedFile === f.id ? 'bg-accent/10 text-accent-soft' : 'text-slate-400 hover:bg-cockpit-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="drive-file"
                    checked={selectedFile === f.id}
                    onChange={() => setSelectedFile(f.id)}
                    className="accent-accent"
                  />
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="shrink-0 text-slate-600">
                    {f.modifiedTime ? formatDate(new Date(f.modifiedTime).getTime()) : ''}
                  </span>
                </label>
              ))}
            </div>
          ) : driveToken ? (
            <p className="mt-3 text-[0.6875rem] text-slate-500">No hay backups en la carpeta todavía.</p>
          ) : (
            <p className="mt-3 text-[0.6875rem] leading-relaxed text-slate-500">
              Inicia sesión para guardar y restaurar tus backups cifrados. El token de acceso vive sólo en memoria.
            </p>
          )}
        </Card>
      </div>

      <Card>
        <CardTitle title="Gestión de datos" subtitle="Todo se guarda en IndexedDB" icon={<Database size={16} />} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" onClick={() => setPendingReset('settings')}>
            Restablecer ajustes
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setPendingReset('profile')}>
            Restablecer perfil
          </Button>
          {confirmWipe ? (
            <Button size="sm" variant="danger" onClick={() => void wipe()}>
              <Trash2 size={13} /> Confirmar borrado total
            </Button>
          ) : (
            <Button size="sm" variant="danger" onClick={() => setConfirmWipe(true)}>
              <Trash2 size={13} /> Borrar todos los datos
            </Button>
          )}
          <Badge tone="neutral" className="ml-auto self-center">
            {library.sessions.length} sesiones · {library.routes.length} rutas · {library.workouts.length}{' '}
            entrenamientos
          </Badge>
        </div>
      </Card>

      <Modal
        open={!!pendingRestore}
        onClose={() => setPendingRestore(null)}
        title="Restaurar backup"
        subtitle="Se sustituirán los datos actuales"
        size="sm"
      >
        {pendingRestore ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
              Alcance:{' '}
              <strong>{pendingRestore.payload.scope === 'device' ? 'todo el dispositivo' : 'perfil activo'}</strong> ·{' '}
              {pendingRestore.payload.sessions?.length ?? 0} sesiones · {pendingRestore.payload.profiles?.length ?? 1}{' '}
              perfiles · {pendingRestore.payload.routes?.length ?? 0} rutas.
              <br />
              Se sobrescribirán los datos actuales de ese alcance. Esta acción no se puede deshacer.
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" onClick={() => setPendingRestore(null)}>
                Cancelar
              </Button>
              <Button variant="secondary" onClick={() => void exportLocal(true)} disabled={busy !== null}>
                Exportar estado actual
              </Button>
              <Button variant="danger" onClick={() => void confirmRestore()} disabled={busy !== null}>
                {busy === 'restore-apply' ? <Spinner size={13} /> : null} Restaurar
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={!!pendingReset} onClose={() => setPendingReset(null)} title="Restablecer datos" size="sm">
        <p className="text-xs leading-relaxed text-slate-400">
          {pendingReset === 'settings'
            ? 'Se perderán todos los ajustes (unidades, marchas, ventilador, mapeo de botones, Google…). Rutas, sesiones y perfiles no se tocan.'
            : 'Se perderán el FTP, el peso, las zonas y las medidas de bici del perfil activo. El historial y los logros se conservan.'}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingReset(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (pendingReset === 'settings') {
                resetSettings();
                toast('Ajustes restablecidos', 'info');
              } else {
                resetProfile();
                toast('Perfil restablecido', 'info');
              }
              setPendingReset(null);
            }}
          >
            Sí, restablecer
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Privacidad                                                          */
/* ------------------------------------------------------------------ */

function PrivacyTab() {
  const settings = useSettingsStore(s => s.settings);
  const update = useSettingsStore(s => s.update);
  const consent = useConsentStore(s => s.consent);
  const openModal = useAppStore(s => s.openModal);
  const setView = useAppStore(s => s.setView);

  return (
    <div className="space-y-5">
      <Card>
        <CardTitle
          title="Consentimiento"
          subtitle="RGPD / LSSI-CE"
          icon={<Cookie size={16} />}
          tip="Puedes cambiar tu decisión en cualquier momento. Sin consentimiento no se carga publicidad."
        />
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={!consent.decidedAt ? 'warning' : consent.ads ? 'accent' : 'success'}>
            {!consent.decidedAt ? 'Pendiente de decisión' : consent.ads ? 'Publicidad aceptada' : 'Sólo necesarias'}
          </Badge>
          <span className="text-[0.6875rem] text-slate-500">
            {consent.decidedAt ? `Decidido el ${formatDate(consent.decidedAt)}` : 'Aún no has decidido.'}
          </span>
          <Button size="sm" className="ml-auto" onClick={() => openModal('cookie-settings')}>
            Cambiar consentimiento
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setView('legal')}>
            Política de privacidad
          </Button>
        </div>
      </Card>

      <Card>
        <CardTitle
          title="Google AdSense"
          subtitle="Opcional · sólo con consentimiento"
          icon={<ShieldCheck size={16} />}
          tip="Los IDs se guardan localmente. Los anuncios sólo aparecen en Inicio y en el resumen post-sesión, nunca durante el entrenamiento."
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {ENV.adsenseClientId ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[0.6875rem] text-slate-400">
              <Badge tone="success">.env</Badge> data-ad-client configurado.
            </div>
          ) : (
            <Field label="data-ad-client" hint="ca-pub-XXXXXXXXXXXXXXXX">
              <TextInput
                value={settings.adsenseClientId}
                onChange={e => update({ adsenseClientId: e.target.value })}
                placeholder="ca-pub-…"
              />
            </Field>
          )}
          {ENV.adsenseSlotId ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[0.6875rem] text-slate-400">
              <Badge tone="success">.env</Badge> data-ad-slot configurado.
            </div>
          ) : (
            <Field label="data-ad-slot" hint="ID del bloque de anuncios">
              <TextInput
                value={settings.adsenseSlotId}
                onChange={e => update({ adsenseSlotId: e.target.value })}
                placeholder="1234567890"
              />
            </Field>
          )}
        </div>
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-slate-500">
          Los anuncios se muestran únicamente en el inicio, nunca durante el entrenamiento, en el resumen posterior ni
          en los modales de conexión de sensores.
        </p>
      </Card>

      <Card>
        <CardTitle
          title="Almacenamiento local"
          subtitle="Sin cuentas ni servidores propios"
          icon={<Database size={16} />}
        />
        <ul className="space-y-1.5 text-[0.6875rem] leading-relaxed text-slate-500">
          <li>· Perfil, ajustes, rutas, entrenos, historial y logros: IndexedDB de este navegador.</li>
          <li>· Consentimiento de cookies: almacenamiento local técnico.</li>
          <li>· Contador de visitas anónimo: Abacus (sin cookies, una petición por sesión).</li>
          <li>· Google Drive: sólo si tú inicias sesión y con el scope drive.file.</li>
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Acerca de                                                          */
/* ------------------------------------------------------------------ */

function AboutTab() {
  const openModal = useAppStore(s => s.openModal);
  const resetConsent = useConsentStore(s => s.resetConsent);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardTitle title={APP.name} subtitle={`Versión ${APP.version} · ${APP.developer}`} icon={<Bike size={16} />} />
        <p className="text-xs leading-relaxed text-slate-400">
          Simulador y controlador de rodillos interactivos hecho como app web estática. Sin cuentas, sin servidores
          propios y con todos tus datos en tu navegador.
        </p>
        <div className="mt-4 space-y-2 text-xs">
          <a className="flex items-center gap-2 text-slate-400 hover:text-accent" href={`mailto:${APP.email}`}>
            <Mail size={13} /> {APP.email}
          </a>
          <a
            className="flex items-center gap-2 text-slate-400 hover:text-accent"
            href={APP.portfolio}
            target="_blank"
            rel="noreferrer"
          >
            <Github size={13} /> {APP.portfolio}
          </a>
          <a
            className="flex items-center gap-2 text-slate-400 hover:text-accent"
            href={APP.medidasBiciPlus}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={13} /> Medidas Bici Plus
          </a>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => openModal('about')}>
            <Info size={13} /> Acerca de
          </Button>
          <Button size="sm" variant="ghost" onClick={resetConsent}>
            <Cookie size={13} /> Reiniciar consentimiento
          </Button>
        </div>
      </Card>

      <Card>
        <CardTitle title="Stack técnico" subtitle="Tecnologías del navegador" icon={<Zap size={16} />} />
        <div className="flex flex-wrap gap-1.5">
          {[
            'React 18',
            'TypeScript',
            'Vite',
            'Tailwind CSS',
            'Zustand',
            'IndexedDB (idb)',
            'Leaflet',
            'Recharts',
            'Web Bluetooth',
            'Web Crypto',
            'Web Audio',
            'Web Speech',
            'Wake Lock',
          ].map(item => (
            <Badge key={item} tone="neutral">
              {item}
            </Badge>
          ))}
        </div>
        <p className="mt-3 text-[0.6875rem] leading-relaxed text-slate-500">
          Desplegable en GitHub Pages con rutas relativas. No afiliada a Zwift, Garmin, Strava ni a fabricantes de
          rodillos. Las marcas pertenecen a sus titulares.
        </p>
        <div className="mt-3 flex items-center gap-2 text-[0.6875rem] text-slate-500">
          <MapPin size={12} /> Web Bluetooth requiere HTTPS o localhost.
        </div>
      </Card>
    </div>
  );
}
