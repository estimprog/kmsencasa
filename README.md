# KmsEnCasa 🚴

Simulador y controlador de rodillos interactivos de ciclismo, 100 % en el navegador. Desarrollado por **estimprog**.

- **App:** KmsEnCasa
- **Autor:** estimprog
- **Contacto:** estimprog@gmail.com
- **Web:** https://estimprog.github.io/web-personal/
- **Repositorio:** https://github.com/estimprog/kmsencasa

## Capturas

| Inicio                                             | Sesión · HUD                                       | Sesión · Mapa                                     |
| -------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| ![Panel de inicio](docs/screenshots/dashboard.png) | ![HUD de sesión](docs/screenshots/session-hud.png) | ![Mapa de ruta](docs/screenshots/session-map.png) |

## Características

- **Web Bluetooth (BLE)**: rodillo FTMS (ERG, simulación con pendiente/Crr/CdA y resistencia manual), pulsómetro, potenciómetro externo con **PowerMatch**, sensor de cadencia y mandos Zwift Click/Play con asistente de mapeo de botones.
- **Rutas GPX / FIT / TCX** con importación por arrastre, mapa Leaflet, perfil de altitud en Canvas, vista previa de los próximos 1.000 m y **fantasma personal** con mejores tiempos.
- **Entrenamientos estructurados**: constructor por bloques, 6 entrenamientos oficiales, importación **ZWO / ERG / MRC**, control ERG, cuenta atrás sonora y avisos de voz en español/inglés.
- **Motor de sesión en Web Worker**: el cronómetro sigue avanzando aunque cambies de pestaña o minimices la ventana, y **Wake Lock** mantiene la pantalla encendida mientras entrenas.
- **Marchas virtuales** configurables (1×24 estilo Zwift Cog por defecto) con desarrollos plato/piñón y rueda.
- **HUD completo**: potencia (con suavizado configurable: instantánea, 3 s o 10 s), media, NP, cadencia, pulso con zona, velocidad, distancia, tiempo, marcha, pendiente y W/kg. **Sin anuncios durante el entrenamiento.**
- **Vídeo sincronizado (estilo Rouvy / Kinomap)**: reproduce un vídeo local o de YouTube en ventana acoplada o flotante y ajusta su velocidad de reproducción a tu velocidad virtual.
- **Gamificación local**: logros, historial, resumen post-sesión y exportación **TCX/FIT** para Strava/Garmin.
- **Backups cifrados** AES-256-GCM + PBKDF2 (Web Crypto), locales (`.kmscasa`) o en **Google Drive** (opcional, scope `drive.file`).
- **Privacidad**: RGPD/LSSI-CE, consentimiento de cookies y AdSense **sólo con consentimiento y nunca dentro de una sesión** (se muestra únicamente en el inicio), contador anónimo de visitas.
- **Diseño adaptativo**: de 320 px a televisores 4K, con escala de interfaz configurable y HUD de alto contraste.
- **Compatibilidad transparente**: detecta navegador, sistema y APIs disponibles, muestra un informe con porcentaje de compatibilidad y recomendaciones.
- **Ayuda integrada**: pantalla de ayuda completa y botones `?` contextuales en las secciones principales.
- **Rutas incluidas**: 11 GPX reales en `public/rutas/` (puertos, gran fondos, vueltas) importables con un clic.
- **Multi-perfil local**: varios ciclistas en el mismo dispositivo (historial, logros, entrenamientos y fantasmas separados; rutas y sensores compartidos), cambio en un clic, pantalla «¿Quién va a rodar hoy?» y PIN opcional de 4 dígitos. Sin cuentas.
- **Actualizaciones controladas y offline**: service worker con caché versionada; la app avisa cuando hay una versión nueva pero **nunca recarga sola** (tampoco durante una sesión): el usuario decide cuándo actualizar.

## Stack

React 18 · TypeScript · Vite · Tailwind CSS · Zustand · IndexedDB (`idb`) · Leaflet · Recharts · Lucide · `fit-file-parser`.

## Desarrollo

Requiere Node 20+.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc --noEmit + vite build -> dist/
npm run preview
npm run typecheck
npm run smoke    # smoke test del codificador FIT, cifrado, física y rutas
```

## Despliegue en GitHub Pages

La app está publicada en **https://estimprog.github.io/kmsencasa/**.

El proyecto ya está preparado:

- `vite.config.ts` usa `base: './'` (rutas relativas).
- Navegación por hash (`#/ruta`, `#/workouts`…), sin necesidad de `404.html`.
- Workflow incluido en `.github/workflows/deploy.yml`.

Pasos:

1. Sube el repositorio a GitHub.
2. En **Settings → Pages**, elige **GitHub Actions** como origen.
3. Haz push a `main`: el workflow compila y publica `dist/`.

También puedes publicar manualmente con `npm run build` y subir `dist/` a cualquier hosting estático.

## Variables de entorno (.env)

Copia `.env.example` a `.env` en la raíz. **`.env` está en `.gitignore` y nunca se sube al repositorio.**

```bash
cp .env.example .env
```

| Variable                    | Uso                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------ |
| `VITE_GOOGLE_CLIENT_ID`     | Client ID de Google Identity Services / Drive (`drive.file`).                                    |
| `VITE_ADSENSE_CLIENT_ID`    | `data-ad-client` de AdSense (`ca-pub-…`).                                                        |
| `VITE_ADSENSE_SLOT_ID`      | `data-ad-slot` del bloque de anuncios.                                                           |
| `VITE_MAP_TILE_URL`         | Plantilla de teselas del mapa (opcional). Admite `{z}`, `{x}`, `{y}`, `{s}`, `{r}` y `{apiKey}`. |
| `VITE_MAP_TILE_ATTRIBUTION` | Atribución del proveedor de teselas.                                                             |
| `VITE_MAP_API_KEY`          | API key del mapa, sustituida en `{apiKey}`.                                                      |

**Importante:** Vite incrusta las variables `VITE_*` en el JavaScript final del navegador. No son secretos de servidor: el Client ID y los IDs de AdSense son públicos, y una tile key debe restringirse por dominio/HTTP referrer en el proveedor. Nunca pongas un _client secret_ en `.env`.

El mapa por defecto usa OpenStreetMap con un filtro oscuro y **no necesita API key**. Si usas un proveedor con key:

```ini
VITE_MAP_TILE_URL=https://tile.ejemplo.com/{z}/{x}/{y}.png?key={apiKey}
VITE_MAP_TILE_ATTRIBUTION=© Ejemplo Maps
VITE_MAP_API_KEY=tu_key_publica
```

Para la versión publicada en GitHub Pages puedes definir estas mismas variables como **Repository variables** (`Settings → Secrets and variables → Actions → Variables`) y el workflow genera el `.env` durante el build. Si no, el Client ID se puede pegar una vez en la propia app (se guarda en ese navegador).

## Hardware y navegador

Web Bluetooth sólo está disponible en algunos navegadores y siempre con **HTTPS** o `localhost`:

| Plataforma   | Navegador                        | Web Bluetooth            |
| ------------ | -------------------------------- | ------------------------ |
| Android      | Chrome / Edge / Samsung Internet | ✅                       |
| Windows      | Chrome / Edge                    | ✅                       |
| macOS        | Chrome / Edge                    | ✅                       |
| macOS        | Safari                           | ❌ (modo demo)           |
| iOS / iPadOS | Safari / Chrome (WebKit)         | ❌ (modo demo)           |
| iOS / iPadOS | Bluefy / WebBLE                  | ⚠️ según versión         |
| Linux        | Chrome / Chromium (BlueZ)        | ✅                       |
| Smart TV     | Navegadores de TV                | ❌ (úsala como pantalla) |

- En la app, la pantalla **Ayuda** muestra el diagnóstico real de tu navegador con un porcentaje de compatibilidad y qué funciones están disponibles.
- Los sensores se eligen con el selector del navegador; la app pide los servicios FTMS/HR/CPS/CSC y los servicios propietarios de Zwift.
- Sin sensores puedes probar la app: se muestra una potencia simulada en la sesión (indicada en el HUD).
- El control del rodillo envía comandos reales: empieza suave y usa la pausa si lo necesitas.
- En televisores, usa la escala de interfaz (Ajustes → General) o el zoom del navegador.

## Configuración opcional

- **Google Drive**: crea un Client ID de OAuth en Google Cloud, activa la Drive API y añade tu origen a los orígenes autorizados. Guárdalo en `.env` (`VITE_GOOGLE_CLIENT_ID`). Guía paso a paso dentro de la app (Ajustes → Datos y backup → Cómo configurarlo).
- **AdSense**: define `VITE_ADSENSE_CLIENT_ID` y `VITE_ADSENSE_SLOT_ID` en `.env` (o edítalos en Ajustes → Privacidad y anuncios / `src/config/ads.ts`). Sin IDs no se muestra ningún contenedor.
- **Contador de visitas**: Abacus (`https://abacus.jasoncameron.dev`). Si la API no responde, el pie simplemente no muestra el contador.
- **Ventilador inteligente**: webhook HTTPS (Home Assistant, enchufe WiFi) y/o un GATT genérico BLE configurable.

## Rutas incluidas

`public/rutas/` contiene 11 GPX (Vitoria, Veleta, Sierra Nevada, Sese Bike Tour, Quebrantahuesos, Oiartzun, Legendaria, La Perico, La Cantabrona y Baztán). Se pueden importar todas desde **Rutas → Importar incluidas** o subir tus propios archivos.

## Privacidad

Todos los datos de entrenamiento viven en IndexedDB del navegador. No hay cuentas ni servidores propios. Los backups están cifrados en el navegador antes de salir (si decides subirlos a Drive). Consulta la política completa en la app: **Privacidad y legal**.

- Privacidad: https://estimprog.github.io/kmsencasa/#/legal/privacy
- Cookies: https://estimprog.github.io/kmsencasa/#/legal/cookies
- Aviso legal: https://estimprog.github.io/kmsencasa/#/legal/notice
- Términos del servicio: https://estimprog.github.io/kmsencasa/#/legal/terms

## Estructura

```
src/
  components/   UI, sesión, sensores, gráficas, ajustes
  config/       configuración de app, BLE y anuncios
  data/         rutas de ejemplo, entrenamientos y logros
  hooks/        bootstrap, BLE, motor de sesión
  lib/          física, geo, marchas, zonas, audio, fantasma
  services/     BLE, parsers GPX/FIT/TCX, export TCX/FIT, cifrado, Drive, compatibilidad, vídeo, storage
  store/        stores Zustand
  types/        tipos del dominio y declaraciones (Web Bluetooth, FIT)
  views/        pantallas
```

## Aviso

KmsEnCasa no está afiliada a Zwift, Garmin, Strava ni a fabricantes de rodillos. El ejercicio físico conlleva riesgos: consulta a un profesional sanitario y sigue las instrucciones de tu rodillo. Se ofrece «tal cual», sin garantías.
