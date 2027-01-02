import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Share,
  Linking,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import RawViewShot from 'react-native-view-shot';

const ViewShot = RawViewShot as unknown as React.ComponentType<any>;
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import {
  buildShareMessage,
  getWhatsAppSchemeUrl,
  getWhatsAppShareUrl,
  getTelegramShareUrl,
} from '@rute-unik/shared';
import {
  Share2,
  Image as ImageIcon,
  Sparkles,
  FileCode2,
  X,
  MessageCircle,
  Send,
} from 'lucide-react-native';
import { RouteShapePreview } from './RouteShapePreview';
import { useTheme } from '../services/themeContext';

const WEB_BASE_URL = 'https://rute-unik.annasblackhat.my.id';

export interface MobileShareSheetProps {
  visible: boolean;
  onClose: () => void;
  routeId: string;
  routeName: string;
  cityName: string;
  distanceKm: string;
  elevationGain?: string;
  durationStr?: string;
  paceStr?: string;
  coordinates: [number, number][];
  thumbnailSvg?: string;
  isRecordedRun?: boolean;
  language?: 'id' | 'en';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildGpxXml(name: string, coords: [number, number][]): string {
  const trkpts = coords
    .map(
      ([lon, lat]) =>
        `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"></trkpt>`
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="Rute Unik Mobile" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <trk>',
    `    <name>${escapeXml(name)}</name>`,
    '    <trkseg>',
    trkpts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
  ].join('\n');
}

export function MobileShareSheet({
  visible,
  onClose,
  routeId,
  routeName,
  cityName,
  distanceKm,
  elevationGain,
  durationStr,
  paceStr,
  coordinates,
  thumbnailSvg,
  isRecordedRun = false,
  language = 'id',
}: MobileShareSheetProps) {
  const { theme } = useTheme();
  const cardShotRef = useRef<RawViewShot | null>(null);
  const stickerShotRef = useRef<RawViewShot | null>(null);

  const [previewTab, setPreviewTab] = useState<'card' | 'sticker'>('card');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const routeUrl = `${WEB_BASE_URL}/${language}/routes/${routeId}`;

  const trackShare = () => {
    fetch(`${WEB_BASE_URL}/api/routes/${routeId}/share`, {
      method: 'POST',
    }).catch(() => {});
  };

  const getShareText = () => {
    const base = buildShareMessage({
      routeName: isRecordedRun ? `${routeName} (Jejak Lariku)` : routeName,
      cityName,
      distanceKm,
      elevationGain,
      url: routeUrl,
      locale: language,
    });

    if (durationStr || paceStr) {
      const extra = [
        durationStr ? `⏱️ ${durationStr}` : null,
        paceStr ? `⚡ ${paceStr}` : null,
      ]
        .filter(Boolean)
        .join(' • ');
      return `${extra}\n${base}`;
    }
    return base;
  };

  const handleSharePng = async (mode: 'card' | 'sticker') => {
    const ref = mode === 'card' ? cardShotRef.current : stickerShotRef.current;
    if (!ref || typeof ref.capture !== 'function') return;

    setBusyAction(mode);
    try {
      trackShare();
      const uri = await ref.capture();
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle:
            mode === 'card'
              ? `Bagikan Kartu ${routeName}`
              : `Bagikan Stiker ${routeName}`,
          UTI: 'public.png',
        });
      } else {
        Alert.alert('Berhasil', 'Gambar PNG siap dibagikan.');
      }
    } catch {
      Alert.alert(
        'Gagal Export PNG',
        'Pastikan izin penyimpanan tersedia atau coba lagi.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareGpx = async () => {
    if (!coordinates || coordinates.length < 2) {
      Alert.alert('Data Kosong', 'Belum ada koordinat GPX untuk dibagikan.');
      return;
    }

    setBusyAction('gpx');
    try {
      trackShare();
      const safeName = routeName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const suffix = isRecordedRun ? '-jejakku' : '';
      const fileUri = `${FileSystem.cacheDirectory}${safeName || 'rute-unik'}${suffix}.gpx`;
      const gpxXml = buildGpxXml(
        isRecordedRun ? `${routeName} (Jejakku)` : routeName,
        coordinates
      );

      await FileSystem.writeAsStringAsync(fileUri, gpxXml, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/gpx+xml',
          dialogTitle: `Bagikan File GPX — ${routeName}`,
        });
      } else {
        Alert.alert('File GPX Tersimpan', fileUri);
      }
    } catch {
      Alert.alert('Gagal Export GPX', 'Tidak dapat membuat file GPX.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsApp = async () => {
    trackShare();
    const text = getShareText();
    const schemeUrl = getWhatsAppSchemeUrl(text);
    try {
      const supported = await Linking.canOpenURL(schemeUrl);
      if (supported) {
        await Linking.openURL(schemeUrl);
      } else {
        await Linking.openURL(getWhatsAppShareUrl(text));
      }
    } catch {
      await Share.share({ message: text });
    }
  };

  const handleTelegram = async () => {
    trackShare();
    const text = getShareText();
    const tgUrl = getTelegramShareUrl(routeUrl, text);
    try {
      await Linking.openURL(tgUrl);
    } catch {
      await Share.share({ message: text });
    }
  };

  const handleNativeTextShare = async () => {
    trackShare();
    try {
      await Share.share({
        title: `${routeName} — Rute Unik`,
        message: getShareText(),
      });
    } catch {}
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.chalk,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: theme.ink }]}>
                Bagikan {isRecordedRun ? 'Jejak Lariku' : 'Rute GPS Art'}
              </Text>
              <Text style={[styles.subtitle, { color: theme.inkMuted }]}>
                {routeName} • {distanceKm}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.closeBtn,
                { backgroundColor: theme.paper, borderColor: theme.cardBorder },
              ]}
              onPress={onClose}
            >
              <X size={18} color={theme.ink} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Preview Mode Switch */}
            <View
              style={[
                styles.tabRow,
                { backgroundColor: theme.paper, borderColor: theme.cardBorder },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  previewTab === 'card' && { backgroundColor: theme.ink },
                ]}
                onPress={() => setPreviewTab('card')}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color:
                        previewTab === 'card' ? theme.chalk : theme.inkMuted,
                    },
                  ]}
                >
                  🖼️ Story Card
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.tabBtn,
                  previewTab === 'sticker' && { backgroundColor: theme.ink },
                ]}
                onPress={() => setPreviewTab('sticker')}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color:
                        previewTab === 'sticker' ? theme.chalk : theme.inkMuted,
                    },
                  ]}
                >
                  ✨ Stiker Transparan
                </Text>
              </TouchableOpacity>
            </View>

            {/* Capture Target 1: Solid Editorial Story Card */}
            <View
              style={
                previewTab === 'card' ? styles.previewWrap : styles.offscreenWrap
              }
            >
              <ViewShot
                ref={cardShotRef}
                options={{ format: 'png', quality: 1, result: 'tmpfile' }}
              >
                <View style={styles.storyCard}>
                  <View style={styles.storyHeader}>
                    <Text style={styles.storyBrand}>RUTE UNIK • GPS ART</Text>
                    <Text style={styles.storyBadge}>
                      {isRecordedRun ? 'JEJAK LARIKU' : 'RUTE'}
                    </Text>
                  </View>

                  <View style={styles.storyArtBox}>
                    <RouteShapePreview
                      svgXml={isRecordedRun ? undefined : thumbnailSvg}
                      coordinates={coordinates}
                      strokeColor="#FC4C02"
                      strokeWidth={4.5}
                      size={165}
                      showEndpoints={true}
                    />
                  </View>

                  <Text style={styles.storyRouteName} numberOfLines={1}>
                    {routeName}
                  </Text>
                  <Text style={styles.storyCity}>📍 {cityName}</Text>

                  <View style={styles.storyStatsRow}>
                    <View style={styles.storyStat}>
                      <Text style={styles.storyStatLabel}>JARAK</Text>
                      <Text style={styles.storyStatVal}>{distanceKm}</Text>
                    </View>
                    {durationStr ? (
                      <View style={styles.storyStat}>
                        <Text style={styles.storyStatLabel}>WAKTU</Text>
                        <Text style={styles.storyStatVal}>{durationStr}</Text>
                      </View>
                    ) : elevationGain ? (
                      <View style={styles.storyStat}>
                        <Text style={styles.storyStatLabel}>ELEVASI</Text>
                        <Text style={styles.storyStatVal}>{elevationGain}</Text>
                      </View>
                    ) : null}
                    {paceStr ? (
                      <View style={styles.storyStat}>
                        <Text style={styles.storyStatLabel}>PACE</Text>
                        <Text style={styles.storyStatVal}>{paceStr}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </ViewShot>
            </View>

            {/* Capture Target 2: Transparent Sticker (for IG Story photo overlay) */}
            <View
              style={
                previewTab === 'sticker'
                  ? [styles.previewWrap, styles.checkerPreviewBg]
                  : styles.offscreenWrap
              }
            >
              <ViewShot
                ref={stickerShotRef}
                options={{ format: 'png', quality: 1, result: 'tmpfile' }}
                style={{ backgroundColor: 'transparent' }}
              >
                <View style={styles.stickerCanvas}>
                  <RouteShapePreview
                    svgXml={isRecordedRun ? undefined : thumbnailSvg}
                    coordinates={coordinates}
                    strokeColor="#FC4C02"
                    strokeWidth={5}
                    size={175}
                    showEndpoints={true}
                  />
                  <Text style={styles.stickerTitle}>{routeName}</Text>
                  <Text style={styles.stickerMeta}>
                    {distanceKm}
                    {durationStr ? ` • ${durationStr}` : ''} • RUTE UNIK
                  </Text>
                </View>
              </ViewShot>
            </View>

            {/* File / Image Export Buttons */}
            <Text style={[styles.sectionLabel, { color: theme.inkMuted }]}>
              EXPORT GAMBAR & FILE GPX
            </Text>
            <View style={styles.exportGrid}>
              <TouchableOpacity
                style={[
                  styles.exportBtn,
                  { backgroundColor: theme.paper, borderColor: theme.cardBorder },
                ]}
                disabled={busyAction !== null}
                onPress={() => handleSharePng('card')}
              >
                {busyAction === 'card' ? (
                  <ActivityIndicator size="small" color="#FC4C02" />
                ) : (
                  <ImageIcon size={18} color="#FC4C02" />
                )}
                <Text style={[styles.exportBtnText, { color: theme.ink }]}>
                  Kartu PNG
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.exportBtn,
                  { backgroundColor: theme.paper, borderColor: theme.cardBorder },
                ]}
                disabled={busyAction !== null}
                onPress={() => handleSharePng('sticker')}
              >
                {busyAction === 'sticker' ? (
                  <ActivityIndicator size="small" color="#10B981" />
                ) : (
                  <Sparkles size={18} color="#10B981" />
                )}
                <Text style={[styles.exportBtnText, { color: theme.ink }]}>
                  Stiker PNG
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.exportBtn,
                  { backgroundColor: theme.paper, borderColor: theme.cardBorder },
                ]}
                disabled={busyAction !== null}
                onPress={handleShareGpx}
              >
                {busyAction === 'gpx' ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <FileCode2 size={18} color="#2563EB" />
                )}
                <Text style={[styles.exportBtnText, { color: theme.ink }]}>
                  File .GPX
                </Text>
              </TouchableOpacity>
            </View>

            {/* Social / Link Share Row */}
            <Text style={[styles.sectionLabel, { color: theme.inkMuted }]}>
              BAGIKAN TAUTAN & RINGKASAN
            </Text>
            <View style={styles.socialRow}>
              <TouchableOpacity
                style={[styles.socialBtn, { backgroundColor: '#16A34A' }]}
                onPress={handleWhatsApp}
              >
                <MessageCircle size={16} color="#FFFFFF" />
                <Text style={styles.socialBtnText}>WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.socialBtn, { backgroundColor: '#0284C7' }]}
                onPress={handleTelegram}
              >
                <Send size={16} color="#FFFFFF" />
                <Text style={styles.socialBtnText}>Telegram</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.socialBtn,
                  { backgroundColor: theme.ink },
                ]}
                onPress={handleNativeTextShare}
              >
                <Share2 size={16} color={theme.chalk} />
                <Text style={[styles.socialBtnText, { color: theme.chalk }]}>
                  Lainnya
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 16,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingBottom: 18,
    gap: 12,
  },
  tabRow: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  previewWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    padding: 8,
  },
  checkerPreviewBg: {
    backgroundColor: '#1E293B',
  },
  offscreenWrap: {
    position: 'absolute',
    left: -9999,
    top: -9999,
    opacity: 0,
  },
  storyCard: {
    width: 270,
    backgroundColor: '#131A15',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#243B2B',
  },
  storyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  storyBrand: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  storyBadge: {
    color: '#FFFFFF',
    backgroundColor: '#FC4C02',
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  storyArtBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  storyRouteName: {
    color: '#F7F5EF',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 6,
  },
  storyCity: {
    color: '#8A998B',
    fontSize: 11,
    marginTop: 2,
    marginBottom: 12,
  },
  storyStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#202D23',
    paddingTop: 10,
  },
  storyStat: {
    alignItems: 'flex-start',
  },
  storyStatLabel: {
    color: '#8A998B',
    fontSize: 9,
    fontWeight: '700',
  },
  storyStatVal: {
    color: '#F7F5EF',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 1,
  },
  stickerCanvas: {
    width: 240,
    padding: 14,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  stickerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  stickerMeta: {
    color: '#F7F5EF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  exportGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
  },
  exportBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 8,
  },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  socialBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
