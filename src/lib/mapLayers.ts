import { mapTileConfig } from '@/config/env';

export type SessionMapLayer = 'standard' | 'dark' | 'satellite';

export const SESSION_MAP_LAYERS: Array<{ id: SessionMapLayer; label: string }> = [
  { id: 'standard', label: 'Estándar' },
  { id: 'dark', label: 'Oscuro' },
  { id: 'satellite', label: 'Satélite' },
];

/** Teselas por capa: OSM (con filtro oscuro opcional) o satélite de Esri. */
export function tileConfigFor(layer: SessionMapLayer): {
  url: string;
  attribution: string;
  subdomains: string;
  className?: string;
} {
  const base = mapTileConfig();
  if (layer === 'satellite') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attribution: 'Teselas © Esri',
      subdomains: '',
      className: undefined,
    };
  }
  return { ...base, className: layer === 'dark' ? 'map-tiles-dark' : undefined };
}
