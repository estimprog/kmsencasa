# Changelog

Novedades relevantes de KmsEnCasa, de la más reciente a la más antigua.

## [Sin publicar]

### Añadido

- **Internacionalización ES/EN** de la interfaz (shell, navegación, inicio, sesión completa,
  historial, resumen, sensores, rutas, entrenamientos, constructor, perfil y ajustes), con
  selector de idioma en Ajustes. La guía y los textos legales largos siguen en castellano
  (la versión castellana de lo legal es la que prevalece) y se avisa en inglés.
- Vista de sesión **All**: mapa grande con datos en vivo superpuestos (potencia, W/kg, % FTP,
  tiempo, distancia, velocidad, cadencia, pulso, pendiente y marcha), barra de potencia con
  marcador de FTP, fantasma, progreso del bloque de entrenamiento, perfil de los próximos
  1.000 m, capas de mapa (estándar/oscuro/satélite), vuelta, zoom, modo minimal e inmersivo.
- **Recuperación de sesión**: autoguardado en IndexedDB y aviso «Reanudar/Descartar» tras una
  recarga o cierre de pestaña.
- **Multi-mando**: los Zwift Click/Play izquierdo y derecho se gestionan por separado.
- **Atajos globales** `g` + letra para navegar (documentados en Ayuda).
- **Tests unitarios** con Vitest (43 tests) y **ESLint + Prettier**.
- **CSP** y `Referrer-Policy` en el documento.
- Iconos PWA PNG (192/512/maskable) y `apple-touch-icon`.
- Sincronización ligera entre pestañas (`BroadcastChannel`) y bloqueo de escritura con Web Locks.
- Historial **virtualizado**: sólo se pintan las filas visibles (scroll fluido con miles de sesiones).
- Telemetría **empaquetada en arrays tipados** (~4-5× menos espacio) con lectura compatible del formato antiguo.

### Cambiado

- La telemetría de cada sesión vive en su propio store de IndexedDB (`sessionSamples`), fuera
  del historial en memoria; migración automática de la base v2 a v3.
- Potencia normalizada incremental (O(1) por muestra) y buffer de muestras sin copias O(n²).
- El motor de sesión vive en `<App/>`: sigue activo al cambiar de vista.
- Navegación con 5 destinos primarios y el resto agrupado.
- Escala tipográfica en `rem` para que la escala de interfaz (TV) funcione de forma coherente.

### Corregido

- Mandos Zwift Click/Play v2: decodificación de la máscara de botones, handshake RideOn y keepalive.
- PIN: sin bypass en la pantalla de entrada y obligatorio para borrar o quitar.
- Descartar sesión y restaurar backups ahora piden confirmación.
- Contraste, microtexto, objetivos táctiles y nombres accesibles en toda la interfaz.
- Copy legal y de privacidad alineado con la publicidad real (sólo en el inicio).
