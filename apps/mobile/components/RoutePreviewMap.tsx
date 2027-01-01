import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import {
  MapView as RawMapView,
  Camera as RawCamera,
  ShapeSource as RawShapeSource,
  LineLayer,
  CircleLayer,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import { Layers, Maximize2, LocateFixed, Expand } from 'lucide-react-native';
import { MOBILE_MAP_STYLES, MobileMapStyleKey } from '../services/mapStyles';
import { useTheme } from '../services/themeContext';

// Cast MapLibre JSX wrappers to avoid React 18 vs monorepo-hoisted React 19 @types/react JSX mismatch
const MapView = RawMapView as unknown as React.ComponentType<any>;
const Camera = RawCamera as unknown as React.ComponentType<any>;
const ShapeSource = RawShapeSource as unknown as React.ComponentType<any>;

export interface RoutePreviewMapProps {
  coordinates: [number, number][];
  height?: number;
  mapStyleKey?: MobileMapStyleKey;
  onToggleMapStyle?: () => void;
  onExpandFullscreen?: () => void;
  showFullscreenButton?: boolean;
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

/**
 * Builds a small GeoJSON arrowhead near the start of the route so runners
 * immediately see which direction the route heads out first.
 */
function buildStartDirectionArrow(
  coords: [number, number][]
): GeoJSON.FeatureCollection {
  if (coords.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }

  const start = coords[0];
  // Pick a point a few indices ahead so tiny GPS jitter doesn't skew the arrow
  const targetIdx = Math.min(coords.length - 1, 4);
  const next = coords[targetIdx];
  const dx = next[0] - start[0];
  const dy = next[1] - start[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-7) {
    return { type: 'FeatureCollection', features: [] };
  }

  const ux = dx / len;
  const uy = dy / len;
  // Arrowhead size in degrees (~25m)
  const tipDist = Math.min(len * 0.65, 0.00035);
  const wingLen = tipDist * 0.45;

  const tip: [number, number] = [start[0] + ux * tipDist, start[1] + uy * tipDist];
  const angle = Math.atan2(uy, ux);
  const leftWing: [number, number] = [
    tip[0] - wingLen * Math.cos(angle - Math.PI / 6),
    tip[1] - wingLen * Math.sin(angle - Math.PI / 6),
  ];
  const rightWing: [number, number] = [
    tip[0] - wingLen * Math.cos(angle + Math.PI / 6),
    tip[1] - wingLen * Math.sin(angle + Math.PI / 6),
  ];

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [leftWing, tip, rightWing],
        },
      },
    ],
  };
}

export function RoutePreviewMap({
  coordinates,
  height = 280,
  mapStyleKey: externalStyleKey,
  onToggleMapStyle,
  onExpandFullscreen,
  showFullscreenButton = true,
}: RoutePreviewMapProps) {
  const { theme } = useTheme();
  const cameraRef = useRef<CameraRef | null>(null);
  const [internalStyleKey, setInternalStyleKey] =
    useState<MobileMapStyleKey>('streets');
  const [userLocation, setUserLocation] = useState<[number, number] | null>(
    null
  );
  const [locating, setLocating] = useState(false);
  const [isMapReady, setIsMapReady] = useState(false);

  const activeStyleKey = externalStyleKey ?? internalStyleKey;
  const handleToggleStyle = useCallback(() => {
    if (onToggleMapStyle) {
      onToggleMapStyle();
    } else {
      setInternalStyleKey((prev) =>
        prev === 'streets' ? 'satellite' : 'streets'
      );
    }
  }, [onToggleMapStyle]);

  const bounds = useMemo(() => getBounds(coordinates), [coordinates]);

  // Fit camera to route bounds once map is ready and whenever route coordinates load/change
  useEffect(() => {
    if (!isMapReady || !bounds) return;
    const timer = setTimeout(() => {
      cameraRef.current?.fitBounds(
        bounds.ne,
        bounds.sw,
        [42, 42, 42, 42],
        350
      );
    }, 50);
    return () => clearTimeout(timer);
  }, [isMapReady, bounds]);

  const routeGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (coordinates.length < 2) {
      return { type: 'FeatureCollection', features: [] };
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates },
        },
      ],
    };
  }, [coordinates]);

  const arrowGeoJson = useMemo(
    () => buildStartDirectionArrow(coordinates),
    [coordinates]
  );

  const endpointsGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    const features: GeoJSON.Feature[] = [];
    if (coordinates.length >= 1) {
      features.push({
        type: 'Feature',
        properties: { role: 'start' },
        geometry: { type: 'Point', coordinates: coordinates[0] },
      });
    }
    if (coordinates.length >= 2) {
      features.push({
        type: 'Feature',
        properties: { role: 'finish' },
        geometry: {
          type: 'Point',
          coordinates: coordinates[coordinates.length - 1],
        },
      });
    }
    return { type: 'FeatureCollection', features };
  }, [coordinates]);

  const userGeoJson = useMemo<GeoJSON.FeatureCollection>(() => {
    if (!userLocation) {
      return { type: 'FeatureCollection', features: [] };
    }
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

  const handleFitRoute = useCallback(() => {
    if (!bounds) return;
    cameraRef.current?.fitBounds(bounds.ne, bounds.sw, [42, 42, 42, 42], 450);
  }, [bounds]);

  const handleLocateMe = useCallback(async () => {
    if (locating) return;
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocating(false);
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const current: [number, number] = [
        pos.coords.longitude,
        pos.coords.latitude,
      ];
      setUserLocation(current);

      const combinedBounds = getBounds([...coordinates, current]);
      if (combinedBounds) {
        cameraRef.current?.fitBounds(
          combinedBounds.ne,
          combinedBounds.sw,
          [48, 48, 48, 48],
          600
        );
      }
    } catch {
      // Ignore transient location failures on preview
    } finally {
      setLocating(false);
    }
  }, [locating, coordinates]);

  if (coordinates.length < 2) {
    return (
      <View
        style={[
          styles.emptyBox,
          { height, backgroundColor: theme.chalkSubtle },
        ]}
      >
        <Text style={[styles.emptyText, { color: theme.inkMuted }]}>
          Memuat koordinat peta...
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <MapView
        style={styles.map}
        mapStyle={MOBILE_MAP_STYLES[activeStyleKey]}
        logoEnabled={false}
        attributionEnabled={true}
        attributionPosition={{ bottom: 6, left: 8 }}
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
            bounds: bounds
              ? {
                  ne: bounds.ne,
                  sw: bounds.sw,
                  paddingTop: 42,
                  paddingRight: 42,
                  paddingBottom: 42,
                  paddingLeft: 42,
                }
              : undefined,
          }}
        />

        {/* Route Path */}
        <ShapeSource id="preview-route-source" shape={routeGeoJson}>
          <LineLayer
            id="preview-route-casing"
            style={{
              lineColor: '#FFFFFF',
              lineWidth: 7,
              lineOpacity: 0.9,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
          <LineLayer
            id="preview-route-line"
            style={{
              lineColor: '#FC4C02',
              lineWidth: 4.2,
              lineOpacity: 1,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </ShapeSource>

        {/* Initial Direction Arrowhead */}
        <ShapeSource id="preview-direction-source" shape={arrowGeoJson}>
          <LineLayer
            id="preview-direction-arrow"
            style={{
              lineColor: '#10B981',
              lineWidth: 3.5,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        </ShapeSource>

        {/* Start & Finish Markers */}
        <ShapeSource id="preview-endpoints-source" shape={endpointsGeoJson}>
          <CircleLayer
            id="preview-start-dot"
            filter={['==', ['get', 'role'], 'start']}
            style={{
              circleRadius: 7,
              circleColor: '#10B981',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
          <CircleLayer
            id="preview-finish-dot"
            filter={['==', ['get', 'role'], 'finish']}
            style={{
              circleRadius: 7,
              circleColor: '#EF4444',
              circleStrokeWidth: 2.5,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>

        {/* Optional User Location Dot */}
        <ShapeSource id="preview-user-source" shape={userGeoJson}>
          <CircleLayer
            id="preview-user-halo"
            style={{
              circleRadius: 13,
              circleColor: '#0EA5E9',
              circleOpacity: 0.28,
            }}
          />
          <CircleLayer
            id="preview-user-dot"
            style={{
              circleRadius: 6.5,
              circleColor: '#0284C7',
              circleStrokeWidth: 2,
              circleStrokeColor: '#FFFFFF',
            }}
          />
        </ShapeSource>
      </MapView>

      {/* Top-Right Compact Map Controls */}
      <View style={styles.controlsCol} pointerEvents="box-none">
        {showFullscreenButton && onExpandFullscreen && (
          <TouchableOpacity
            style={[
              styles.controlBtn,
              { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
            ]}
            onPress={onExpandFullscreen}
            activeOpacity={0.85}
          >
            <Expand size={15} color={theme.ink} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.controlBtn,
            { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
          ]}
          onPress={handleToggleStyle}
          activeOpacity={0.85}
        >
          <Layers size={15} color={theme.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlBtn,
            { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
          ]}
          onPress={handleFitRoute}
          activeOpacity={0.85}
        >
          <Maximize2 size={15} color={theme.ink} />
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
          <LocateFixed size={15} color={userLocation ? '#FFFFFF' : theme.ink} />
        </TouchableOpacity>
      </View>

      {/* Bottom-Right Legend Pill */}
      <View
        style={[
          styles.legendPill,
          { backgroundColor: theme.chalk, borderColor: theme.cardBorder },
        ]}
      >
        <View style={styles.legendDotGreen} />
        <Text style={[styles.legendText, { color: theme.ink }]}>Start</Text>
        <View style={styles.legendDotRed} />
        <Text style={[styles.legendText, { color: theme.ink }]}>Finish</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  emptyBox: {
    width: '100%',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '600',
  },
  controlsCol: {
    position: 'absolute',
    top: 10,
    right: 10,
    gap: 6,
  },
  controlBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
    elevation: 3,
  },
  legendPill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  legendDotGreen: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  legendDotRed: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginLeft: 4,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
