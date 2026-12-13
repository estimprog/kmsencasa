import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Bluetooth,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Gauge,
  Info,
  Laptop,
  Mail,
  Map,
  Monitor,
  Mountain,
  RefreshCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Target,
  Timer,
  Tv,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, CardTitle, ProgressBar, SectionTitle } from '@/components/ui';
import {
  detectCompatibility,
  SUPPORT_MATRIX,
  type CapabilityCheck,
  type CompatibilityReport,
} from '@/services/compat/compatibility';
import { CONTROLLER_ACTIONS } from '@/services/ble/zwift';
import { useAppStore } from '@/store/useAppStore';
import { APP } from '@/config/app';
import { useI18n } from '@/i18n';

const LEVEL_ICON = {
  full: <CheckCircle2 size={14} className="text-emerald-400" />,
  partial: <AlertTriangle size={14} className="text-amber-400" />,
  none: <XCircle size={14} className="text-red-400" />,
} as const;

function CapabilityRow({ check }: { check: CapabilityCheck }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-cockpit-700/50 bg-cockpit-850/40 px-3 py-2.5">
      <span className="mt-0.5">{LEVEL_ICON[check.level]}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-200">{check.label}</p>
        <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-slate-500">{check.detail}</p>
      </div>
    </div>
  );
}

function CompatibilityCard({ report, onRefresh }: { report: CompatibilityReport; onRefresh: () => void }) {
  const color =
    report.verdict === 'excellent'
      ? '#22c55e'
      : report.verdict === 'good'
        ? '#22d3ee'
        : report.verdict === 'limited'
          ? '#eab308'
          : '#ef4444';
  const circumference = 2 * Math.PI * 42;
  const dash = (report.score / 100) * circumference;
  const DeviceIcon =
    report.deviceClass === 'tv'
      ? Tv
      : report.deviceClass === 'smartphone'
        ? Smartphone
        : report.deviceClass === 'tablet'
          ? Laptop
          : Monitor;
  return (
    <Card className="overflow-visible">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-start">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="42" fill="none" stroke="#1b2432" strokeWidth="8" />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke={color}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${circumference - dash}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="numeric text-2xl font-bold text-slate-50">{report.score}%</span>
              <span className="text-[0.625rem] uppercase tracking-wider text-slate-400">compatibilidad</span>
            </div>
          </div>
          <div className="min-w-0">
            <Badge
              tone={
                report.verdict === 'excellent'
                  ? 'success'
                  : report.verdict === 'good'
                    ? 'accent'
                    : report.verdict === 'limited'
                      ? 'warning'
                      : 'danger'
              }
            >
              {report.verdictLabel}
            </Badge>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-100">
              <DeviceIcon size={15} className="text-accent" /> {report.browser}
            </p>
            <p className="text-xs text-slate-500">
              {report.os} ·{' '}
              {report.deviceClass === 'tv'
                ? 'Televisión'
                : report.deviceClass === 'smartphone'
                  ? 'Smartphone'
                  : report.deviceClass === 'tablet'
                    ? 'Tablet'
                    : 'Escritorio'}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={report.secureContext ? 'success' : 'danger'}>
                {report.secureContext ? 'HTTPS / contexto seguro' : 'Sin contexto seguro'}
              </Badge>
              <Badge
                tone={
                  report.bluetooth.level === 'full'
                    ? 'success'
                    : report.bluetooth.level === 'partial'
                      ? 'warning'
                      : 'danger'
                }
              >
                <Bluetooth size={10} />{' '}
                {report.bluetooth.level === 'full'
                  ? 'BLE disponible'
                  : report.bluetooth.level === 'partial'
                    ? 'BLE parcial'
                    : 'Sin BLE'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="min-w-0 xl:flex-1">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">Diagnóstico del navegador</h3>
            <Button size="sm" variant="ghost" onClick={onRefresh}>
              <RefreshCcw size={12} /> Recomprobar
            </Button>
          </div>
          <p className="text-[0.6875rem] leading-relaxed text-slate-500">{report.summary}</p>
          <ProgressBar
            className="mt-2"
            value={report.score}
            max={100}
            color={color}
            height={6}
            label="Compatibilidad del navegador"
          />
          <ul className="mt-3 space-y-1.5">
            {report.recommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-slate-400">
                <ChevronRight size={12} className="mt-0.5 shrink-0 text-accent" /> {rec}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-4 grid gap-2 border-t border-cockpit-700/50 pt-4 sm:grid-cols-2">
        {report.checks.map(check => (
          <CapabilityRow key={check.id} check={check} />
        ))}
      </div>
    </Card>
  );
}

const QUICK_START = [
  {
    icon: Bluetooth,
    title: '1 · Conecta tus sensores',
    text: 'Rodillo FTMS, pulsómetro, potenciómetro y mando desde «Sensores». Sin hardware puedes probar el modo demo.',
  },
  {
    icon: Map,
    title: '2 · Elige ruta o entrenamiento',
    text: 'Importa GPX/FIT/TCX o usa las rutas incluidas. También puedes importar entrenamientos ZWO/ERG/MRC, rodar libre o crear tu propio entrenamiento por bloques.',
  },
  {
    icon: Gauge,
    title: '3 · Controla el esfuerzo',
    text: 'Cambia entre ERG (vatios), Simulación (pendiente) y Resistencia. Las marchas virtuales ajustan el desarrollo.',
  },
  {
    icon: Timer,
    title: '4 · Sigue la sesión',
    text: 'HUD, mapa, perfil de altitud y vídeo sincronizado. Al terminar verás el resumen y podrás exportar TCX/FIT.',
  },
];

const GLOSSARY: Array<{ term: string; text: string }> = [
  { term: 'FTP', text: 'Potencia máxima sostenible ~1 hora. Base para las zonas y los objetivos en % FTP.' },
  { term: 'ERG', text: 'El rodillo mantiene los vatios objetivo aunque cambies de cadencia. Ideal para intervalos.' },
  {
    term: 'Simulación',
    text: 'El rodillo recibe pendiente, rodadura y aerodinámica para que subas el puerto de verdad.',
  },
  { term: 'Resistencia', text: 'Nivel fijo 0-100% enviado al rodillo, sin realimentación de vatios.' },
  { term: 'NP', text: 'Potencia normalizada: media de 30 s elevada a la 4ª que refleja mejor el coste fisiológico.' },
  { term: 'IF / TSS', text: 'Intensidad (NP/FTP) y carga de entrenamiento estimada a partir de NP, FTP y duración.' },
  { term: 'W/kg', text: 'Potencia por kilo de peso del ciclista. Útil para comparar en subidas.' },
  { term: 'PowerMatch', text: 'Usa el potenciómetro externo como referencia y corrige el setpoint del rodillo.' },
  {
    term: 'Spindown',
    text: 'Calibración del rodillo: pedalea hasta una velocidad concreta y déjate rodar. Depende del fabricante.',
  },
  {
    term: 'Fantasma',
    text: 'Tu mejor marca en una ruta. Se guarda en IndexedDB y compites contra ella en tiempo real.',
  },
  {
    term: 'Marchas virtuales',
    text: 'Caja de cambios simulada (1×24 por defecto) que ajusta desarrollo, resistencia y velocidad virtual.',
  },
  {
    term: 'ZWO / ERG / MRC',
    text: 'Formatos estándar de entrenamientos indoor (Zwift, TrainerRoad, GoldenCheetah). Se importan como bloques editables, conservando rampas e intervalos.',
  },
  {
    term: 'Web Worker',
    text: 'Hilo en segundo plano que mantiene el cronómetro de la sesión a 4 Hz aunque cambies de pestaña. Si el navegador no lo soporta, se usa un temporizador normal.',
  },
  {
    term: 'Ventana de vista previa',
    text: 'Próximos 1.000 m del perfil con pendiente actual y siguiente para anticipar el cambio.',
  },
];

const MODES = [
  {
    icon: Target,
    title: 'ERG',
    text: 'Vatios fijos. El rodillo ajusta la resistencia automáticamente. Perfecto para workouts y tests.',
  },
  {
    icon: Mountain,
    title: 'Simulación',
    text: 'Pendiente + Crr + CdA. Siente el puerto. Las marchas virtuales cambian la resistencia efectiva.',
  },
  {
    icon: Gauge,
    title: 'Resistencia',
    text: 'Control manual 0-100%. Útil para calentar o si el rodillo no soporta los otros modos.',
  },
];

const HELP_SECTIONS = [
  { id: 'compatibilidad', label: 'Compatibilidad' },
  { id: 'empezar', label: 'Empezar' },
  { id: 'modos', label: 'Modos' },
  { id: 'glosario', label: 'Glosario' },
  { id: 'atajos', label: 'Atajos' },
  { id: 'plataformas', label: 'Plataformas' },
  { id: 'datos', label: 'Datos' },
];

export function HelpView() {
  const { lang, t } = useI18n();
  const [report, setReport] = useState<CompatibilityReport>(() => detectCompatibility());
  const [query, setQuery] = useState('');
  const setView = useAppStore(s => s.setView);
  const q = query.trim().toLowerCase();
  const glossary = GLOSSARY.filter(item => !q || `${item.term} ${item.text}`.toLowerCase().includes(q));
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionTitle
            hint={`${APP.name} v${APP.version}`}
            tip="Aquí tienes la guía completa, la compatibilidad detectada y el glosario de métricas."
          >
            Ayuda e información
          </SectionTitle>
          <p className="text-xs text-slate-500">
            Todo lo que necesitas para usar KmsEnCasa en cualquier pantalla: móvil, tablet, escritorio o televisión.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setView('settings')}>
            Ajustes <ArrowRight size={13} />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setView('legal')}>
            Privacidad
          </Button>
        </div>
      </div>

      {lang === 'en' ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[0.6875rem] leading-relaxed text-amber-200">
          {t('doc.helpOnlyEs')}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="relative max-w-md">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar en la ayuda (glosario)…"
            aria-label="Buscar en la ayuda"
            className="focus-ring h-10 w-full rounded-xl border border-cockpit-600 bg-cockpit-850 pl-8 pr-3 text-sm text-slate-100 placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {HELP_SECTIONS.map(section => (
            <button
              key={section.id}
              onClick={() => goTo(section.id)}
              className="touch-target rounded-full border border-cockpit-700 bg-cockpit-850 px-2.5 py-1 text-[0.6875rem] text-slate-400 transition-colors hover:border-accent/40 hover:text-slate-200"
            >
              {section.label}
            </button>
          ))}
        </div>
      </div>

      <div id="compatibilidad" className="scroll-mt-20">
        <CompatibilityCard report={report} onRefresh={() => setReport(detectCompatibility())} />
      </div>

      <section id="empezar" className="scroll-mt-20">
        <SectionTitle tip="Cuatro pasos para pasar de cero a rodar.">Empieza en 4 pasos</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_START.map(step => {
            const Icon = step.icon;
            return (
              <Card key={step.title} className="p-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Icon size={17} />
                </span>
                <h3 className="mt-3 text-sm font-semibold text-slate-100">{step.title}</h3>
                <p className="mt-1 text-[0.6875rem] leading-relaxed text-slate-500">{step.text}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section id="modos" className="scroll-mt-20">
        <SectionTitle tip="Los tres modos de control del rodillo se pueden cambiar en caliente desde la sesión.">
          Modos de control
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {MODES.map(mode => {
            const Icon = mode.icon;
            return (
              <Card key={mode.title} className="p-4">
                <div className="flex items-center gap-2">
                  <Icon size={16} className="text-accent" />
                  <h3 className="text-sm font-semibold text-slate-100">{mode.title}</h3>
                </div>
                <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-slate-500">{mode.text}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section id="glosario" className="scroll-mt-20">
          <SectionTitle tip="Las métricas que verás en el HUD y en el resumen.">Glosario</SectionTitle>
          <Card className="p-0">
            <div className="divide-y divide-cockpit-700/50">
              {glossary.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">Ningún término coincide con «{query}».</p>
              ) : null}
              {glossary.map(item => (
                <details key={item.term} className="group px-4 py-2.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-slate-200">
                    {item.term}
                    <ChevronRight
                      size={13}
                      className="shrink-0 text-slate-500 transition-transform group-open:rotate-90"
                    />
                  </summary>
                  <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-slate-500">{item.text}</p>
                </details>
              ))}
            </div>
          </Card>
        </section>

        <div className="space-y-5">
          <section id="atajos" className="scroll-mt-20">
            <SectionTitle tip="Atajos equivalentes a los botones de un mando BLE (Zwift Click/Play u otro).">
              Atajos de teclado
            </SectionTitle>
            <Card className="p-4">
              <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-[0.6875rem] text-slate-400 sm:grid-cols-2">
                {CONTROLLER_ACTIONS.map(a => (
                  <div key={a.action} className="flex items-center justify-between gap-2">
                    <span className="truncate">{a.label}</span>
                    <kbd className="rounded border border-cockpit-600 bg-cockpit-800 px-1.5 py-0.5 font-mono text-[0.625rem] text-slate-300">
                      {a.key}
                    </kbd>
                  </div>
                ))}
              </div>
              <p className="mt-3 border-t border-cockpit-700/50 pt-2 text-[0.6875rem] leading-relaxed text-slate-500">
                Navegación global (fuera de sesión): pulsa{' '}
                <kbd className="rounded border border-cockpit-600 bg-cockpit-800 px-1 font-mono text-[0.625rem]">g</kbd>{' '}
                y luego <strong className="text-slate-300">d</strong> Inicio,{' '}
                <strong className="text-slate-300">r</strong> Rutas, <strong className="text-slate-300">w</strong>{' '}
                Entrenamientos, <strong className="text-slate-300">h</strong> Historial,{' '}
                <strong className="text-slate-300">l</strong> Logros, <strong className="text-slate-300">s</strong>{' '}
                Ajustes, <strong className="text-slate-300">a</strong> Ayuda.
              </p>
            </Card>
          </section>

          <section>
            <SectionTitle tip="Usa la escala de interfaz para pantallas grandes; en móvil se adapta solo.">
              Pantalla grande o TV
            </SectionTitle>
            <Card className="space-y-3 p-4">
              <div className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-slate-500">
                <Tv size={15} className="mt-0.5 shrink-0 text-accent" />
                <p>
                  KmsEnCasa es responsive: panel lateral en escritorio, navegación compacta en móvil y rejillas que se
                  apilan. Para TV o monitores grandes, sube la escala en Ajustes → General o usa el zoom del navegador
                  (Ctrl/Cmd + +). La vista de sesión está pensada para leerse a distancia.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-[0.625rem] text-slate-400">
                <div className="px-2 py-2">
                  <Smartphone size={14} className="mx-auto mb-1 text-slate-400" /> 320-640 px
                </div>
                <div className="px-2 py-2">
                  <Laptop size={14} className="mx-auto mb-1 text-slate-400" /> 641-1279 px
                </div>
                <div className="px-2 py-2">
                  <Tv size={14} className="mx-auto mb-1 text-slate-400" /> 1280 px+
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setView('settings')}>
                <Monitor size={13} /> Cambiar escala de interfaz
              </Button>
            </Card>
          </section>
        </div>
      </div>

      <section id="plataformas" className="scroll-mt-20">
        <SectionTitle tip="Orientativa: el soporte real depende de la versión del navegador y del sistema operativo.">
          Compatibilidad por plataforma
        </SectionTitle>
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Plataforma</th>
                <th className="px-4 py-2.5">Navegador</th>
                <th className="px-4 py-2.5">Web Bluetooth</th>
                <th className="px-4 py-2.5">Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-700/40 text-slate-400">
              {SUPPORT_MATRIX.map(row => (
                <tr key={`${row.platform}-${row.browser}`}>
                  <td className="px-4 py-2 font-medium text-slate-300">{row.platform}</td>
                  <td className="px-4 py-2">{row.browser}</td>
                  <td className="px-4 py-2">
                    {row.ble === 'yes' ? (
                      <Badge tone="success">Sí</Badge>
                    ) : row.ble === 'maybe' ? (
                      <Badge tone="warning">Puede</Badge>
                    ) : (
                      <Badge tone="danger">No</Badge>
                    )}
                  </td>
                  <td className="px-4 py-2 text-[0.6875rem] text-slate-500">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <div id="datos" className="grid scroll-mt-20 gap-4 md:grid-cols-2">
        <Card className="min-w-0 p-4">
          <CardTitle
            title="Datos y backups"
            subtitle="Todo local, todo tuyo"
            icon={<ShieldCheck size={16} />}
            tip="Exporta un .kmscasa cifrado antes de borrar los datos del navegador."
          />
          <p className="text-[0.6875rem] leading-relaxed text-slate-500">
            Tus sesiones, rutas y logros viven en IndexedDB. Puedes exportarlos cifrados (AES-GCM) o subirlos a tu
            Google Drive con el scope mínimo. Si borras los datos del navegador sin backup, no se pueden recuperar.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setView('settings')}>
              Gestionar backups
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setView('legal')}>
              Política de privacidad
            </Button>
          </div>
        </Card>
        <Card className="min-w-0 p-4">
          <CardTitle title="Contacto" subtitle="Dudas, ideas o problemas" icon={<Mail size={16} />} />
          <div className="space-y-1.5 text-xs">
            <a className="flex items-center gap-2 text-slate-400 hover:text-accent" href={`mailto:${APP.email}`}>
              <Mail size={13} /> {APP.email}
            </a>
            <a
              className="flex items-center gap-2 text-slate-400 hover:text-accent"
              href={APP.website}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={13} /> {APP.website}
            </a>
            <a
              className="flex items-center gap-2 text-slate-400 hover:text-accent"
              href={APP.medidasBiciPlus}
              target="_blank"
              rel="noreferrer"
            >
              <Bike size={13} /> Medidas Bici Plus
            </a>
          </div>
          <p className="mt-3 text-[0.625rem] leading-relaxed text-slate-500">
            KmsEnCasa no está afiliada a Zwift, Garmin, Strava ni a fabricantes de rodillos. Las marcas pertenecen a sus
            titulares.
          </p>
        </Card>
      </div>

      <Card className="flex items-start gap-3 border-accent/20 bg-accent/5 p-4">
        <Info size={16} className="mt-0.5 shrink-0 text-accent" />
        <p className="text-[0.6875rem] leading-relaxed text-slate-400">
          <strong className="text-slate-200">Consejo:</strong> si tu navegador no soporta Web Bluetooth, la app sigue
          siendo útil en modo demo: puedes explorar rutas, ver perfiles, probar el HUD y exportar sesiones. Para
          hardware real usa Chrome/Edge en Android, Windows o macOS.
        </p>
      </Card>
    </div>
  );
}
