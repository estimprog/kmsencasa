import * as FitParserModule from 'fit-file-parser';
import type { FitFile, FitParserOptions } from 'fit-file-parser';
import type { RouteData } from '@/types';
import { buildRoute } from '@/lib/geo';
import { uuid } from '@/lib/utils';
import { fitRecordsToPoints } from './fit';

interface FitParserInstance {
  parse(data: ArrayBuffer | Buffer, callback?: (error: string | null, fit?: FitFile) => void): Promise<FitFile> | void;
}

type FitParserConstructor = new (options?: FitParserOptions) => FitParserInstance;

/**
 * Resuelve el constructor exportado por fit-file-parser. El paquete es CJS con
 * `exports.default`, y según el bundler el interop puede anidar el default una
 * o dos veces; esto funciona en todos los casos.
 */
function resolveFitParser(): FitParserConstructor {
  let candidate: unknown = FitParserModule;
  for (let i = 0; i < 4 && candidate; i++) {
    if (typeof candidate === 'function') return candidate as FitParserConstructor;
    candidate = (candidate as { default?: unknown }).default;
  }
  throw new Error('fit-file-parser no está disponible.');
}

/**
 * Importa un archivo .fit usando fit-file-parser.
 * Acepta archivos de actividad o de curso; requiere coordenadas GPS.
 */
export async function parseFitFile(buffer: ArrayBuffer, fallbackName: string): Promise<RouteData> {
  const FitParser = resolveFitParser();
  const parser = new FitParser({
    force: true,
    speedUnit: 'km/h',
    lengthUnit: 'm',
    temperatureUnit: 'celsius',
    elapsedRecordField: true,
  });

  const fit = await new Promise<FitFile>((resolve, reject) => {
    const maybePromise = parser.parse(buffer, (error, data) => {
      if (error) reject(new Error(`FIT: ${error}`));
      else if (data) resolve(data);
      else reject(new Error('FIT: respuesta vacía'));
    });
    // Algunas versiones devuelven una promesa en lugar de invocar el callback.
    if (maybePromise && typeof (maybePromise as Promise<FitFile>).then === 'function') {
      (maybePromise as Promise<FitFile>).then(resolve).catch(reject);
    }
  });

  const records = (fit.activity?.records?.length ? fit.activity.records : (fit.records ?? [])) as Array<
    Record<string, unknown>
  >;
  const points = fitRecordsToPoints(records);
  if (points.length < 2) {
    throw new Error('El FIT no contiene datos GPS (puede ser una sesión indoor).');
  }
  const sport = fit.activity?.sessions?.[0]?.sport as string | undefined;
  return buildRoute({
    id: uuid(),
    name: fallbackName,
    description: sport ? `Ruta importada desde FIT (${sport})` : 'Ruta importada desde FIT',
    source: 'fit',
    points,
  });
}
