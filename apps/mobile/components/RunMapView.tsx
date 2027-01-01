import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import {
  MapView as RawMapView,
  Camera as RawCamera,
  ShapeSource as RawShapeSource,
  LineLayer,
  CircleLayer,
  type CameraRef,
  type RegionPayload,
} from '@maplibre/maplibre-react-native';

// Cast MapLibre JSX wrappers to avoid React 18 vs monorepo-hoisted React 19 @types/react JSX mismatch
const MapView = RawMapView as unknown as React.ComponentType<any>;
const Camera = RawCamera as unknown as React.ComponentType<any>;
const ShapeSource = RawShapeSource as unknown as React.ComponentType<any>;
import { LocateFixed, Layers, Maximize2 } from 'lucide-react-native';
import { MOBILE_MAP_STYLES, MobileMapStyleKey } from '../services/mapStyles';
import { useTheme } from '../services/themeContext';

export interface RunMapViewProps {
  routeCoords: [number, number][];
  recordedSegments: [number, number][][];
  runnerLocation: [number, number] | null;
  isOffRoute?: boolean;
  mapStyleKey?: MobileMapStyleKey;
  onToggleMapStyle?: () => void;
  topInsetOffset?: number;
  bottomInsetOffset?: number;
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

  return {
    ne: [maxLon, maxLat],
    sw: [minLon, minLat],
  };
}

export function RunMapView({
  routeCoords,
  recordedSegments,
  runnerLocation,
  isOffRoute = false,
  mapStyleKey = 'streets',
  onToggleMapStyle,
  topInsetOffset = 140,
  bottomInsetOffset = 180,
}: RunMapViewProps) {
  const { theme } = useTheme();
  const cameraRef = useRef<CameraRef | null>(null);
  const [isFollowing, setIsFollowing] = useState(true);
  const [isMapReady, setIsMapReady] = useState(false);

  const initialCenter = useMemo<[number, number]>(() => {
    if (runnerLocation) return runnerLocation;
    if (routeCoords.length > 0) return routeCoords[0];
    return [110.3775, -7.7714]; // Fallback: Yogyakarta
  }, []); // Intentionally computed once for initial camera mount

  // Follow runner location smoothly once map is ready and when location updates
  useEffect(() => {
    if (!isMapReady || !isFollowing) return;
    const target = runnerLocation ?? routeCoords[0];
    if (!target) return;
    cameraRef.current?.setCamera({
      centerCoordinate: target,
      zoomLevel: 16.5,
      animationDuration: 500,
      animationMode: 'easeTo',
    });
  }, [isMapReady, isFollowing, runnerLocation, routeCoords]);

  const handleRegionWillChange = useCallback(
    (event: GeoJSON.Feature<GeoJSON.Point, RegionPayload>) => {
      if (event?.properties?.isUserInteraction) {
        setIsFollowing(false);
      }
    },
    []
  );

  const handleRecenter = useCallback(() => {
    setIsFollowing(true);
    const target = runnerLocation ?? routeCoords[0];
    if (target) {
      cameraRef.current?.setCamera({
        centerCoordinate: target,
        zoomLevel: 16.5,
        animationDuration: 500,
        animationMode: 'flyTo',
      });
    }
  }, [runnerLocation, routeCoords]);

  const handleFitRoute = useCallback(() => {
    const flatRecorded = recordedSegments.flat();
    const allCoords =
      flatRecorded.length > 0
        ? [...routeCoords, ...flatRecorded]
        : routeCoords;
    const bounds = getBounds(allCoords);
    if (!bounds) return;

    setIsFollowing(false);
    cameraRef.current?.fitBounds(bounds.ne, bounds.sw, [
      topInsetOffset,
      40,
      bottomInsetOffset,
      40,
    ], 500);
  }, [routeCoords, recordedSegments, topInsetOffset, bottomInsetOffset]);

  // Line 1: Target GPS-art route GeoJSON
  const targetRouteGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (routeCoords.length < 2) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { kind: 'target' },
          geometry: {
            type: 'LineString',
            coordinates: routeCoords,
          },
        },
      ],
    };
  }, [routeCoords]);

  // Line 2: Runner's actual recorded movement GeoJSON (split across pauses)
  const recordedRouteGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const validSegments = recordedSegments.filter((seg) => seg.length >= 2);
    if (validSegments.length === 0) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: validSegments.map((seg, idx) => ({
        type: 'Feature',
        properties: { kind: 'recorded', segment: idx },
        geometry: {
          type: 'LineString',
          coordinates: seg,
        },
      })),
    };
  }, [recordedSegments]);

  // Start & Finish endpoints
  const endpointsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [];
    if (routeCoords.length >= 1) {
      features.push({
        type: 'Feature',
        properties: { role: 'start' },
        geometry: { type: 'Point', coordinates: routeCoords[0] },
      });
    }
    if (routeCoords.length >= 2) {
      features.push({
        type: 'Feature',
        properties: { role: 'finish' },
        geometry: {
          type: 'Point',
          coordinates: routeCoords[routeCoords.length - 1],
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [routeCoords]);

  // Live runner position puck
  const runnerGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!runnerLocation) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { offRoute: isOffRoute },
          geometry: { type: 'Point', coordinates: runnerLocation },
        },
      ],
    };
  }, [runnerLocation, isOffRoute]);

  const mapStyle = MOBILE_MAP_STYLES[mapStyleKey];

  return (
    <View style={styles.container}>
      <MapView
        style={styles.map}
        mapStyle={mapStyle}
        logoEnabled={false}
        attributionEnabled={true}
        attributionPosition={{ bottom: bottomInsetOffset + 8, left: 10 }}
        compassEnabled={true}
        compassViewPosition={1}
        compassViewMargins={{ x: 14, y: topInsetOffset + 8 }}
        scrollEnabled={true}
        zoomEnabled={true}
        rotateEnabled={true}
        pitchEnabled={true}
        onRegionWillChange={handleRegionWillChange}
        onDidFinishLoadingMap={() => setIsMapReady(true)}
      >
        <Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: initialCenter,
            zoomLevel: 16.5,
          }}
        />

        {/* Line 1: Target GPS-art route (guide line) */}
        <ShapeSource id="target-route-source" shape={targetRouteGeoJson}>
          <LineLayer
            id="target-route-casing"
            style={{
              lineColor: '#FFFFFF',
              lineWidth: 7,
              lineOpacity: 0.75,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <LineLayer
            id="target-route-line"
            style={{
              lineColor: mapStyleKey === 'satellite' ? '#60A5FA' : '#2563EB',
              lineWidth: 4.5,
              lineOpacity: 0.85,
              lineDasharray: [2, 1.4],
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </ShapeSource>

        {/* Line 2: Runner's actual recorded GPS breadcrumbs */}
        <ShapeSource id="recorded-route-source" shape={recordedRouteGeoJson}>
          <LineLayer
            id="recorded-route-casing"
            style={{
              lineColor: '#FFFFFF',
              lineWidth: 8.5,
              lineOpacity: 0.92,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <LineLayer
            id="recorded-route-line"
            style={{
              lineColor: '#FC4C02',
              lineWidth: 5.2,
              lineOpacity: 1,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </ShapeSource>

        {/* Start & Finish markers */}
        <ShapeSource id="route-endpoints-source" shape={endpointsGeoJson}>
          <CircleLayer
            id="route-start-marker"
            filter={['==', ['get', 'role'], 'start']}
            style={{
              circleRadius: 7,
              circleColor: '#10B981',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
          <CircleLayer
            id="route-finish-marker"
            filter={['==', ['get', 'role'], 'finish']}
            style={{
              circleRadius: 7,
              circleColor: '#EF4444',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>

        {/* Live Runner Position Marker */}
        <ShapeSource id="runner-position-source" shape={runnerGeoJson}>
          <CircleLayer
            id="runner-position-halo"
            style={{
              circleRadius: isOffRoute ? 18 : 14,
              circleColor: isOffRoute ? '#EF4444' : '#0EA5E9',
              circleOpacity: 0.28,
            }}
          />
          <CircleLayer
            id="runner-position-dot"
            style={{
              circleRadius: 7.5,
              circleColor: isOffRoute ? '#DC2626' : '#0284C7',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>
      </MapView>

      {/* Map Floating Action Controls (Right Side) */}
      <View
        style={[styles.mapControls, { bottom: bottomInsetOffset + 14 }]}
        pointerEvents="box-none"
      >
        {onToggleMapStyle && (
          <TouchableOpacity
            style={[
              styles.mapControlBtn,
              {
                backgroundColor: theme.chalk,
                borderColor: theme.cardBorder,
              },
            ]}
            onPress={onToggleMapStyle}
            activeOpacity={0.85}
          >
            <Layers size={18} color={theme.ink} />
            <Text style={[styles.mapControlLabel, { color: theme.ink }]}>
              {mapStyleKey === 'streets' ? 'Satelit' : 'Peta'}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.mapControlBtn,
            {
              backgroundColor: theme.chalk,
              borderColor: theme.cardBorder,
            },
          ]}
          onPress={handleFitRoute}
          activeOpacity={0.85}
        >
          <Maximize2 size={18} color={theme.ink} />
          <Text style={[styles.mapControlLabel, { color: theme.ink }]}>
            Rute
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.mapControlBtn,
            {
              backgroundColor: isFollowing ? '#0284C7' : theme.chalk,
              borderColor: isFollowing ? '#0284C7' : theme.cardBorder,
            },
          ]}
          onPress={handleRecenter}
          activeOpacity={0.85}
        >
          <LocateFixed size={18} color={isFollowing ? '#FFFFFF' : theme.ink} />
          <Text
            style={[
              styles.mapControlLabel,
              { color: isFollowing ? '#FFFFFF' : theme.ink },
            ]}
          >
            {isFollowing ? 'Ikuti' : 'Pusatkan'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
  },
  map: {
    flex: 1,
  },
  mapControls: {
    position: 'absolute',
    right: 14,
    gap: 8,
    alignItems: 'flex-end',
  },
  mapControlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 4,
  },
  mapControlLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
});
