'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Layers, MapPin, ArrowRight, Route as RouteIcon } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { MAP_STYLES, MapStyleKey } from '@/lib/map-style';
import { ensureMaplibreWorker } from '@/lib/maplibre-worker';
import { RouteItem } from './RouteCard';
import { Badge } from '@/components/ui/Badge';

const ROUTE_PALETTE = [
  '#E8562C',
  '#2563EB',
  '#10B981',
  '#9333EA',
  '#D97706',
  '#DB2777',
  '#0D9488',
  '#4F46E5',
];

interface DirectoryMapViewProps {
  routes: RouteItem[];
}

export function DirectoryMapView({ routes }: DirectoryMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const mappableRoutes = useMemo(
    () => routes.filter((r) => Array.isArray(r.start_coord) && r.start_coord.length === 2),
    [routes]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => mappableRoutes[0]?.id ?? null
  );
  const [styleKey, setStyleKey] = useState<MapStyleKey>('streets');
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  // Keep selectedId valid when filters change
  useEffect(() => {
    if (mappableRoutes.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !mappableRoutes.some((r) => r.id === selectedId)) {
      setSelectedId(mappableRoutes[0].id);
    }
  }, [mappableRoutes, selectedId]);

  const selectedRoute = useMemo(
    () => mappableRoutes.find((r) => r.id === selectedId) ?? null,
    [mappableRoutes, selectedId]
  );

  // Initialize MapLibre instance
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    ensureMaplibreWorker();

    const firstCoord = mappableRoutes[0]?.start_coord ?? [110.3775, -7.7714];
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLES.streets,
      center: firstCoord,
      zoom: 12,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.on('load', () => setMapReady(true));
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Switch Streets / Satellite basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(MAP_STYLES[styleKey]);
  }, [styleKey]);

  // Fit bounds when filtered routes change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mappableRoutes.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const r of mappableRoutes) {
      if (r.start_coord) bounds.extend(r.start_coord);
    }
    map.fitBounds(bounds, { padding: 60, maxZoom: 14, duration: 500 });
  }, [mappableRoutes]);

  // Render clickable markers for all filtered routes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    for (let i = 0; i < mappableRoutes.length; i++) {
      const r = mappableRoutes[i];
      if (!r.start_coord) continue;
      const isSelected = r.id === selectedId;
      const routeColor = ROUTE_PALETTE[i % ROUTE_PALETTE.length];

      const el = document.createElement('button');
      el.type = 'button';
      el.title = `${r.name} (${(r.distance_m / 1000).toFixed(1)} km)`;
      el.style.cssText = `
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: ${isSelected ? '5px 10px' : '4px 8px'};
        border-radius: 999px;
        border: 2px solid #ffffff;
        background: ${showAllRoutes ? routeColor : isSelected ? '#E8562C' : '#1F2A1E'};
        color: #F7F5EF;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 2px 6px rgba(0,0,0,0.28);
        transform: scale(${isSelected ? 1.12 : 1});
        z-index: ${isSelected ? 20 : 10};
        opacity: ${showAllRoutes && !isSelected ? 0.85 : 1};
        transition: transform 0.15s ease, background 0.15s ease;
      `;
      el.textContent = `${(r.distance_m / 1000).toFixed(1)} km`;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setSelectedId(r.id);
        if (r.preview_coords && r.preview_coords.length >= 2) {
          const b = new maplibregl.LngLatBounds();
          for (const c of r.preview_coords) b.extend(c);
          map.fitBounds(b, { padding: 64, maxZoom: 15, duration: 450 });
        } else if (r.start_coord) {
          map.flyTo({ center: r.start_coord, zoom: 14, duration: 450 });
        }
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat(r.start_coord)
        .addTo(map);
      markersRef.current.push(marker);
    }
  }, [mappableRoutes, selectedId, showAllRoutes]);

  // Draw selected route (or all routes when Show All is active) on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const features: GeoJSON.Feature[] = [];
    if (showAllRoutes) {
      // Push unselected first, selected last so selected renders on top
      mappableRoutes.forEach((r, idx) => {
        if (r.id === selectedId) return;
        if (!r.preview_coords || r.preview_coords.length < 2) return;
        features.push({
          type: 'Feature',
          properties: {
            color: ROUTE_PALETTE[idx % ROUTE_PALETTE.length],
            selected: 0,
          },
          geometry: { type: 'LineString', coordinates: r.preview_coords },
        });
      });
      const selIdx = mappableRoutes.findIndex((r) => r.id === selectedId);
      if (
        selIdx >= 0 &&
        mappableRoutes[selIdx].preview_coords &&
        mappableRoutes[selIdx].preview_coords!.length >= 2
      ) {
        features.push({
          type: 'Feature',
          properties: {
            color: ROUTE_PALETTE[selIdx % ROUTE_PALETTE.length],
            selected: 1,
          },
          geometry: {
            type: 'LineString',
            coordinates: mappableRoutes[selIdx].preview_coords!,
          },
        });
      }
    } else if (
      selectedRoute?.preview_coords &&
      selectedRoute.preview_coords.length >= 2
    ) {
      features.push({
        type: 'Feature',
        properties: { color: '#E8562C', selected: 1 },
        geometry: {
          type: 'LineString',
          coordinates: selectedRoute.preview_coords,
        },
      });
    }

    const geojson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features,
    };

    const applyLayer = () => {
      const existing = map.getSource('directory-selected-route') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existing) {
        existing.setData(geojson);
      } else {
        map.addSource('directory-selected-route', {
          type: 'geojson',
          data: geojson,
        });
        map.addLayer({
          id: 'directory-selected-route-casing',
          type: 'line',
          source: 'directory-selected-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#ffffff',
            'line-width': ['case', ['==', ['get', 'selected'], 1], 6.5, 4.5],
            'line-opacity': ['case', ['==', ['get', 'selected'], 1], 0.9, 0.65],
          },
        });
        map.addLayer({
          id: 'directory-selected-route-line',
          type: 'line',
          source: 'directory-selected-route',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': ['coalesce', ['get', 'color'], '#E8562C'],
            'line-width': ['case', ['==', ['get', 'selected'], 1], 4, 2.5],
            'line-opacity': ['case', ['==', ['get', 'selected'], 1], 1, 0.68],
          },
        });
      }
    };

    if (map.isStyleLoaded()) {
      applyLayer();
    } else {
      map.once('styledata', applyLayer);
    }
  }, [selectedRoute, selectedId, mappableRoutes, showAllRoutes, mapReady, styleKey]);

  if (mappableRoutes.length === 0) {
    return (
      <div className="paper-card p-12 text-center bg-chalk rounded-[8px] border border-contour-tan">
        <p className="font-body text-sm text-ink/70">
          No routes with map coordinates match the current filters.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 items-stretch">
      {/* Left Route Picker List (Desktop Split View) */}
      <div className="hidden lg:flex flex-col gap-2 max-h-[560px] overflow-y-auto pr-1">
        {mappableRoutes.map((r) => {
          const isSelected = r.id === selectedId;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setSelectedId(r.id);
                const map = mapRef.current;
                if (map && r.preview_coords && r.preview_coords.length >= 2) {
                  const b = new maplibregl.LngLatBounds();
                  for (const c of r.preview_coords) b.extend(c);
                  map.fitBounds(b, { padding: 64, maxZoom: 15, duration: 450 });
                } else if (map && r.start_coord) {
                  map.flyTo({ center: r.start_coord, zoom: 14, duration: 450 });
                }
              }}
              className={`text-left p-3 rounded-[8px] border transition-colors cursor-pointer flex items-center gap-3 ${
                isSelected
                  ? 'bg-chalk border-trail-orange ring-1 ring-trail-orange'
                  : 'bg-chalk/80 border-contour-tan hover:border-ink'
              }`}
            >
              <div
                className="w-14 h-14 shrink-0 rounded-[6px] bg-paper border border-contour-tan/60 p-1.5 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: r.thumbnail_svg }}
              />
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-ink truncate">
                  {r.name}
                </p>
                <p className="font-data text-xs text-ink/65 truncate">
                  {r.city_name || 'Indonesia'} • {(r.distance_m / 1000).toFixed(1)} km
                </p>
                <div className="mt-1">
                  <Badge variant={r.status === 'official' ? 'official' : 'community'}>
                    {r.status}
                  </Badge>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Map + Floating Preview Card */}
      <div className="relative h-[500px] lg:h-[560px] rounded-[8px] overflow-hidden border border-contour-tan bg-paper">
        <div ref={containerRef} className="w-full h-full" />

        {/* Top-Left Map Controls: Basemap Style + Show All Routes */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setStyleKey((prev) => (prev === 'streets' ? 'satellite' : 'streets'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-chalk/95 border border-contour-tan text-ink text-xs font-data font-semibold shadow-sm hover:border-ink cursor-pointer"
          >
            <Layers size={14} />
            <span>{styleKey === 'streets' ? 'Satellite' : 'Streets'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAllRoutes((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-xs font-data font-semibold shadow-sm cursor-pointer transition-colors ${
              showAllRoutes
                ? 'bg-trail-orange border-trail-orange text-chalk'
                : 'bg-chalk/95 border-contour-tan text-ink hover:border-ink'
            }`}
          >
            <RouteIcon size={14} />
            <span>{showAllRoutes ? 'All Routes: ON' : 'Show All'}</span>
          </button>
        </div>

        {/* Floating Selected Route Card */}
        {selectedRoute && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[340px] z-10 bg-chalk/95 backdrop-blur-sm border border-contour-tan rounded-[8px] p-3 shadow-md flex items-center gap-3">
            <div
              className="w-16 h-16 shrink-0 rounded-[6px] bg-paper border border-contour-tan/60 p-1.5 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: selectedRoute.thumbnail_svg }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-data text-ink/65">
                <MapPin size={11} />
                <span className="truncate">{selectedRoute.city_name || 'Indonesia'}</span>
                <span>•</span>
                <span className="font-bold text-ink">
                  {(selectedRoute.distance_m / 1000).toFixed(1)} km
                </span>
              </div>
              <p className="font-display text-sm font-bold text-ink truncate mt-0.5">
                {selectedRoute.name}
              </p>
              <Link
                href={`/routes/${selectedRoute.id}`}
                className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-trail-orange text-chalk text-xs font-display font-bold hover:opacity-90 transition-opacity"
              >
                <span>View Route</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
