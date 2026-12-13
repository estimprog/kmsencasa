import { useEffect, useState } from 'react';
import { Cookie, FileText, Lock, Scale, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, SectionTitle } from '@/components/ui';
import { APP } from '@/config/app';
import { useAppStore } from '@/store/useAppStore';
import { useConsentStore } from '@/store/useConsentStore';
import { useI18n } from '@/i18n';

type LegalTab = 'privacy' | 'cookies' | 'notice' | 'terms';

const TAB_IDS: LegalTab[] = ['privacy', 'cookies', 'notice', 'terms'];

/** Enlaces públicos: #/legal/terms, #/legal/privacy, #/legal/cookies, #/legal/notice. */
function tabFromHash(): LegalTab {
  if (typeof window === 'undefined') return 'privacy';
  const candidate = window.location.hash.replace(/^#\/?/, '').split('/')[1] as LegalTab | undefined;
  return candidate && TAB_IDS.includes(candidate) ? candidate : 'privacy';
}

const TABS: Array<{ id: LegalTab; label: string; icon: typeof ShieldCheck }> = [
  { id: 'privacy', label: 'Privacidad', icon: ShieldCheck },
  { id: 'cookies', label: 'Cookies', icon: Cookie },
  { id: 'notice', label: 'Aviso legal', icon: Scale },
  { id: 'terms', label: 'Términos', icon: FileText },
];

const H2 = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mt-4 text-sm font-semibold text-slate-100 first:mt-0">{children}</h3>
);
const P = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs leading-relaxed text-slate-400">{children}</p>
);
const UL = ({ children }: { children: React.ReactNode }) => (
  <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-400">{children}</ul>
);

export function LegalView() {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<LegalTab>(tabFromHash);
  const openModal = useAppStore(s => s.openModal);
  const consent = useConsentStore(s => s.consent);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const changeTab = (next: LegalTab) => {
    setTab(next);
    // URL pública compartible sin recargar ni disparar hashchange.
    window.history.replaceState(null, '', `#/legal/${next}`);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {lang === 'en' ? (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[0.6875rem] leading-relaxed text-amber-200">
          {t('doc.legalOnlyEs')}
        </div>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionTitle
            hint="RGPD · LSSI-CE"
            tip="Transparencia sobre datos locales, backups cifrados, Google Drive opcional, AdSense con consentimiento y el contador anónimo de visitas."
          >
            Privacidad y aspectos legales
          </SectionTitle>
          <p className="text-xs text-slate-500">
            Transparencia total: qué datos toca {APP.name}, dónde se guardan y qué opciones tienes.
          </p>
        </div>
        <Button size="sm" onClick={() => openModal('cookie-settings')}>
          <Cookie size={13} /> Preferencias de cookies
        </Button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        {TABS.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => changeTab(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                tab === t.id
                  ? 'border-accent/40 bg-accent/10 text-accent-soft'
                  : 'border-cockpit-700 bg-cockpit-850 text-slate-400'
              }`}
            >
              <Icon size={13} /> {t.label}
            </button>
          );
        })}
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[0.625rem] text-slate-500">
          <Badge tone="neutral">Responsable: {APP.developer}</Badge>
          <Badge tone="neutral">{APP.email}</Badge>
          <Badge tone="neutral">{APP.website}</Badge>
          <span className="ml-auto">Última actualización: diciembre de 2026</span>
        </div>

        {tab === 'privacy' ? (
          <div className="space-y-3">
            <H2>1. Quién es el responsable</H2>
            <P>
              El responsable del tratamiento es <strong>{APP.developer}</strong>, desarrollador de {APP.name}, con
              correo de contacto{' '}
              <a className="text-accent hover:underline" href={`mailto:${APP.email}`}>
                {APP.email}
              </a>{' '}
              y sitio{' '}
              <a className="text-accent hover:underline" href={APP.website} target="_blank" rel="noreferrer">
                {APP.website}
              </a>
              . No se ha designado delegado de protección de datos porque no es obligatorio para esta actividad.
            </P>

            <H2>2. Qué datos tratamos y con qué finalidad</H2>
            <UL>
              <li>
                <strong>Datos de uso guardados en tu navegador (IndexedDB / localStorage):</strong> perfil (nombre,
                pesos, FTP, pulsaciones, medidas de la bici), ajustes, rutas, entrenamientos, historial de sesiones,
                logros y fantasmas. Se tratan para que la app funcione.{' '}
                <em>No se envían al desarrollador ni a ningún servidor propio.</em> Base jurídica: ejecución de la
                funcionalidad solicitada (art. 6.1.b RGPD) y tu consentimiento para los datos opcionales de perfil.
              </li>
              <li>
                <strong>Backup en Google Drive (opcional):</strong> sólo si tú inicias sesión expresamente. Usamos
                Google Identity Services y Drive API v3 con el scope <code>drive.file</code> (la app sólo ve los
                archivos que ella crea). El backup se cifra en tu navegador con AES-256-GCM + PBKDF2 antes de subirse:
                Google almacena un archivo cifrado que no puede leer. Base jurídica: tu consentimiento (art. 6.1.a
                RGPD).
              </li>
              <li>
                <strong>Publicidad de Google AdSense (opcional, sólo con consentimiento):</strong> si aceptas, Google
                puede usar cookies e identificadores para mostrar anuncios. Sin consentimiento no se carga AdSense. Base
                jurídica: consentimiento (art. 6.1.a RGPD y art. 22.2 LSSI-CE).
              </li>
              <li>
                <strong>Contador anónimo de visitas (Abacus):</strong> una petición por sesión a{' '}
                <a
                  className="text-accent hover:underline"
                  href="https://jasoncameron.dev"
                  target="_blank"
                  rel="noreferrer"
                >
                  jasoncameron.dev
                </a>{' '}
                para contar visitas agregadas. No usamos cookies ni identificadores personales para ello; el servicio
                externo recibe la petición técnica (incluida la IP) como cualquier petición HTTP. Base jurídica: interés
                legítimo en conocer el uso agregado (art. 6.1.f RGPD), con mínimo impacto.
              </li>
              <li>
                <strong>Alojamiento (GitHub Pages):</strong> el sitio se sirve desde GitHub (GitHub Inc./Microsoft), que
                procesa logs técnicos (IP, user-agent) por su cuenta y según sus propias políticas de privacidad y
                seguridad.
              </li>
              <li>
                <strong>Mapas y vídeo (sólo cuando los usas):</strong> al abrir el mapa se solicitan teselas a
                OpenStreetMap (o al proveedor que configures) y, si eliges la capa satélite, a Esri; si pegas una URL de
                YouTube, se carga la IFrame Player API de YouTube para reproducir el vídeo. Estos terceros reciben la
                petición técnica con tu IP, como cualquier recurso web. Base jurídica: funcionalidad solicitada por ti.
              </li>
              <li>
                <strong>Bluetooth (Web Bluetooth):</strong> los datos de sensores se procesan localmente en tu
                navegador. No se transmiten a ningún servidor.
              </li>
            </UL>

            <H2>3. Destinatarios y transferencias internacionales</H2>
            <P>
              No vendemos tus datos. Los únicos terceros posibles son Google (Drive/AdSense/YouTube), Abacus, GitHub,
              OpenStreetMap y Esri (teselas del mapa), todos ellos por decisión tuya o por el propio alojamiento
              técnico. Google LLC y GitHub pueden tratar datos fuera del EEE; se amparan en marcos como el EU-US Data
              Privacy Framework o cláusulas contractuales tipo. Consulta sus políticas: Google, GitHub,
              jasoncameron.dev, OpenStreetMap y Esri.
            </P>

            <H2>4. Plazos de conservación</H2>
            <UL>
              <li>
                Datos locales: hasta que tú los borres (Ajustes → Borrar todos los datos) o borres los datos de
                navegación.
              </li>
              <li>Backups en Drive: hasta que tú los elimines de tu Drive.</li>
              <li>Consentimiento: hasta que lo cambies (se guarda sólo la decisión en localStorage).</li>
            </UL>

            <H2>5. Tus derechos</H2>
            <P>
              Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad
              escribiendo a{' '}
              <a className="text-accent hover:underline" href={`mailto:${APP.email}`}>
                {APP.email}
              </a>
              . Como la mayoría de los datos están sólo en tu navegador, el ejercicio suele consistir en
              exportarlos/borrarlos desde la propia app. También puedes reclamar ante la Agencia Española de Protección
              de Datos (AEPD), C/ Jorge Juan 6, 28001 Madrid, o su sede electrónica.
            </P>

            <H2>6. Menores</H2>
            <P>
              La app no está dirigida a menores de 14 años. Si eres menor, usa la app con la autorización de tu tutor
              legal.
            </P>

            <H2>7. Seguridad</H2>
            <P>
              Los backups se cifran en el navegador (AES-GCM 256, PBKDF2-SHA256 con 310.000 iteraciones). No hay
              servidores propios que puedan sufrir brechas. La contraseña del backup no se guarda: si se pierde, el
              backup no se puede recuperar.
            </P>

            <H2>8. Cambios</H2>
            <P>
              Podemos actualizar esta política. La versión vigente estará siempre disponible en esta pantalla. La fecha
              de actualización aparece arriba.
            </P>
          </div>
        ) : null}

        {tab === 'cookies' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cockpit-700 bg-cockpit-850/60 p-3 text-xs text-slate-400">
              <Cookie size={15} className="text-accent" />
              Estado actual:{' '}
              <strong className="text-slate-200">
                {!consent.decidedAt ? 'pendiente' : consent.ads ? 'publicidad aceptada' : 'sólo necesarias'}
              </strong>
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => openModal('cookie-settings')}>
                Cambiar
              </Button>
            </div>

            <H2>Qué almacenamos</H2>
            <div className="overflow-x-auto rounded-xl border border-cockpit-700/60">
              <table className="w-full min-w-[560px] text-left text-[0.6875rem]">
                <thead className="bg-cockpit-850 text-[0.625rem] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Nombre</th>
                    <th className="px-3 py-2">Tipo</th>
                    <th className="px-3 py-2">Finalidad</th>
                    <th className="px-3 py-2">Duración</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cockpit-700/40 text-slate-400">
                  <tr>
                    <td className="px-3 py-2 font-mono">kmsencasa-consent</td>
                    <td className="px-3 py-2">localStorage · necesaria</td>
                    <td className="px-3 py-2">Recordar tu decisión de cookies.</td>
                    <td className="px-3 py-2">Hasta borrarla</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono">kmsencasa_counted</td>
                    <td className="px-3 py-2">sessionStorage · necesaria</td>
                    <td className="px-3 py-2">Evitar contar dos veces la misma visita.</td>
                    <td className="px-3 py-2">Sesión</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono">kmsencasa_visit_count</td>
                    <td className="px-3 py-2">localStorage · técnico</td>
                    <td className="px-3 py-2">Caché del contador anónimo.</td>
                    <td className="px-3 py-2">Hasta borrarlo</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono">IndexedDB (kmsencasa)</td>
                    <td className="px-3 py-2">Almacenamiento local</td>
                    <td className="px-3 py-2">Perfil, rutas, historial, logros.</td>
                    <td className="px-3 py-2">Hasta que lo borres</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono">AdSense (Google)</td>
                    <td className="px-3 py-2">Cookies de terceros · opcionales</td>
                    <td className="px-3 py-2">Publicidad personalizada o no personalizada.</td>
                    <td className="px-3 py-2">Según Google</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <H2>Publicidad de terceros</H2>
            <P>
              Si aceptas, Google AdSense puede usar cookies para mostrar anuncios únicamente en el inicio (nunca durante
              el entrenamiento ni en el resumen posterior). Puedes gestionar la personalización en{' '}
              <a
                className="text-accent hover:underline"
                href="https://adssettings.google.com"
                target="_blank"
                rel="noreferrer"
              >
                adssettings.google.com
              </a>{' '}
              y en{' '}
              <a
                className="text-accent hover:underline"
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noreferrer"
              >
                policies.google.com/technologies/ads
              </a>
              .
            </P>

            <H2>Cómo cambiar tu elección</H2>
            <P>
              Desde este botón, en el banner inferior o en Ajustes → Privacidad y anuncios. Retirar el consentimiento es
              tan fácil como darlo.
            </P>
          </div>
        ) : null}

        {tab === 'notice' ? (
          <div className="space-y-3">
            <H2>Datos del titular</H2>
            <P>
              Titular: <strong>{APP.developer}</strong>. Correo: {APP.email}. Sitio: {APP.website}. Aplicación gratuita,
              sin ánimo comercial directo sobre el usuario, servida como sitio estático en GitHub Pages.
            </P>

            <H2>Objeto</H2>
            <P>
              {APP.name} es un simulador y controlador de rodillos interactivos de ciclismo. No presta servicios médicos
              ni asesoramiento de entrenamiento profesional. La información de potencia, pulso y zonas es orientativa.
            </P>

            <H2>Marcas y afiliación</H2>
            <P>
              {APP.name} no está afiliada a Zwift, Garmin, Strava, Google, Bluetooth SIG ni a ningún fabricante de
              rodillos o sensores. Todas las marcas pertenecen a sus titulares y se mencionan sólo con fines de
              compatibilidad.
            </P>

            <H2>Propiedad intelectual</H2>
            <P>
              El diseño, textos y código de la app pertenecen a su autor salvo las librerías de terceros, que conservan
              sus licencias (MIT/Apache/etc.). No se permite la redistribución comercial sin autorización. Los datos que
              generas son tuyos.
            </P>

            <H2>Enlaces externos</H2>
            <P>
              Enlaces a la web del desarrollador, Google, jasoncameron.dev u otros sitios: no controlamos sus contenidos
              ni sus políticas. El acceso es responsabilidad del usuario.
            </P>

            <H2>Exención de responsabilidad</H2>
            <P>
              La app se ofrece «tal cual», sin garantía de disponibilidad, exactitud o idoneidad. El uso del rodillo y
              el ejercicio físico conllevan riesgos: consulta a un profesional sanitario y sigue las instrucciones del
              fabricante del rodillo. No nos hacemos responsables de daños derivados del uso, de la pérdida de datos
              (haz backups) ni de lesiones.
            </P>
          </div>
        ) : null}

        {tab === 'terms' ? (
          <div className="space-y-3">
            <H2>1. Aceptación</H2>
            <P>
              Al usar {APP.name} aceptas estos términos y la política de privacidad. Si no estás de acuerdo, no uses la
              app.
            </P>

            <H2>2. Uso permitido</H2>
            <P>
              Uso personal y no comercial. No intentes vulnerar la app, extraer datos de terceros ni usarla de forma
              ilícita. Eres responsable de los dispositivos BLE a los que te conectas.
            </P>

            <H2>3. Seguridad física</H2>
            <P>
              La app envía comandos de control al rodillo (vatios, pendiente, resistencia). Un cambio brusco de
              resistencia puede sorprenderte: empieza suave, sujeta el manillar y usa el botón de pausa o detén la
              sesión si es necesario. Mantén el rodillo con sus protecciones de fábrica.
            </P>

            <H2>4. Datos y backups</H2>
            <P>
              Tus datos viven en tu navegador. Si borras datos de navegación, pierdes la información. Haz backups
              cifrados periódicos. La contraseña del backup es tu responsabilidad.
            </P>

            <H2>5. Disponibilidad</H2>
            <P>
              Puede haber cambios, interrupciones o compatibilidad limitada con algunos rodillos, navegadores o
              sistemas. Web Bluetooth requiere navegadores compatibles y HTTPS.
            </P>

            <H2>6. Responsabilidad</H2>
            <P>
              En la medida permitida por la ley, la responsabilidad total por el uso se limita a lo máximo permitido por
              la normativa de consumo aplicable. Nada en estos términos limita derechos irrenunciables de consumidores.
            </P>

            <H2>7. Legislación aplicable</H2>
            <P>
              Legislación española. Para consumidores, los juzgados del domicilio del consumidor. Para el resto, los de
              Madrid. Si resides en la UE, también aplica la normativa europea de protección de datos y consumo.
            </P>
          </div>
        ) : null}
      </Card>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-cockpit-700/50 bg-cockpit-900/40 p-4 text-[0.6875rem] text-slate-500">
        <Lock size={13} className="text-accent" />
        Resumen rápido: sin cuentas, sin servidores propios, backups cifrados de extremo a extremo y anuncios sólo si tú
        quieres.
        <a className="ml-auto text-accent hover:underline" href={`mailto:${APP.email}`}>
          ¿Dudas? Escríbeme
        </a>
      </div>
    </div>
  );
}
