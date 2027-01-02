import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Alert,
  Modal,
  Share,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import {
  formatDistanceKm,
  formatRunDuration,
  getRouteDetailWithCoordinates,
  fetchLiveRouteDetail,
  MobileRouteDetail,
} from '../../services/routeService';
import {
  RunSessionController,
  RunSessionSummary,
} from '../../services/runSession';
import {
  BackgroundLocationManager,
  LocationData,
} from '../../services/backgroundLocation';
import { NativeAudioGuide } from '../../services/nativeAudioService';
import {
  NativeExpoLocationAdapter,
  NativeExpoSpeechEngine,
} from '../../services/expoAdapters';
import { TurnType } from '@rute-unik/shared';
import { RunMapView } from '../../components/RunMapView';
import { RouteShapePreview } from '../../components/RouteShapePreview';
import { TurnDirectionIcon } from '../../components/TurnDirectionIcon';
import { MobileMapStyleKey } from '../../services/mapStyles';
import { useTheme } from '../../services/themeContext';

export default function RunModeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, mode, toggleTheme } = useTheme();

  const [route, setRoute] = useState<MobileRouteDetail>(() =>
    getRouteDetailWithCoordinates(id ?? 'kucing-ugm')
  );

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    async function load() {
      try {
        const liveDetail = await fetchLiveRouteDetail(id);
        if (isMounted) {
          setRoute(liveDetail);
        }
      } catch {}
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [distanceCoveredMeters, setDistanceCoveredMeters] = useState(0);
  const [isOffRoute, setIsOffRoute] = useState(false);
  const [currentPace, setCurrentPace] = useState('-:--');
  const [upcomingTurn, setUpcomingTurn] = useState<{
    turnType: TurnType | 'start' | 'finish' | 'off_route';
    direction: string;
    distanceMeters: number;
    instruction: string;
  }>({
    turnType: 'start',
    direction: 'Mulai Lari',
    distanceMeters: 0,
    instruction: 'Menunggu pergerakan pertama...',
  });
  const [isCompleted, setIsCompleted] = useState(false);
  const [language, setLanguage] = useState<'id' | 'en'>('id');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<
    'requesting' | 'active' | 'denied' | 'simulated'
  >('requesting');
  const [isSimulationMode, setIsSimulationMode] = useState(false);
  const [sessionSummary, setSessionSummary] =
    useState<RunSessionSummary | null>(null);
  const [runnerLocation, setRunnerLocation] = useState<[number, number] | null>(
    null
  );
  const [recordedSegments, setRecordedSegments] = useState<
    [number, number][][]
  >([]);
  const [shareRouteChoice, setShareRouteChoice] = useState<
    'recorded' | 'target'
  >('recorded');
  const [mapStyleKey, setMapStyleKey] = useState<MobileMapStyleKey>('streets');
  const isPausedRef = useRef(false);

  const sessionRef = useRef<RunSessionController | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const simStepRef = useRef(0);
  // Initialize or update the RunSessionController
  useEffect(() => {
    const audioGuide = new NativeAudioGuide({
      config: { language: language === 'id' ? 'id-ID' : 'en-US' },
      speechEngine: new NativeExpoSpeechEngine(),
    });
    const locationManager = new BackgroundLocationManager({
      adapter: new NativeExpoLocationAdapter(),
    });

    const controller = new RunSessionController({
      routeId: route.id,
      routeName: route.name,
      routeCoords: route.coordinates,
      turnCues: route.turnCues,
      language,
      audioGuide,
      locationManager,
    });
    sessionRef.current = controller;

    return () => {
      controller.finishRun().catch(() => {});
    };
  }, [route, language]);

  // Keep isPausedRef synced for location listener
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Handle incoming location update from real GPS or simulation
  const handleLocationTick = useCallback(
    (loc: LocationData) => {
      const controller = sessionRef.current;
      if (!controller || isPausedRef.current) return;

      const result = controller.handleLocationUpdate(loc);
      setRunnerLocation([loc.longitude, loc.latitude]);
      setRecordedSegments(controller.getBreadcrumbSegments());
      setGpsAccuracy(loc.accuracy);
      setDistanceCoveredMeters(result.distanceCoveredMeters);
      setCurrentPace(
        controller.calculatePaceString(
          result.distanceCoveredMeters,
          controller.getElapsedSeconds()
        )
      );
      setIsOffRoute(result.isOffRoute);

      if (result.nextTurnCue && result.distanceToNextTurnMeters !== null) {
        setUpcomingTurn({
          turnType: result.nextTurnCue.turnType,
          direction:
            language === 'id'
              ? result.nextTurnCue.instructions.id.action
              : result.nextTurnCue.instructions.en.action,
          distanceMeters: Math.round(result.distanceToNextTurnMeters),
          instruction:
            language === 'id'
              ? result.nextTurnCue.instructions.id.advance
              : result.nextTurnCue.instructions.en.advance,
        });
      }

      if (result.nextState?.isCompleted) {
        setIsCompleted(true);
        setUpcomingTurn({
          turnType: 'finish',
          direction: language === 'id' ? 'Selesai!' : 'Finished!',
          distanceMeters: 0,
          instruction:
            language === 'id'
              ? 'Anda berhasil mencapai garis finish!'
              : 'You have reached the finish line!',
        });
      }
    },
    [language]
  );

  // Request real GPS permissions and start tracking
  useEffect(() => {
    let isMounted = true;
    let locationSub: Location.LocationSubscription | null = null;

    async function initGps() {
      if (isSimulationMode) {
        setGpsStatus('simulated');
        if (route.coordinates?.[0]) {
          setRunnerLocation(route.coordinates[0]);
        }
        return;
      }

      try {
        setGpsStatus('requesting');
        const fg = await Location.requestForegroundPermissionsAsync();

        if (!isMounted) return;

        if (fg.status !== 'granted') {
          setGpsStatus('denied');
          Alert.alert(
            'Izin Lokasi Diperlukan',
            'Rute Unik membutuhkan akses GPS untuk memandu rute lari dan belokan Anda. Anda dapat mengaktifkannya di Pengaturan, atau mencoba Mode Simulasi untuk pratinjau rute.',
            [
              {
                text: 'Mode Simulasi (Demo)',
                onPress: () => {
                  setIsSimulationMode(true);
                  setGpsStatus('simulated');
                },
              },
              { text: 'Oke', style: 'cancel' },
            ]
          );
          return;
        }

        setGpsStatus('active');

        // 1. Instant initial position (cached / balanced) so dot never gets stuck at route start
        try {
          const lastKnown = await Location.getLastKnownPositionAsync();
          if (isMounted && lastKnown) {
            setRunnerLocation([
              lastKnown.coords.longitude,
              lastKnown.coords.latitude,
            ]);
            setGpsAccuracy(lastKnown.coords.accuracy ?? 20);
          }
        } catch {}

        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        })
          .then((pos) => {
            if (!isMounted) return;
            handleLocationTick({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy ?? 15,
              altitude: pos.coords.altitude,
              speed: pos.coords.speed,
              heading: pos.coords.heading,
              timestamp: pos.timestamp,
            });
          })
          .catch(() => {});

        // 2. Request background permission & start foreground service safely
        //    (never block foreground watchPositionAsync if background fails)
        try {
          await Location.requestBackgroundPermissionsAsync();
        } catch {}

        try {
          const controller = sessionRef.current;
          if (controller) {
            await controller.startRun();
          }
        } catch {
          // Foreground watchPositionAsync below will still track the run
        }

        // 3. Continuous high-accuracy foreground watch (distanceInterval: 0 works while standing still)
        locationSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 1000,
            distanceInterval: 0,
          },
          (loc) => {
            if (!isMounted) return;
            handleLocationTick({
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracy: loc.coords.accuracy ?? 10,
              altitude: loc.coords.altitude,
              speed: loc.coords.speed,
              heading: loc.coords.heading,
              timestamp: loc.timestamp,
            });
          }
        );
      } catch {
        if (!isMounted) return;
        setGpsStatus('denied');
      }
    }

    initGps();

    return () => {
      isMounted = false;
      if (locationSub) {
        locationSub.remove();
      }
    };
  }, [isSimulationMode, handleLocationTick]);

  // Stopwatch timer & optional simulation runner
  useEffect(() => {
    if (!isPaused && !isCompleted) {
      timerRef.current = setInterval(() => {
        const controller = sessionRef.current;
        if (controller) {
          setElapsedSeconds(controller.getElapsedSeconds());
        }

        // If in simulation mode, advance simulated runner along route coords
        if (isSimulationMode && route.coordinates.length > 0) {
          simStepRef.current =
            (simStepRef.current + 1) % route.coordinates.length;
          const coord = route.coordinates[simStepRef.current];
          handleLocationTick({
            longitude: coord[0],
            latitude: coord[1],
            accuracy: 4,
            timestamp: Date.now(),
          });
        }
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [
    isPaused,
    isCompleted,
    isSimulationMode,
    route.coordinates,
    handleLocationTick,
  ]);

  const completionPercent = Math.min(
    100,
    Math.round(
      (distanceCoveredMeters / Math.max(1, route.distanceMeters)) * 100
    )
  );

  const togglePause = () => {
    const controller = sessionRef.current;
    if (isPaused) {
      isPausedRef.current = false;
      controller?.resumeRun();
      setIsPaused(false);
    } else {
      isPausedRef.current = true;
      controller?.pauseRun();
      setIsPaused(true);
    }
  };

  const flatRecordedCoords = recordedSegments.flat();
  const hasRecordedLine = flatRecordedCoords.length >= 2;
  const activeCompletionChoice =
    shareRouteChoice === 'recorded' && hasRecordedLine ? 'recorded' : 'target';

  const handleShareResult = async () => {
    const timeStr = formatRunDuration(
      sessionSummary?.totalElapsedSeconds ?? elapsedSeconds
    );
    const distStr = formatDistanceKm(
      sessionSummary?.coveredDistanceMeters ?? distanceCoveredMeters
    );
    const paceStr = sessionSummary?.averagePaceMinPerKm ?? currentPace;
    const isMyLine = activeCompletionChoice === 'recorded';
    const coordsToShare = isMyLine ? flatRecordedCoords : route.coordinates;

    const header = isMyLine
      ? `🏃‍♂️ Saya baru saja lari & merekam jejak GPS Art sendiri di Rute Unik (berdasarkan "${route.name}")!`
      : `🏃‍♂️ Saya baru saja menyelesaikan rute GPS Art "${route.name}" di Rute Unik!`;

    const gpxTrackPoints = coordsToShare
      .slice(0, 200)
      .map(
        ([lon, lat]) =>
          `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"></trkpt>`
      )
      .join('\n');

    const message = [
      header,
      `📍 ${route.city} • ⏱️ ${timeStr} • 📏 ${distStr} • ⚡ ${paceStr}/km`,
      isMyLine
        ? `✏️ Jejak Lariku: ${flatRecordedCoords.length} titik GPS (${recordedSegments.length} segmen)`
        : `🗺️ Rute Target: ${route.coordinates.length} titik GPS`,
      '',
      `https://rute-unik.annasblackhat.my.id/routes/${route.id}`,
      '',
      `<gpx version="1.1"><trk><name>${route.name}${isMyLine ? ' (Jejakku)' : ''}</name><trkseg>\n${gpxTrackPoints}\n</trkseg></trk></gpx>`,
    ].join('\n');

    try {
      await Share.share({
        title: `${route.name} — Rute Unik`,
        message,
      });
    } catch {}
  };

  const handleFinish = () => {
    Alert.alert(
      'Selesaikan Lari?',
      'Apakah Anda ingin mengakhiri sesi lari GPS Art ini?',
      [
        { text: 'Lanjut Lari', style: 'cancel' },
        {
          text: 'Selesai',
          style: 'destructive',
          onPress: async () => {
            const controller = sessionRef.current;
            if (controller) {
              const res = await controller.finishRun();
              setSessionSummary(res);
            }
            setIsCompleted(true);
          },
        },
      ]
    );
  };

  const handleExit = () => {
    if (isCompleted) {
      router.replace('/');
      return;
    }

    Alert.alert(
      'Keluar dari Mode Lari?',
      'Progres lari saat ini tidak akan disimpan.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Keluar',
          style: 'destructive',
          onPress: () => {
            sessionRef.current?.finishRun().catch(() => {});
            router.back();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.paper }]}>
      {/* Full-Screen Interactive Map (Pan, Zoom, Rotate, Target Route + Recorded Line) */}
      <RunMapView
        routeCoords={route.coordinates}
        recordedSegments={recordedSegments}
        runnerLocation={runnerLocation}
        isOffRoute={isOffRoute}
        mapStyleKey={mapStyleKey}
        onToggleMapStyle={() =>
          setMapStyleKey((prev) => (prev === 'streets' ? 'satellite' : 'streets'))
        }
        topInsetOffset={175}
        bottomInsetOffset={195}
      />

      {/* Top Floating HUD Overlay */}
      <SafeAreaView style={styles.topOverlaySafe} pointerEvents="box-none">
        <View style={styles.topOverlay} pointerEvents="box-none">
          {/* Compact Top Header Bar */}
          <View
            style={[
              styles.topBar,
              {
                backgroundColor: theme.chalk,
                borderColor: theme.cardBorder,
              },
            ]}
          >
            <View style={styles.topTitleWrap}>
              <Text
                style={[styles.topRouteName, { color: theme.ink }]}
                numberOfLines={1}
              >
                {route.name}
              </Text>
              <View style={styles.gpsRow}>
                <View
                  style={[
                    styles.gpsDot,
                    gpsStatus === 'active'
                      ? styles.gpsDotActive
                      : gpsStatus === 'denied'
                        ? styles.gpsDotDenied
                        : styles.gpsDotSim,
                  ]}
                />
                <Text style={[styles.gpsText, { color: theme.inkMuted }]}>
                  {gpsStatus === 'active'
                    ? `GPS ±${Math.round(gpsAccuracy ?? 5)}m`
                    : gpsStatus === 'simulated'
                      ? 'Demo'
                      : gpsStatus === 'denied'
                        ? 'Izin Ditolak'
                        : 'Mencari GPS...'}
                </Text>
              </View>
            </View>

            <View style={styles.topRightActions}>
              <TouchableOpacity
                style={[
                  styles.themeButton,
                  {
                    backgroundColor: theme.paper,
                    borderColor: theme.cardBorder,
                  },
                ]}
                onPress={toggleTheme}
              >
                <Text style={[styles.themeButtonText, { color: theme.ink }]}>
                  {mode === 'light' ? '☀️' : '🌙'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeButton,
                  {
                    backgroundColor: isSimulationMode
                      ? mode === 'light'
                        ? '#E0E7FF'
                        : '#1e3a8a'
                      : theme.paper,
                    borderColor: isSimulationMode ? '#3b82f6' : theme.cardBorder,
                  },
                ]}
                onPress={() => setIsSimulationMode((s) => !s)}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    {
                      color: isSimulationMode ? '#2563eb' : theme.ink,
                    },
                  ]}
                >
                  {isSimulationMode ? '🎮 Demo' : '🛰️ GPS'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.langButton,
                  {
                    backgroundColor: theme.paper,
                    borderColor: theme.cardBorder,
                  },
                ]}
                onPress={() => setLanguage((l) => (l === 'id' ? 'en' : 'id'))}
              >
                <Text style={[styles.langButtonText, { color: theme.ink }]}>
                  {language === 'id' ? 'ID' : 'EN'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.exitButton} onPress={handleExit}>
                <Text style={styles.exitButtonText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Floating Turn Guidance Banner */}
          <View
            style={[
              styles.turnCard,
              {
                backgroundColor: theme.turnCardBg,
                borderColor: theme.turnCardBorder,
              },
            ]}
          >
            <View
              style={[
                styles.turnIconBox,
                {
                  backgroundColor: isOffRoute
                    ? mode === 'light'
                      ? '#FEE2E2'
                      : '#2b1212'
                    : upcomingTurn.turnType === 'finish'
                      ? mode === 'light'
                        ? '#DCFCE7'
                        : '#12331f'
                      : theme.turnIconBoxBg,
                  borderColor: isOffRoute
                    ? '#EF4444'
                    : upcomingTurn.turnType === 'finish'
                      ? '#10b981'
                      : theme.turnIconBoxBorder,
                },
              ]}
            >
              <TurnDirectionIcon
                turnType={isOffRoute ? 'off_route' : upcomingTurn.turnType}
                size={24}
                color={
                  isOffRoute
                    ? '#ef4444'
                    : upcomingTurn.turnType === 'finish'
                      ? mode === 'light'
                        ? theme.moss
                        : '#10b981'
                      : upcomingTurn.turnType === 'u_turn'
                        ? '#f59e0b'
                        : mode === 'light'
                          ? theme.trailOrange
                          : '#34d399'
                }
                strokeWidth={3.8}
              />
            </View>
            <View style={styles.turnTextBox}>
              <Text
                style={[
                  styles.turnDistanceText,
                  {
                    color: mode === 'light' ? theme.ink : '#34d399',
                  },
                ]}
              >
                {upcomingTurn.direction}
                {upcomingTurn.distanceMeters > 0
                  ? ` dlm ${upcomingTurn.distanceMeters}m`
                  : ''}
              </Text>
              <Text
                style={[styles.turnInstructionText, { color: theme.inkMuted }]}
                numberOfLines={1}
              >
                {upcomingTurn.instruction}
              </Text>
            </View>
          </View>

          {/* Compact 2-Line Legend Pill */}
          <View
            style={[
              styles.legendPill,
              {
                backgroundColor: theme.chalk,
                borderColor: theme.cardBorder,
              },
            ]}
          >
            <View style={styles.legendItem}>
              <View
                style={[styles.legendSwatch, { backgroundColor: '#2563EB' }]}
              />
              <Text style={[styles.legendText, { color: theme.inkMuted }]}>
                Rute Target
              </Text>
            </View>
            <View style={styles.legendDivider} />
            <View style={styles.legendItem}>
              <View
                style={[styles.legendSwatch, { backgroundColor: '#FC4C02' }]}
              />
              <Text style={[styles.legendText, { color: theme.ink }]}>
                Jejakmu ({flatRecordedCoords.length})
              </Text>
            </View>
          </View>

          {/* Off-Route Warning */}
          {isOffRoute && (
            <View style={styles.offRouteBanner}>
              <Text style={styles.offRouteIcon}>⚠️</Text>
              <Text style={styles.offRouteText}>
                KELUAR DARI JALUR! Putar balik ke arah rute.
              </Text>
            </View>
          )}
        </View>
      </SafeAreaView>

      {/* Bottom Floating Strava-Style Stats & Controls */}
      <SafeAreaView style={styles.bottomOverlaySafe} pointerEvents="box-none">
        <View
          style={[
            styles.bottomSheet,
            {
              backgroundColor: theme.chalk,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          {/* Thin Progress Bar */}
          <View
            style={[
              styles.progressBarBackground,
              { backgroundColor: theme.progressBg },
            ]}
          >
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${completionPercent}%`,
                  backgroundColor: theme.progressFill,
                },
              ]}
            />
          </View>

          {/* 4-Column Compact Metrics Row */}
          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <Text style={[styles.hudLabel, { color: theme.inkMuted }]}>
                WAKTU
              </Text>
              <Text
                style={[
                  styles.hudTimer,
                  {
                    color: mode === 'light' ? theme.trailOrange : '#34d399',
                  },
                ]}
              >
                {formatRunDuration(elapsedSeconds)}
              </Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={[styles.hudLabel, { color: theme.inkMuted }]}>
                JARAK
              </Text>
              <Text style={[styles.hudMetric, { color: theme.ink }]}>
                {formatDistanceKm(distanceCoveredMeters)}
              </Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={[styles.hudLabel, { color: theme.inkMuted }]}>
                PACE
              </Text>
              <Text style={[styles.hudMetric, { color: theme.ink }]}>
                {currentPace}
              </Text>
            </View>

            <View style={styles.metricCol}>
              <Text style={[styles.hudLabel, { color: theme.inkMuted }]}>
                PROGRES
              </Text>
              <Text style={[styles.hudMetric, { color: theme.ink }]}>
                {completionPercent}%
              </Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.bottomControls}>
            <TouchableOpacity
              style={[
                styles.pauseButton,
                {
                  backgroundColor: isPaused ? theme.moss : theme.paper,
                  borderColor: theme.cardBorder,
                },
              ]}
              activeOpacity={0.85}
              onPress={togglePause}
            >
              <Text
                style={[
                  styles.pauseButtonText,
                  { color: isPaused ? theme.chalk : theme.ink },
                ]}
              >
                {isPaused ? '▶️ LANJUT' : '⏸ JEDA'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.finishButton}
              activeOpacity={0.85}
              onPress={handleFinish}
            >
              <Text style={styles.finishButtonText}>SELESAI 🏁</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>

      {/* Completion Modal */}
        <Modal visible={isCompleted} transparent animationType="slide">
          <View
            style={[
              styles.modalOverlay,
              {
                backgroundColor:
                  mode === 'light'
                    ? 'rgba(31, 42, 30, 0.65)'
                    : 'rgba(0,0,0,0.85)',
              },
            ]}
          >
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: theme.modalCardBg,
                  borderColor: theme.modalCardBorder,
                },
              ]}
            >
              <Text style={styles.modalTrophy}>🎉 🏆 🐾</Text>
              <Text
                style={[
                  styles.modalTitle,
                  {
                    color:
                      mode === 'light' ? theme.ink : '#34d399',
                  },
                ]}
              >
                Selamat! Rute Selesai!
              </Text>
              <Text
                style={[styles.modalSubtitle, { color: theme.inkMuted }]}
              >
                Anda berhasil menyelesaikan bentuk GPS Art &quot;{route.name}&quot;!
              </Text>

              {/* 2-Route Selector: My Recorded Line vs Provided Target Route */}
              <View
                style={[
                  styles.modalRouteSwitch,
                  {
                    backgroundColor: theme.chalkSubtle,
                    borderColor: theme.cardBorder,
                  },
                ]}
              >
                <TouchableOpacity
                  style={[
                    styles.modalRouteSwitchBtn,
                    activeCompletionChoice === 'recorded' && {
                      backgroundColor: '#FC4C02',
                    },
                    !hasRecordedLine && { opacity: 0.45 },
                  ]}
                  disabled={!hasRecordedLine}
                  onPress={() => setShareRouteChoice('recorded')}
                >
                  <Text
                    style={[
                      styles.modalRouteSwitchText,
                      {
                        color:
                          activeCompletionChoice === 'recorded'
                            ? '#FFFFFF'
                            : theme.inkMuted,
                      },
                    ]}
                  >
                    🏃 Jejak Lariku ({flatRecordedCoords.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalRouteSwitchBtn,
                    activeCompletionChoice === 'target' && {
                      backgroundColor: theme.ink,
                    },
                  ]}
                  onPress={() => setShareRouteChoice('target')}
                >
                  <Text
                    style={[
                      styles.modalRouteSwitchText,
                      {
                        color:
                          activeCompletionChoice === 'target'
                            ? theme.chalk
                            : theme.inkMuted,
                      },
                    ]}
                  >
                    🗺️ Rute Target
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Finished GPS Art Artwork Trophy Badge */}
              <View
                style={[
                  styles.modalArtworkBox,
                  {
                    backgroundColor: theme.chalkSubtle,
                    borderColor: theme.contourTan,
                  },
                ]}
              >
                <RouteShapePreview
                  svgXml={
                    activeCompletionChoice === 'target'
                      ? route.thumbnailSvg
                      : undefined
                  }
                  coordinates={
                    activeCompletionChoice === 'recorded'
                      ? flatRecordedCoords
                      : route.coordinates
                  }
                  strokeColor={
                    activeCompletionChoice === 'recorded'
                      ? '#FC4C02'
                      : theme.routeStroke
                  }
                  strokeWidth={4}
                  size={150}
                  showEndpoints={true}
                />
              </View>

              <View
                style={[
                  styles.modalStats,
                  {
                    backgroundColor: theme.chalkSubtle,
                    borderColor: theme.contourTan,
                    borderWidth: 1,
                  },
                ]}
              >
                <View style={styles.modalStatItem}>
                  <Text
                    style={[
                      styles.modalStatLabel,
                      { color: theme.inkMuted },
                    ]}
                  >
                    Total Waktu
                  </Text>
                  <Text
                    style={[styles.modalStatVal, { color: theme.ink }]}
                  >
                    {formatRunDuration(
                      sessionSummary?.totalElapsedSeconds ?? elapsedSeconds
                    )}
                  </Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text
                    style={[
                      styles.modalStatLabel,
                      { color: theme.inkMuted },
                    ]}
                  >
                    Total Jarak
                  </Text>
                  <Text
                    style={[styles.modalStatVal, { color: theme.ink }]}
                  >
                    {formatDistanceKm(
                      sessionSummary?.coveredDistanceMeters ??
                        distanceCoveredMeters
                    )}
                  </Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text
                    style={[
                      styles.modalStatLabel,
                      { color: theme.inkMuted },
                    ]}
                  >
                    Pace
                  </Text>
                  <Text
                    style={[styles.modalStatVal, { color: theme.ink }]}
                  >
                    {sessionSummary?.averagePaceMinPerKm ?? currentPace}/km
                  </Text>
                </View>
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  style={[
                    styles.modalShareButton,
                    {
                      backgroundColor: theme.chalkSubtle,
                      borderColor: theme.cardBorder,
                    },
                  ]}
                  onPress={handleShareResult}
                >
                  <Text
                    style={[
                      styles.modalShareButtonText,
                      { color: theme.ink },
                    ]}
                  >
                    📤 BAGIKAN (
                    {activeCompletionChoice === 'recorded'
                      ? 'JEJAKKU'
                      : 'TARGET'}
                    )
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalCloseButton,
                    { backgroundColor: theme.primaryButtonBg },
                  ]}
                  onPress={() => router.replace('/')}
                >
                  <Text
                    style={[
                      styles.modalCloseButtonText,
                      { color: theme.primaryButtonText },
                    ]}
                  >
                    SELESAI
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#070a08',
  },
  topOverlaySafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topOverlay: {
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 8,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
  topTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  topRouteName: {
    fontSize: 16,
    fontWeight: '900',
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  gpsDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  gpsDotActive: {
    backgroundColor: '#10b981',
  },
  gpsDotDenied: {
    backgroundColor: '#ef4444',
  },
  gpsDotSim: {
    backgroundColor: '#3b82f6',
  },
  gpsText: {
    fontSize: 11,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themeButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeButtonText: {
    fontSize: 13,
  },
  modeButton: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  modeButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  langButton: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
  },
  langButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  exitButton: {
    backgroundColor: '#261616',
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitButtonText: {
    color: '#f87171',
    fontWeight: 'bold',
    fontSize: 14,
  },
  turnCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
  turnIconBox: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turnTextBox: {
    flex: 1,
  },
  turnDistanceText: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  turnInstructionText: {
    fontSize: 12,
    marginTop: 1,
  },
  legendPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 3,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendSwatch: {
    width: 12,
    height: 4,
    borderRadius: 2,
  },
  legendDivider: {
    width: 1,
    height: 12,
    backgroundColor: 'rgba(128,128,128,0.35)',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
  },
  offRouteBanner: {
    backgroundColor: '#38160d',
    borderColor: '#7f1d1d',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offRouteIcon: {
    fontSize: 16,
  },
  offRouteText: {
    color: '#fca5a5',
    fontSize: 12,
    fontWeight: 'bold',
    flex: 1,
  },
  bottomOverlaySafe: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  bottomSheet: {
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 6,
  },
  progressBarBackground: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
  },
  hudLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  hudTimer: {
    fontSize: 18,
    fontWeight: '900',
  },
  hudMetric: {
    fontSize: 16,
    fontWeight: '900',
  },
  bottomControls: {
    flexDirection: 'row',
    gap: 10,
  },
  pauseButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  pauseButtonText: {
    fontWeight: 'bold',
    fontSize: 14,
  },
  finishButton: {
    flex: 1,
    backgroundColor: '#dc2626',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  finishButtonText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    width: '100%',
    alignItems: 'center',
  },
  modalTrophy: {
    fontSize: 48,
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 20,
  },
  modalStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
  },
  modalStatItem: {
    alignItems: 'center',
  },
  modalStatLabel: {
    fontSize: 11,
    marginBottom: 4,
  },
  modalStatVal: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalRouteSwitch: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modalRouteSwitchBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  modalRouteSwitchText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modalActionRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  modalShareButton: {
    flex: 1.3,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalShareButtonText: {
    fontWeight: '800',
    fontSize: 12,
  },
  modalCloseButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalCloseButtonText: {
    fontWeight: '800',
    fontSize: 14,
  },
  liveTrackerBox: {
    borderWidth: 1,
    borderRadius: 14,
    height: 205,
    marginVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  modalArtworkBox: {
    borderWidth: 1,
    borderRadius: 12,
    height: 165,
    marginVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    overflow: 'hidden',
  },
  scrollArea: {
    flex: 1,
    marginVertical: 4,
  },
  scrollContent: {
    paddingBottom: 16,
  },
});
