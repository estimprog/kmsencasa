import { useEffect, useState } from 'react';
import { useProfileStore } from '@/store/useProfileStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useLibraryStore } from '@/store/useLibraryStore';
import { useAppStore } from '@/store/useAppStore';
import { useSessionStore } from '@/store/useSessionStore';
import { powerMatch } from '@/services/ble/powermatch';
import { migrateToMultiProfile } from '@/services/profiles/migration';
import { onDataChanged } from '@/services/storage/sync';

/**
 * Carga perfil, ajustes y biblioteca desde IndexedDB antes de pintar la app.
 * Evita parpadeos de datos por defecto.
 */
export function useBootstrap(): boolean {
  const [ready, setReady] = useState(false);
  const hydrateProfile = useProfileStore(s => s.hydrate);
  const hydrateSettings = useSettingsStore(s => s.hydrate);
  const hydrateLibrary = useLibraryStore(s => s.hydrate);
  const powerMatchEnabled = useSettingsStore(s => s.settings.powerMatchEnabled);

  useEffect(() => {
    let mounted = true;
    const safe = (promise: Promise<void>, label: string) =>
      promise.catch(err => {
        console.error(`No se pudo hidratar ${label}`, err);
        useAppStore
          .getState()
          .toast('No se pudieron cargar todos los datos locales; se usarán valores por defecto.', 'warning');
      });
    void (async () => {
      // Evita que el navegador purgue IndexedDB bajo presión de espacio.
      void navigator.storage?.persist?.().catch(() => undefined);
      try {
        await migrateToMultiProfile();
      } catch (err) {
        console.error('Migración multi-perfil fallida', err);
        useAppStore.getState().toast('No se pudo migrar el perfil local; se usarán valores por defecto.', 'warning');
      }
      await Promise.all([safe(hydrateProfile(), 'el perfil'), safe(hydrateSettings(), 'los ajustes')]);
      await safe(hydrateLibrary(), 'la biblioteca');
      try {
        await useLibraryStore.getState().refreshAchievements();
      } catch (err) {
        console.error('No se pudieron recalcular los logros', err);
      }
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateProfile, hydrateSettings, hydrateLibrary]);

  // Al cambiar de perfil se recarga su biblioteca; al editar FTP/peso se
  // recalculan los logros que dependen del perfil.
  useEffect(() => {
    const unsubscribe = useProfileStore.subscribe((state, previous) => {
      if (state.activeProfileId !== previous.activeProfileId) {
        void useLibraryStore
          .getState()
          .reloadForActiveProfile()
          .catch(() => undefined);
        return;
      }
      if (
        state.profile.ftp !== previous.profile.ftp ||
        state.profile.weightKg !== previous.profile.weightKg ||
        state.profile.configuredAt !== previous.profile.configuredAt
      ) {
        void useLibraryStore
          .getState()
          .refreshAchievements()
          .catch(() => undefined);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    powerMatch.setEnabled(powerMatchEnabled);
  }, [powerMatchEnabled]);

  // Otra pestaña cambió datos: recarga lo afectado, salvo durante una sesión.
  useEffect(
    () =>
      onDataChanged(kind => {
        if (useSessionStore.getState().active) return;
        if (kind === 'settings') {
          void useSettingsStore
            .getState()
            .reloadFromDb()
            .catch(() => undefined);
        } else if (kind === 'profiles') {
          void useProfileStore
            .getState()
            .reloadFromDb()
            .catch(() => undefined);
        } else {
          void useLibraryStore
            .getState()
            .reloadForActiveProfile()
            .catch(() => undefined);
        }
      }),
    [],
  );

  return ready;
}
