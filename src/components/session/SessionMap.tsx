import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair } from 'lucide-react';
import type { RouteData } from '@/types';
import { positionAtDistance } from '@/lib/geo';
import { cn } from '@/lib/utils';
import { tileConfigFor, type SessionMapLayer } from '@/lib/mapLayers';

/** Mapa Leaflet con teselas intercambiables, trazado de ruta, ciclista y fantasma. */
export function SessionMap({
  route,
  distance,
  ghostDistance,
  zoom,
  layer = 'dark',
  className,
}: {
  route: RouteData;
  distance: number;
  ghostDistance?: number | null;
  zoom: number;
  layer?: SessionMapLayer;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const riderRef = useRef<L.CircleMarker | null>(null);
  const ghostRef = useRef<L.CircleMarker | null>(null);
  const [follow, setFollow] = useState(true);
  const followRef = useRef(true);
  const lastPanRef = useRef(0);

  useEffect(() => {
    followRef.current = follow;
  }, [follow]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, { zoomControl: true, attributionControl: true }).setView(
      [route.points[0]?.lat ?? 0, route.points[0]?.lng ?? 0],
      zoom,
    );
    const latlngs = route.points.map(p => [p.lat, p.lng] as L.LatLngTuple);
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: '#22d3ee', weight: 3, opacity: 0.85 }).addTo(map);
      map.fitBounds(L.latLngBounds(latlngs), { padding: [26, 26] });
    }
    // Los marcadores de Leaflet no son enfocables por defecto: se exponen al
    // teclado y al lector de pantalla con un nombre claro.
    const focusable = (marker: L.CircleMarker, label: string) => {
      const el = marker.getElement();
      if (!el) return;
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'img');
      el.setAttribute('aria-label', label);
    };
    const startMarker = L.circleMarker(latlngs[0] ?? [0, 0], {
      radius: 5,
      color: '#94a3b8',
      fillColor: '#0b0f16',
      fillOpacity: 1,
      weight: 2,
    })
      .bindTooltip('Salida')
      .addTo(map);
    focusable(startMarker, 'Punto de salida de la ruta');
    riderRef.current = L.circleMarker(latlngs[0] ?? [0, 0], {
      radius: 7,
      color: '#f8fafc',
      fillColor: '#22d3ee',
      fillOpacity: 1,
      weight: 2,
    })
      .bindTooltip('Tú')
      .addTo(map);
    focusable(riderRef.current, 'Tu posición en la ruta');
    ghostRef.current = L.circleMarker(latlngs[0] ?? [0, 0], {
      radius: 6,
      color: '#c084fc',
      fillColor: '#a855f7',
      fillOpacity: 0.35,
      weight: 2,
      dashArray: '3 3',
    })
      .bindTooltip('Fantasma')
      .addTo(map);
    focusable(ghostRef.current, 'Posición del fantasma');
    map.on('dragstart', () => {
      setFollow(false);
      followRef.current = false;
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      riderRef.current = null;
      ghostRef.current = null;
    };
    // La ruta identifica el mapa: se reconstruye sólo si cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.id]);

  // Capa de teselas intercambiable sin recrear el mapa.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cfg = tileConfigFor(layer);
    const tiles = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      subdomains: cfg.subdomains,
      className: cfg.className,
      maxZoom: 20,
    }).addTo(map);
    return () => {
      // Se retira en diferido: quitar teselas en mitad de una animación de
      // zoom/desplazamiento hacía que Leaflet lanzara un error interno.
      window.setTimeout(() => {
        try {
          map.removeLayer(tiles);
        } catch {
          /* el mapa ya se destruyó */
        }
      }, 1000);
    };
  }, [layer, route.id]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const pos = positionAtDistance(route, distance);
    const latlng: L.LatLngTuple = [pos.lat, pos.lng];
    riderRef.current?.setLatLng(latlng);
    if (ghostDistance !== undefined && ghostDistance !== null) {
      const ghostPos = positionAtDistance(route, ghostDistance);
      ghostRef.current?.setLatLng([ghostPos.lat, ghostPos.lng]);
      ghostRef.current?.setStyle({ opacity: 1 });
    } else {
      ghostRef.current?.setStyle({ opacity: 0 });
    }
    if (followRef.current) {
      const now = Date.now();
      if (now - lastPanRef.current > 1000) {
        lastPanRef.current = now;
        map.panTo(latlng, { animate: true, duration: 0.5 });
      }
    }
  }, [distance, ghostDistance, route]);

  useEffect(() => {
    mapRef.current?.setZoom(zoom);
  }, [zoom]);

  return (
    <div className={cn('relative h-full w-full', className)}>
      <div ref={containerRef} className="h-full w-full" />
      {!follow ? (
        <button
          onClick={() => setFollow(true)}
          className="absolute right-3 top-3 z-[500] flex items-center gap-1.5 rounded-full border border-cockpit-600 bg-cockpit-900/90 px-3 py-1.5 text-[0.6875rem] text-slate-200 shadow-cockpit backdrop-blur hover:border-accent/50"
        >
          <Crosshair size={13} /> Centrar en mí
        </button>
      ) : null}
    </div>
  );
}
