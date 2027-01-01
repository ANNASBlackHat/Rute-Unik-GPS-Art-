import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import {
  MapView as RawMapView,
  Camera as RawCamera,
  ShapeSource as RawShapeSource,
  LineLayer,
  CircleLayer,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import {
  Layers,
  LocateFixed,
  Maximize2,
  ChevronLeft,
  ChevronRight,
  Route as RouteIcon,
} from 'lucide-react-native';
import { MobileRouteItem, formatDistanceKm } from '../services/routeService';
import { MOBILE_MAP_STYLES, MobileMapStyleKey } from '../services/mapStyles';
import { useTheme } from '../services/themeContext';
import { RouteShapePreview } from './RouteShapePreview';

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

// Cast MapLibre JSX wrappers to avoid React 18 vs monorepo-hoisted React 19 @types/react JSX mismatch
const MapView = RawMapView as unknown as React.ComponentType<any>;
const Camera = RawCamera as unknown as React.ComponentType<any>;
const ShapeSource = RawShapeSource as unknown as React.ComponentType<any>;

export interface DirectoryMapViewProps {
  routes: MobileRouteItem[];
  onSelectRoute: (routeId: string) => void;
}

function getBounds(coords: [number, number][]): {
  ne: [number, number];
  sw: [number, number];
} | null {
  if (coords.length === 0) return null;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const [lon, lat] of coords) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  // Pad single-point bounds slightly so fitBounds doesn't zoom in too tight
  if (maxLon - minLon < 0.01) {
    minLon -= 0.01;
    maxLon += 0.01;
  }
  if (maxLat - minLat < 0.01) {
    minLat -= 0.01;
    maxLat += 0.01;
  }

  return {
    ne: [maxLon, maxLat],
    sw: [minLon, minLat],
  };
}

export function DirectoryMapView({
  routes,
  onSelectRoute,
}: DirectoryMapViewProps) {
  const { theme } = useTheme();
  const cameraRef = useRef<CameraRef | null>(null);
  const [mapStyleKey, setMapStyleKey] = useState<MobileMapStyleKey>('streets');
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(
    null
  );

  const mappableRoutes = useMemo(
    () => routes.filter((r) => Array.isArray(r.startCoord) && r.startCoord.length === 2),
    [routes]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => mappableRoutes[0]?.id ?? null
  );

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

  const selectedIndex = useMemo(
    () => mappableRoutes.findIndex((r) => r.id === selectedId),
    [mappableRoutes, selectedId]
  );
  const selectedRoute =
    selectedIndex >= 0 ? mappableRoutes[selectedIndex] : null;

  const allBounds = useMemo(() => {
    const coords = mappableRoutes
      .map((r) => r.startCoord!)
      .filter(Boolean);
    return getBounds(coords);
  }, [mappableRoutes]);

  // Fit all filtered route pins whenever map is ready or filter results change
  useEffect(() => {
    if (!isMapReady || !allBounds) return;
    const timer = setTimeout(() => {
      cameraRef.current?.fitBounds(
        allBounds.ne,
        allBounds.sw,
        [48, 42, 165, 42],
        450
      );
    }, 60);
    return () => clearTimeout(timer);
  }, [isMapReady, allBounds]);

  // GeoJSON for all route start pins
  const pinsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    return {
      type: 'FeatureCollection',
      features: mappableRoutes.map((r, idx) => ({
        type: 'Feature',
        properties: {
          id: r.id,
          name: r.name,
          selected: r.id === selectedId ? 1 : 0,
          color: showAllRoutes
            ? ROUTE_PALETTE[idx % ROUTE_PALETTE.length]
            : '#10B981',
        },
        geometry: {
          type: 'Point',
          coordinates: r.startCoord!,
        },
      })),
    };
  }, [mappableRoutes, selectedId, showAllRoutes]);

  // GeoJSON for selected route (or all routes when Show All is active)
  const selectedPolylineGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [];

    if (showAllRoutes) {
      mappableRoutes.forEach((r, idx) => {
        if (r.id === selectedId) return;
        if (!r.previewCoords || r.previewCoords.length < 2) return;
        features.push({
          type: 'Feature',
          properties: {
            color: ROUTE_PALETTE[idx % ROUTE_PALETTE.length],
            selected: 0,
          },
          geometry: {
            type: 'LineString',
            coordinates: r.previewCoords,
          },
        });
      });

      const selIdx = mappableRoutes.findIndex((r) => r.id === selectedId);
      if (
        selIdx >= 0 &&
        mappableRoutes[selIdx].previewCoords &&
        mappableRoutes[selIdx].previewCoords!.length >= 2
      ) {
        features.push({
          type: 'Feature',
          properties: {
            color: ROUTE_PALETTE[selIdx % ROUTE_PALETTE.length],
            selected: 1,
          },
          geometry: {
            type: 'LineString',
            coordinates: mappableRoutes[selIdx].previewCoords!,
          },
        });
      }
    } else if (
      selectedRoute?.previewCoords &&
      selectedRoute.previewCoords.length >= 2
    ) {
      features.push({
        type: 'Feature',
        properties: { color: '#FC4C02', selected: 1 },
        geometry: {
          type: 'LineString',
          coordinates: selectedRoute.previewCoords,
        },
      });
    }

    return { type: 'FeatureCollection', features };
  }, [selectedRoute, selectedId, mappableRoutes, showAllRoutes]);

  const userGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!userLocation) return { type: 'FeatureCollection', features: [] };
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'Point', coordinates: userLocation },
        },
      ],
    };
  }, [userLocation]);

  const focusOnRoute = useCallback((route: MobileRouteItem) => {
    setSelectedId(route.id);
    if (route.previewCoords && route.previewCoords.length >= 2) {
      const b = getBounds(route.previewCoords);
      if (b) {
        cameraRef.current?.fitBounds(b.ne, b.sw, [48, 48, 170, 48], 450);
        return;
      }
    }
    if (route.startCoord) {
      cameraRef.current?.setCamera({
        centerCoordinate: route.startCoord,
        zoomLevel: 14,
        animationDuration: 450,
        animationMode: 'flyTo',
      });
    }
  }, []);

  const handlePinPress = useCallback(
    (event: { features?: GeoJSON.Feature[] }) => {
      const tappedId = event?.features?.[0]?.properties?.id as
        | string
        | undefined;
      if (!tappedId) return;
      const found = mappableRoutes.find((r) => r.id === tappedId);
      if (found) {
        focusOnRoute(found);
      }
    },
    [mappableRoutes, focusOnRoute]
  );

  const handleCycleRoute = useCallback(
    (dir: -1 | 1) => {
      if (mappableRoutes.length === 0) return;
      const nextIdx =
        (selectedIndex + dir + mappableRoutes.length) % mappableRoutes.length;
      focusOnRoute(mappableRoutes[nextIdx]);
    },
    [mappableRoutes, selectedIndex, focusOnRoute]
  );

  const handleFitAll = useCallback(() => {
    if (!allBounds) return;
    cameraRef.current?.fitBounds(
      allBounds.ne,
      allBounds.sw,
      [48, 42, 165, 42],
      450
    );
  }, [allBounds]);

  const handleLocateMe = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coord: [number, number] = [
        pos.coords.longitude,
        pos.coords.latitude,
      ];
      setUserLocation(coord);
      cameraRef.current?.setCamera({
        centerCoordinate: coord,
        zoomLevel: 13.5,
        animationDuration: 550,
        animationMode: 'flyTo',
      });
    } catch {}
  }, []);

  if (mappableRoutes.length === 0) {
    return (
      <View
        style={[styles.emptyContainer, { backgroundColor: theme.chalkSubtle }]}
      >
        <Text style={[styles.emptyText, { color: theme.inkMuted }]}>
          Tidak ada rute dengan koordinat peta untuk filter ini.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        mapStyle={MOBILE_MAP_STYLES[mapStyleKey]}
        logoEnabled={false}
        attributionEnabled={true}
        attributionPosition={{ top: 10, left: 10 }}
        compassEnabled={false}
        scrollEnabled={true}
        zoomEnabled={true}
        rotateEnabled={true}
        pitchEnabled={false}
        onDidFinishLoadingMap={() => setIsMapReady(true)}
      >
        <Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: mappableRoutes[0].startCoord,
            zoomLevel: 12,
          }}
        />

        {/* Selected Route / All Routes Preview Polylines */}
        <ShapeSource
          id="dir-selected-line-source"
          shape={selectedPolylineGeoJson}
        >
          <LineLayer
            id="dir-selected-line-casing"
            style={{
              lineColor: '#FFFFFF',
              lineWidth: ['case', ['==', ['get', 'selected'], 1], 6.5, 4.5],
              lineOpacity: ['case', ['==', ['get', 'selected'], 1], 0.9, 0.6],
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <LineLayer
            id="dir-selected-line"
            style={{
              lineColor: ['coalesce', ['get', 'color'], '#FC4C02'],
              lineWidth: ['case', ['==', ['get', 'selected'], 1], 4.2, 2.5],
              lineOpacity: ['case', ['==', ['get', 'selected'], 1], 1, 0.68],
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </ShapeSource>

        {/* All Route Start Pins */}
        <ShapeSource
          id="dir-pins-source"
          shape={pinsGeoJson}
          onPress={handlePinPress}
        >
          <CircleLayer
            id="dir-pins-unselected"
            filter={['==', ['get', 'selected'], 0]}
            style={{
              circleRadius: 9,
              circleColor: ['coalesce', ['get', 'color'], '#10B981'],
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
          <CircleLayer
            id="dir-pins-selected-halo"
            filter={['==', ['get', 'selected'], 1]}
            style={{
              circleRadius: 18,
              circleColor: showAllRoutes
                ? ['coalesce', ['get', 'color'], '#FC4C02']
                : '#FC4C02',
              circleOpacity: 0.28,
            }}
          />
          <CircleLayer
            id="dir-pins-selected"
            filter={['==', ['get', 'selected'], 1]}
            style={{
              circleRadius: 11,
              circleColor: showAllRoutes
                ? ['coalesce', ['get', 'color'], '#FC4C02']
                : '#FC4C02',
              circleStrokeWidth: 3,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>

        {/* User Location */}
        <ShapeSource id="dir-user-source" shape={userGeoJson}>
          <CircleLayer
            id="dir-user-halo"
            style={{
              circleRadius: 14,
              circleColor: '#0EA5E9',
              circleOpacity: 0.28,
            }}
          />
          <CircleLayer
            id="dir-user-dot"
            style={{
              circleRadius: 7,
              circleColor: '#0284C7',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>
      </MapView>

      {/* Top-Right Map Controls */}
      <View style={styles.topControls} pointerEvents="box-none">
        <TouchableOpacity
          style={[
            styles.controlPillBtn,
            {
              backgroundColor: showAllRoutes ? '#FC4C02' : theme.chalk,
              borderColor: showAllRoutes ? '#FC4C02' : theme.cardBorder,
            },
          ]}
          onPress={() => setShowAllRoutes((prev) => !prev)}
          activeOpacity={0.85}
        >
          <RouteIcon size={15} color={showAllRoutes ? '#FFFFFF' : theme.ink} />
          <Text
            style={[
              styles.controlPillText,
              { color: showAllRoutes ? '#FFFFFF' : theme.ink },
            ]}
          >
            {showAllRoutes ? 'Semua: ON' : 'Semua Jalur'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlBtn,
            { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
          ]}
          onPress={() =>
            setMapStyleKey((k) => (k === 'streets' ? 'satellite' : 'streets'))
          }
          activeOpacity={0.85}
        >
          <Layers size={16} color={theme.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlBtn,
            { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
          ]}
          onPress={handleFitAll}
          activeOpacity={0.85}
        >
          <Maximize2 size={16} color={theme.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlBtn,
            {
              backgroundColor: userLocation ? '#0284C7' : theme.chalk,
              borderColor: userLocation ? '#0284C7' : theme.cardBorder,
            },
          ]}
          onPress={handleLocateMe}
          activeOpacity={0.85}
        >
          <LocateFixed size={16} color={userLocation ? '#FFFFFF' : theme.ink} />
        </TouchableOpacity>
      </View>

      {/* Bottom Floating Selected Route Preview Card (Hotel-app style) */}
      {selectedRoute && (
        <View style={styles.bottomCardWrap} pointerEvents="box-none">
          <View
            style={[
              styles.bottomCard,
              { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
            ]}
          >
            <View style={styles.previewThumb}>
              <RouteShapePreview
                svgXml={selectedRoute.thumbnailSvg}
                strokeColor={theme.routeStroke}
                strokeWidth={3.2}
                size={68}
                showEndpoints={true}
              />
            </View>

            <View style={styles.cardInfo}>
              <Text
                style={[styles.cardTitle, { color: theme.ink }]}
                numberOfLines={1}
              >
                {selectedRoute.name}
              </Text>
              <Text style={[styles.cardMeta, { color: theme.inkMuted }]}>
                📍 {selectedRoute.city} •{' '}
                {formatDistanceKm(selectedRoute.distanceMeters)}
              </Text>

              <View style={styles.cardActions}>
                <TouchableOpacity
                  style={[
                    styles.detailBtn,
                    { backgroundColor: theme.primaryButtonBg },
                  ]}
                  onPress={() => onSelectRoute(selectedRoute.id)}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.detailBtnText,
                      { color: theme.primaryButtonText },
                    ]}
                  >
                    Lihat Detail →
                  </Text>
                </TouchableOpacity>

                {mappableRoutes.length > 1 && (
                  <View style={styles.cycleBtns}>
                    <TouchableOpacity
                      style={[
                        styles.cycleBtn,
                        {
                          backgroundColor: theme.paper,
                          borderColor: theme.cardBorder,
                        },
                      ]}
                      onPress={() => handleCycleRoute(-1)}
                    >
                      <ChevronLeft size={16} color={theme.ink} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.cycleBtn,
                        {
                          backgroundColor: theme.paper,
                          borderColor: theme.cardBorder,
                        },
                      ]}
                      onPress={() => handleCycleRoute(1)}
                    >
                      <ChevronRight size={16} color={theme.ink} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
  },
  topControls: {
    position: 'absolute',
    top: 12,
    right: 12,
    gap: 8,
    alignItems: 'flex-end',
  },
  controlPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  controlPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  bottomCardWrap: {
    position: 'absolute',
    bottom: 14,
    left: 12,
    right: 12,
  },
  bottomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  previewThumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  cardMeta: {
    fontSize: 12,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 8,
  },
  detailBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  detailBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  cycleBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  cycleBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
