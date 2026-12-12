import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  FlatList, Dimensions,
} from 'react-native';
import { Platform } from 'react-native';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import api from '../../services/api';
import { getBrowserPosition } from '../../utils/geo';
import { useLanguage } from '../../i18n';
import { useTheme } from '../../theme';

const FACILITY_ICONS = {
  TOILET: '🚻',
  WATER: '💧',
  MEDICAL: '🏥',
  FOOD: '🍽️',
  PARKING: '🅿️',
  INFORMATION: 'ℹ️',
  EMERGENCY: '🚨',
  OTHER: '📍',
};

const FACILITY_COLORS = {
  TOILET: '#3b82f6',
  WATER: '#06b6d4',
  MEDICAL: '#ef4444',
  FOOD: '#f97316',
  PARKING: '#6b7280',
  INFORMATION: '#8b5cf6',
  EMERGENCY: '#dc2626',
  OTHER: '#64748b',
};

// One glyph + colour per asset type so a pole is not mistaken for a toilet,
// and an accuracy ring so a rough GPS fix is visibly rough on the map.
const ASSET_TYPE_META = {
  ELECTRICAL_POLE: { glyph: '⚡', color: '#f59e0b' },
  STREET_LIGHT: { glyph: '💡', color: '#eab308' },
  TRANSFORMER: { glyph: '🔌', color: '#dc2626' },
  WATER_TANK: { glyph: '🚰', color: '#0891b2' },
  WATER_PUMP: { glyph: '⛽', color: '#0ea5e9' },
  TOILET: { glyph: '🚻', color: '#7c3aed' },
  WASHROOM: { glyph: '🚿', color: '#8b5cf6' },
  SIGN_BOARD: { glyph: '🪧', color: '#65a30d' },
  GATE: { glyph: '🚪', color: '#78716c' },
  TOWER: { glyph: '📡', color: '#475569' },
};
const assetMeta = (type) => ASSET_TYPE_META[type] || { glyph: '📍', color: '#003799' };

/** Metres the pin should sit at, plus a readable band for the callout. */
function accuracyLabel(m) {
  if (m == null || Number.isNaN(Number(m))) return 'accuracy unknown';
  const n = Number(m);
  if (n <= 8) return `±${Math.round(n)} m · precise`;
  if (n <= 25) return `±${Math.round(n)} m · good`;
  if (n <= 60) return `±${Math.round(n)} m · fair`;
  return `±${Math.round(n)} m · rough`;
}

export default function SmartMapScreen({ navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  const [location, setLocation] = useState(null);
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [mapRegion, setMapRegion] = useState(null);
  // GIS-tagged assets (pins at the exact coordinates staff tagged on site)
  const [taggedAssets, setTaggedAssets] = useState([]);
  const [assetCounts, setAssetCounts] = useState(null);
  const [layer, setLayer] = useState('ALL'); // ALL | ASSETS | FACILITIES

  const facilityTypes = ['ALL', 'TOILET', 'WATER', 'MEDICAL', 'FOOD', 'PARKING', 'EMERGENCY'];

  const getUserLocation = async () => {
    try {
      if (Platform.OS === 'web') {
        const pos = await getBrowserPosition();
        setLocation({ latitude: pos.latitude, longitude: pos.longitude });
        setMapRegion({
          latitude: pos.latitude,
          longitude: pos.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const region = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
      setLocation(loc.coords);
      setMapRegion(region);
      return region;
    } catch (error) {
      console.log('Error getting location:', error);
    }
  };

  const fetchTaggedAssets = useCallback(async (eventId) => {
    if (!eventId) return;
    try {
      const res = await api.get(`/complaints/map-assets/public/${eventId}`);
      if (res.data?.success) {
        setTaggedAssets(res.data.data.pins || []);
        setAssetCounts(res.data.data.counts || null);
      }
    } catch (e) {
      console.log('tagged assets fetch failed:', e?.message);
    }
  }, []);

  const fetchFacilities = useCallback(async (region) => {
    try {
      const params = {};
      if (region) {
        params.nearLatitude = region.latitude;
        params.nearLongitude = region.longitude;
        params.radius = 5000; // 5km
      }
      const response = await api.get('/facilities/map/all', { params });
      if (response.data.success) {
        setFacilities(response.data.data || []);
      }
    } catch (error) {
      console.log('Error fetching facilities:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      const region = await getUserLocation();
      await fetchFacilities(region);
      // GIS-tagged assets for the active event
      try {
        const ev = await api.get('/events/public/active');
        const eventId = ev.data?.data?._id || ev.data?.data?.[0]?._id;
        await fetchTaggedAssets(eventId);
      } catch (e) {
        console.log('active event fetch failed:', e?.message);
      }
    };
    init();
  }, []);

  const filteredFacilities = filter === 'ALL'
    ? facilities
    : facilities.filter(f => f.type === filter);

  if (loading && !mapRegion) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.loadingText}>{t('loadingMap')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {mapRegion && (
        <MapView
          style={styles.map}
          initialRegion={mapRegion}
          showsUserLocation
          showsMyLocationButton
        >
          {/* GIS-tagged assets — pin exactly where staff tagged the QR on site */}
          {(layer === 'ALL' || layer === 'ASSETS') && taggedAssets.map((pin) => {
            const [lng, lat] = pin.coordinates || [];
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            return (
              <Marker
                key={`asset-${pin.id}-${pin.qrCode || ''}`}
                coordinate={{ latitude: lat, longitude: lng }}
                title={pin.name || pin.qrCode}
                description={[
                  pin.assetId,
                  pin.qrCode,
                  accuracyLabel(pin.gpsAccuracy),
                  pin.address,
                ].filter(Boolean).join(' · ')}
                /* Tighter tappable area — pins are small and dense on a mela map */
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                tracksViewChanges={false}
              >
                <View style={styles.assetPinWrap}>
                  {/* Halo sized to the reported GPS accuracy */}
                  {pin.gpsAccuracy != null && (
                    <View
                      style={[
                        styles.assetAccuracyRing,
                        {
                          borderColor: `${assetMeta(pin.assetType).color}55`,
                          backgroundColor: `${assetMeta(pin.assetType).color}14`,
                          width: 30 + Math.min(Number(pin.gpsAccuracy) * 0.7, 34),
                          height: 30 + Math.min(Number(pin.gpsAccuracy) * 0.7, 34),
                        },
                      ]}
                    />
                  )}
                  <View
                    style={[
                      styles.assetMarker,
                      { backgroundColor: assetMeta(pin.assetType).color },
                      pin.kind === 'QR_ONLY' && styles.assetMarkerQrOnly,
                    ]}
                  >
                    <Text style={styles.assetMarkerGlyph}>
                      {pin.kind === 'QR_ONLY' ? '🪧' : assetMeta(pin.assetType).glyph}
                    </Text>
                  </View>
                </View>
              </Marker>
            );
          })}

          {(layer === 'ALL' || layer === 'FACILITIES') && filteredFacilities.map((facility) => {
            if (!facility.location?.coordinates) return null;
            const [lng, lat] = facility.location.coordinates;
            return (
              <Marker
                key={facility._id}
                coordinate={{ latitude: lat, longitude: lng }}
                title={facility.name}
                description={facility.type}
              >
                <View style={[styles.marker, { backgroundColor: FACILITY_COLORS[facility.type] || '#64748b' }]}>
                  <Text style={styles.markerEmoji}>{FACILITY_ICONS[facility.type] || '📍'}</Text>
                </View>
              </Marker>
            );
          })}
        </MapView>
      )}

      {/* Layer toggle — GIS-tagged assets vs public facilities */}
      <View style={styles.layerBar}>
        {[
          { key: 'ALL', label: 'All' },
          { key: 'ASSETS', label: `GIS Assets${taggedAssets.length ? ` (${taggedAssets.length})` : ''}` },
          { key: 'FACILITIES', label: 'Facilities' },
        ].map((l) => (
          <TouchableOpacity
            key={l.key}
            style={[styles.layerBtn, layer === l.key && styles.layerBtnActive]}
            onPress={() => setLayer(l.key)}
          >
            <Text style={[styles.layerText, layer === l.key && styles.layerTextActive]}>{l.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Coverage hint */}
      {assetCounts && (
        <View style={styles.coverageBar}>
          <Ionicons name="locate" size={12} color={theme.primary} />
          <Text style={styles.coverageText}>
            {assetCounts.taggedAssets} of {assetCounts.totalAssets} assets GIS-tagged
            {assetCounts.taggableQrCodes > 0 ? ` · ${assetCounts.taggableQrCodes} pole QR` : ''}
          </Text>
        </View>
      )}

      {/* Filter chips */}
      {layer !== 'ASSETS' && (
      <View style={styles.filterContainer}>
        <FlatList
          horizontal
          data={facilityTypes}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.filterChip, filter === item && styles.filterChipActive]}
              onPress={() => setFilter(item)}
            >
              <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>
                {FACILITY_ICONS[item] || '📍'} {item === 'ALL' ? t('all') : item}
              </Text>
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.filterList}
        />
      </View>
      )}

      {/* Facility count */}
      <View style={styles.countBadge}>
        <Text style={styles.countText}>{filteredFacilities.length} {t('facilitiesNearby')}</Text>
      </View>
    </View>
  );
}

const SCREEN_WIDTH = Dimensions.get('window').width;

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  map: { flex: 1 },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 14 },
  assetPinWrap: { alignItems: 'center', justifyContent: 'center' },
  assetAccuracyRing: {
    position: 'absolute', borderRadius: 999, borderWidth: 1, borderStyle: 'dashed',
  },
  assetMarkerGlyph: { fontSize: 13, lineHeight: 16 },
  assetMarker: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: theme.primary,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
  layerBar: {
    position: 'absolute', top: 14, left: 14, right: 14,
    flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 22, padding: 4, gap: 4,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12, shadowRadius: 4, elevation: 3,
  },
  layerBtn: { flex: 1, paddingVertical: 8, borderRadius: 18, alignItems: 'center' },
  layerBtnActive: { backgroundColor: theme.primary },
  layerText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  layerTextActive: { color: '#fff' },
  coverageBar: {
    position: 'absolute', top: 62, left: 14, right: 14,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(239,246,255,0.95)', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  coverageText: { fontSize: 11, color: theme.primary, fontWeight: '600' },
  filterContainer: {
    position: 'absolute', top: 12, left: 0, right: 0,
  },
  filterList: { paddingHorizontal: 12, gap: 8 },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0',
    marginRight: 8,
  },
  filterChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  filterText: { fontSize: 13, color: '#64748b', fontWeight: '500' },
  filterTextActive: { color: '#fff' },
  countBadge: {
    position: 'absolute', bottom: 24, alignSelf: 'center',
    backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },
  countText: { fontSize: 14, color: '#475569', fontWeight: '600' },
  marker: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
  markerEmoji: { fontSize: 16 },
});
