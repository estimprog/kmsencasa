import { useRef, useState } from 'react';
import { FileUp, Loader2, MapPin, Search, Trash2, UploadCloud } from 'lucide-react';
import { Button, Card, EmptyState, Modal, SectionTitle, TextInput } from '@/components/ui';
import { ElevationSparkline } from '@/components/charts/Sparklines';
import { Spinner } from '@/components/ui/Spinner';
import { RouteCard } from '@/components/routes/RouteCard';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { launchSession } from '@/hooks/useSessionEngine';
import { importRouteFile } from '@/services/parsers';
import { BUNDLED_GPX_FILES } from '@/data/bundledGpx';
import { cn, formatDistance } from '@/lib/utils';
import type { RouteData } from '@/types';

/** Evita nombres duplicados y sustituye nombres genéricos del GPX por el del archivo. */
function uniqueRouteName(preferred: string, fileName: string, existing: Set<string>): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim() || 'Ruta';
  let candidate = preferred.trim() || base;
  if (/^nuevo archivo/i.test(candidate)) candidate = base;
  if (!existing.has(candidate)) return candidate;
  let i = 2;
  let next = `${candidate} (${i})`;
  while (existing.has(next)) next = `${candidate} (${++i})`;
  return next;
}

function displayRouteName(route: RouteData, fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return !route.name.trim() || /^nuevo archivo/i.test(route.name) ? base : route.name;
}

interface BundledEntry {
  fileName: string;
  route: RouteData;
}

// Caché a nivel de módulo: evita volver a descargar y analizar 10 MB de GPX
// cada vez que se sale y se vuelve a la vista de Rutas.
let bundledCache: BundledEntry[] | null = null;

export function RoutesView() {
  const routes = useLibraryStore(s => s.routes);
  const addRoute = useLibraryStore(s => s.addRoute);
  const removeRoute = useLibraryStore(s => s.removeRoute);
  const toast = useAppStore(s => s.toast);
  const units = useSettingsStore(s => s.settings.units);
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RouteData | null>(null);
  const [bundledOpen, setBundledOpen] = useState(false);
  const [bundledLoading, setBundledLoading] = useState(false);
  const [bundledImporting, setBundledImporting] = useState(false);
  const [bundledRoutes, setBundledRoutes] = useState<BundledEntry[]>([]);
  const [bundledSelected, setBundledSelected] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Importaciones largas: se detienen tras el archivo en curso (no hay parseo abortable).
  const cancelImportRef = useRef(false);

  const filtered = routes.filter(r => r.name.toLowerCase().includes(query.toLowerCase()));

  const addParsedRoutes = async (items: BundledEntry[]) => {
    const existing = new Set(useLibraryStore.getState().routes.map(r => r.name));
    let added = 0;
    for (const { fileName, route } of items) {
      if (cancelImportRef.current) break;
      const name = uniqueRouteName(route.name, fileName, existing);
      existing.add(name);
      await addRoute({ ...route, name });
      added++;
    }
    if (added) {
      toast(`${added} ruta${added === 1 ? '' : 's'} importada${added === 1 ? '' : 's'} a tu biblioteca`, 'success');
    }
    return added;
  };

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    const list = Array.from(files);
    setImporting(true);
    setImportError(null);
    cancelImportRef.current = false;
    try {
      const existing = new Set(useLibraryStore.getState().routes.map(r => r.name));
      for (let i = 0; i < list.length; i++) {
        if (cancelImportRef.current) break;
        const file = list[i];
        setImportStatus(`Importando ${i + 1}/${list.length} · ${file.name}`);
        try {
          if (file.size > 25 * 1024 * 1024) {
            throw new Error('el archivo supera 25 MB; divídelo o simplifica el track');
          }
          const route = await importRouteFile(file);
          const name = uniqueRouteName(route.name, file.name, existing);
          existing.add(name);
          const named = { ...route, name };
          await addRoute(named);
          toast(`Ruta «${named.name}» importada (${(named.distance / 1000).toFixed(1)} km)`, 'success');
        } catch (err) {
          // Inline junto a la zona de carga, además de seguir con el resto.
          setImportError(`${file.name}: ${(err as Error).message}`);
        }
      }
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setImporting(false);
      setImportStatus('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const openBundled = async () => {
    setBundledOpen(true);
    if (bundledCache) {
      setBundledRoutes(bundledCache);
      setBundledSelected(new Set(bundledCache.map(item => item.route.id)));
      return;
    }
    if (bundledLoading) return;
    setBundledLoading(true);
    const loaded: BundledEntry[] = [];
    for (const fileName of BUNDLED_GPX_FILES) {
      try {
        const url = new URL(`rutas/${fileName}`, document.baseURI).toString();
        const res = await fetch(url);
        if (!res.ok) continue;
        const text = await res.text();
        const route = await importRouteFile(new File([text], fileName, { type: 'application/gpx+xml' }));
        loaded.push({ fileName, route });
      } catch {
        /* una ruta ilegible no debe impedir las demás */
      }
    }
    setBundledRoutes(loaded);
    bundledCache = loaded.length === BUNDLED_GPX_FILES.length ? loaded : null;
    setBundledSelected(new Set(loaded.map(item => item.route.id)));
    setBundledLoading(false);
    if (!loaded.length) toast('No se pudieron cargar las rutas incluidas.', 'error');
  };

  const toggleBundled = (id: string) => {
    setBundledSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const importBundledSelected = async () => {
    const items = bundledRoutes.filter(item => bundledSelected.has(item.route.id));
    if (!items.length) return;
    cancelImportRef.current = false;
    setBundledImporting(true);
    try {
      await addParsedRoutes(items);
      setBundledSelected(new Set());
      setBundledOpen(false);
    } finally {
      setBundledImporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionTitle
            hint="GPX · FIT · TCX"
            tip="Importa rutas locales o usa las incluidas. Los archivos se procesan en tu navegador y se guardan en IndexedDB; nada se sube a un servidor."
          >
            Rutas
          </SectionTitle>
          <p className="text-xs text-slate-500">
            Importa archivos locales o entrena con las rutas de ejemplo ya cargadas.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <TextInput
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar ruta…"
            className="pl-8"
            aria-label="Buscar ruta"
          />
        </div>
      </div>

      <div
        onDragOver={e => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors',
          dragging ? 'border-accent bg-accent/5' : 'border-cockpit-600 bg-cockpit-900/40 hover:border-accent/40',
        )}
      >
        {importing ? (
          <Spinner size={26} className="text-accent" />
        ) : (
          <UploadCloud size={26} className="text-slate-500" />
        )}
        <div className="text-sm text-slate-300">
          {importing ? importStatus || 'Procesando archivo…' : 'Arrastra aquí tu archivo de ruta o pulsa para elegirlo'}
        </div>
        <div className="text-[0.6875rem] text-slate-500">
          .gpx · .fit (con GPS) · .tcx · todo se procesa en tu navegador
        </div>
        {importing ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={e => {
              e.stopPropagation();
              cancelImportRef.current = true;
            }}
          >
            Cancelar
          </Button>
        ) : null}
        <input
          ref={inputRef}
          type="file"
          accept=".gpx,.fit,.tcx,application/gpx+xml,application/vnd.garmin.tcx+xml,application/vnd.garmin.fit"
          multiple
          className="hidden"
          onChange={e => void handleFiles(e.target.files)}
        />
      </div>

      {importError ? (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-[0.6875rem] leading-relaxed text-red-200">
          <span className="flex-1">{importError}</span>
          <button
            onClick={() => setImportError(null)}
            aria-label="Descartar error"
            className="touch-target shrink-0 text-red-300/70 hover:text-red-200"
          >
            ×
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cockpit-700/60 bg-cockpit-850/40 px-3 py-2.5">
        <MapPin size={15} className="text-accent" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-300">Rutas GPX incluidas</p>
          <p className="text-[0.625rem] text-slate-500">
            {BUNDLED_GPX_FILES.length} recorridos reales (puertos, gran fondos, vueltas) para elegir.
          </p>
        </div>
        <Button size="sm" variant="secondary" disabled={importing || bundledLoading} onClick={() => void openBundled()}>
          <FileUp size={13} /> {bundledLoading ? 'Cargando…' : 'Importar incluidas'}
        </Button>
      </div>

      <h3 className="text-sm font-medium text-slate-300">
        {filtered.length} ruta{filtered.length === 1 ? '' : 's'}
      </h3>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<MapPin size={24} />}
          title="No hay rutas"
          description="Importa un GPX, FIT o TCX para empezar."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(route => (
            <RouteCard
              key={route.id}
              route={route}
              onStart={() => launchSession({ mode: 'route', routeId: route.id })}
              onDelete={() => setPendingDelete(route)}
            />
          ))}
        </div>
      )}

      <Card className="border-dashed bg-transparent p-4">
        <p className="text-[0.6875rem] leading-relaxed text-slate-500">
          <strong className="text-slate-400">Consejo:</strong> las rutas se guardan en IndexedDB. Para conservarlas
          entre dispositivos exporta un backup cifrado desde Ajustes. Los archivos FIT de actividades indoor sin GPS no
          se pueden usar como ruta.
        </p>
      </Card>

      <Modal open={!!pendingDelete} onClose={() => setPendingDelete(null)} title="Eliminar ruta" size="sm">
        <p className="text-xs leading-relaxed text-slate-400">
          ¿Seguro que quieres eliminar <strong className="text-slate-200">{pendingDelete?.name}</strong>? Las sesiones
          del historial y el fantasma no se borran, pero no podrás volver a iniciar la ruta.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              if (!pendingDelete) return;
              await removeRoute(pendingDelete.id);
              toast('Ruta eliminada', 'info');
              setPendingDelete(null);
            }}
          >
            <Trash2 size={14} /> Eliminar
          </Button>
        </div>
      </Modal>

      <Modal
        open={bundledOpen}
        onClose={() => setBundledOpen(false)}
        title="Rutas GPX incluidas"
        subtitle="Elige qué recorridos quieres añadir a tu biblioteca"
        size="md"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[0.6875rem] text-slate-500">{bundledSelected.size} seleccionadas</span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  cancelImportRef.current = true;
                  setBundledOpen(false);
                }}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                disabled={bundledSelected.size === 0 || bundledImporting || bundledLoading}
                onClick={() => void importBundledSelected()}
              >
                {bundledImporting ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
                Importar {bundledSelected.size || ''}
              </Button>
            </div>
          </div>
        }
      >
        {bundledLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-500">
            <Loader2 size={24} className="animate-spin text-accent" />
            <p className="text-xs">Leyendo y analizando las rutas incluidas…</p>
          </div>
        ) : bundledRoutes.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">No se pudieron cargar las rutas.</p>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[0.6875rem] text-slate-500">
              <span>{bundledRoutes.length} disponibles</span>
              <div className="flex gap-2">
                <button
                  className="text-accent hover:underline"
                  onClick={() => setBundledSelected(new Set(bundledRoutes.map(item => item.route.id)))}
                >
                  Todas
                </button>
                <button className="hover:text-slate-300" onClick={() => setBundledSelected(new Set())}>
                  Ninguna
                </button>
              </div>
            </div>
            <ul className="max-h-[50vh] divide-y divide-cockpit-700/40 overflow-y-auto rounded-xl border border-cockpit-700/60">
              {bundledRoutes.map(({ fileName, route }) => (
                <li key={route.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-cockpit-800/40">
                    <input
                      type="checkbox"
                      checked={bundledSelected.has(route.id)}
                      onChange={() => toggleBundled(route.id)}
                      className="accent-accent"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-200">
                        {displayRouteName(route, fileName)}
                      </span>
                      <span className="mt-0.5 block text-[0.625rem] text-slate-500">
                        {formatDistance(route.distance, units)} · +{route.elevationGain} m · pend. media{' '}
                        {route.avgGrade.toFixed(1)}%
                      </span>
                    </span>
                    <ElevationSparkline points={route.points} height={30} className="w-20 shrink-0" />
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}
