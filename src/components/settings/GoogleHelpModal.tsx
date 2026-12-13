import { ExternalLink, KeyRound, ShieldCheck } from 'lucide-react';
import { Modal } from '@/components/ui';

/** Guía paso a paso para configurar Google Drive (GIS + Drive API v3). */
export function GoogleHelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const steps: Array<{ title: string; body: React.ReactNode }> = [
    {
      title: '1. Crea un proyecto en Google Cloud',
      body: (
        <>
          Entra en{' '}
          <a
            href="https://console.cloud.google.com/"
            target="_blank"
            rel="noreferrer"
            className="text-accent hover:underline"
          >
            console.cloud.google.com <ExternalLink size={11} className="inline" />
          </a>{' '}
          y crea un proyecto nuevo (por ejemplo <em>KmsEnCasa</em>).
        </>
      ),
    },
    {
      title: '2. Activa la Google Drive API',
      body: 'En "APIs y servicios → Biblioteca", busca "Google Drive API" y pulsa Activar. No necesitas habilitar Drive completa: basta la API v3.',
    },
    {
      title: '3. Configura la pantalla de consentimiento OAuth',
      body: (
        <>
          En "APIs y servicios → Pantalla de consentimiento OAuth" elige tipo <strong>Externo</strong>, rellena el
          nombre de la app y tu correo, y guarda. Añade el scope{' '}
          <code className="rounded bg-cockpit-800 px-1">.../auth/drive.file</code>. Mientras la app esté en modo{' '}
          <strong>Prueba</strong>, añade tu cuenta (y las de quien vaya a usarla) en <strong>Usuarios de prueba</strong>
          : si no, Google muestra <em>«Acceso bloqueado · Error 403: access_denied»</em>. Cuando esté lista, publica la
          app.
        </>
      ),
    },
    {
      title: '4. Crea el Client ID',
      body: (
        <>
          En "Credenciales → Crear credenciales → ID de cliente OAuth", elige <strong>Aplicación web</strong>. Añade
          como <strong>orígenes JavaScript autorizados</strong>:
          <code className="mt-1 block rounded-lg bg-cockpit-950 px-2 py-1 text-[0.6875rem] text-slate-300">
            http://localhost:5173
          </code>
          <code className="mt-1 block rounded-lg bg-cockpit-950 px-2 py-1 text-[0.6875rem] text-slate-300">
            https://estimprog.github.io
          </code>
          (sin ruta, sólo el origen). Copia el Client ID que termina en <code>.apps.googleusercontent.com</code>.
        </>
      ),
    },
    {
      title: '5. Configúralo en la app',
      body: (
        <>
          Guarda el Client ID en el archivo <code className="rounded bg-cockpit-800 px-1">.env</code> como{' '}
          <code className="rounded bg-cockpit-800 px-1">VITE_GOOGLE_CLIENT_ID</code> (recomendado, no se sube a GitHub)
          o pégalo en Ajustes → Datos y backup. Después pulsa «Iniciar sesión con Google». El token de acceso vive sólo
          en memoria.
        </>
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Backup en Google Drive"
      subtitle="Guía de configuración del Client ID"
      size="md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-accent/20 bg-accent/5 p-3 text-xs text-slate-300">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
          <p>
            KmsEnCasa sólo usa el scope <strong>drive.file</strong>: puede ver y crear únicamente los archivos que ella
            misma crea (carpeta <code>KmsEnCasa_Backups</code>). Los backups se cifran con AES-256-GCM antes de subirse;
            Google nunca ve tus datos en claro.
          </p>
        </div>
        <ol className="space-y-3">
          {steps.map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cockpit-800 text-[0.6875rem] font-semibold text-accent">
                {i + 1}
              </span>
              <div className="text-xs leading-relaxed text-slate-400">
                <p className="font-medium text-slate-200">{step.title.replace(/^\d+\.\s*/, '')}</p>
                <div className="mt-0.5">{step.body}</div>
              </div>
            </li>
          ))}
        </ol>
        <div className="flex items-start gap-2 rounded-xl border border-cockpit-700 bg-cockpit-850/60 p-3 text-[0.6875rem] text-slate-500">
          <KeyRound size={14} className="mt-0.5 shrink-0" />
          <p>
            El Client ID no es un secreto: no incluyas nunca un client secret en una app web estática. Si publicas en
            GitHub Pages, recuerda añadir tu dominio exacto como origen autorizado.
          </p>
        </div>
      </div>
    </Modal>
  );
}
