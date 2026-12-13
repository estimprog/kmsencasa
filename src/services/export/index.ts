import type { SessionRecord } from '@/types';
import { saveBlob, slugify } from '@/lib/utils';
import { getSessionSamples } from '@/services/storage/db';
import { sessionToTcx } from './tcx';
import { sessionToFit } from './fit';

export type ExportFormat = 'tcx' | 'fit';

export function exportSessionBlob(session: SessionRecord, format: ExportFormat): Blob {
  if (format === 'tcx') {
    return new Blob([sessionToTcx(session)], { type: 'application/vnd.garmin.tcx+xml' });
  }
  const bytes = sessionToFit(session);
  return new Blob([bytes as unknown as BlobPart], { type: 'application/vnd.garmin.fit' });
}

export async function downloadSession(
  session: SessionRecord,
  format: ExportFormat,
): Promise<'picker' | 'download' | 'cancelled'> {
  // La telemetría no se mantiene en memoria en el historial: se lee al exportar.
  const full: SessionRecord = session.samples?.length
    ? session
    : { ...session, samples: (await getSessionSamples(session.id)) ?? [] };
  const label = session.routeName ?? session.workoutName ?? session.mode;
  const base = slugify(`kmsencasa-${label}-${new Date(session.date).toISOString().slice(0, 10)}`);
  return saveBlob(exportSessionBlob(full, format), `${base}.${format}`, `Sesión ${format.toUpperCase()} de KmsEnCasa`);
}

export { sessionToTcx, sessionToFit };
