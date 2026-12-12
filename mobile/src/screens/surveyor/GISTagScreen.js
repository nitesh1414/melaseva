import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ScrollView, ActivityIndicator, Linking, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '../../services/api';
import { getBrowserPosition } from '../../utils/geo';
import { useLanguage, openGoogleTranslate } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';
import { useTheme } from '../../theme';

/**
 * GIS tagging flow:
 *   QR printed & pasted on asset → user scans it here → asset loads →
 *   capture GPS → type a short address → Save GIS Tag.
 *
 * Accepts route params: { assetId } | { code } | { qrData: { id, code, assetId } }
 */
export default function GISTagScreen({ route, navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t, language } = useLanguage();
  const params = route.params || {};
  const [asset, setAsset] = useState(null);
  // QR not bound to an asset yet — staff can still tag the QR itself
  const [qrInfo, setQrInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [shortAddress, setShortAddress] = useState('');
  const [saving, setSaving] = useState(false);

  // Header: language switcher
  useEffect(() => {
    navigation.setOptions({
      title: t('gisTagAsset'),
      headerRight: () => <LanguageSelector color="#fff" />,
    });
  }, [navigation, t]);

  const resolveAsset = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const mongoId = params.assetId || params.qrData?.id;
      const code = params.code || params.qrData?.code;
      let data = null;
      let qrOnly = null;

      if (mongoId && String(mongoId).match(/^[a-f\d]{24}$/i)) {
        const res = await api.get(`/assets/${mongoId}`);
        if (res.data.success) data = res.data.data;
      } else if (code) {
        const res = await api.get(`/qr-codes/scan/${encodeURIComponent(code)}`);
        if (res.data.success && res.data.data?.asset) {
          // Fetch the full authenticated asset for editing
          try {
            const full = await api.get(`/assets/${res.data.data.asset._id}`);
            data = full.data.success ? full.data.data : res.data.data.asset;
          } catch (e) {
            data = res.data.data.asset;
          }
        } else if (res.data.success) {
          // QR exists but is not bound to an asset — tag the QR itself
          const d = res.data.data;
          qrOnly = {
            code: d.qrCode?.code || code,
            poleNumber: d.qrCode?.poleNumber,
            location: d.location,
            address: d.label?.address,
            tagged: d.gisTagged,
          };
        }
      }

      if (!data && !qrOnly) {
        setLoadError('Asset not found for this QR code');
      } else if (data) {
        setAsset(data);
        setQrInfo(null);
        // Pre-fill existing values when re-tagging
        if (data.location?.coordinates?.length === 2) {
          setCoords({ latitude: data.location.coordinates[1], longitude: data.location.coordinates[0] });
        }
        setShortAddress(data.gisTag?.address || data.address?.text || '');
      } else {
        setQrInfo(qrOnly);
        if (qrOnly.location?.coordinates?.length === 2) {
          setCoords({ latitude: qrOnly.location.coordinates[1], longitude: qrOnly.location.coordinates[0] });
        }
        setShortAddress(qrOnly.address || '');
      }
    } catch (error) {
      setLoadError(error.response?.data?.message || 'Failed to load asset');
    } finally {
      setLoading(false);
    }
  }, [params.assetId, params.code, params.qrData]);

  useEffect(() => { resolveAsset(); }, [resolveAsset]);

  const captureGPS = async () => {
    setCapturing(true);
    try {
      // expo-location is native-only — on web fall back to the browser API
      if (Platform.OS === 'web') {
        const pos = await getBrowserPosition();
        setCoords({ latitude: pos.latitude, longitude: pos.longitude });
        setAccuracy(pos.accuracy);
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('error'), 'Location permission is needed to GIS-tag the asset.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setAccuracy(loc.coords.accuracy);
    } catch (error) {
      const code = error?.code;
      Alert.alert(t('error'),
        code === 'INSECURE_CONTEXT'
          ? 'Location is only available on an HTTPS (secure) address. Open this page over HTTPS and retry.'
          : code === 'PERMISSION_DENIED'
            ? 'Location permission is blocked. Allow Location for this site, then retry.'
            : 'Failed to capture GPS. Move to an open area and retry.');
    } finally {
      setCapturing(false);
    }
  };

  const handleSave = async () => {
    if (!coords) {
      Alert.alert(t('error'), t('captureLocation'));
      return;
    }
    if (!shortAddress.trim()) {
      Alert.alert(t('error'), `${t('shortAddress')} — ${t('shortAddressHint')}`);
      return;
    }
    setSaving(true);
    try {
      // Bound QR → tag via the asset; unbound QR → tag the QR itself
      const endpoint = asset
        ? `/assets/${asset._id}/gis-tag`
        : `/qr-codes/${encodeURIComponent(qrInfo.code)}/gis-tag`;
      const res = await api.put(endpoint, {
        latitude: coords.latitude,
        longitude: coords.longitude,
        gpsAccuracy: accuracy || undefined,
        address: { text: shortAddress.trim() },
      });
      if (res.data.success) {
        Alert.alert(t('success'), `${t('gisTagged')} ✅`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    } catch (error) {
      Alert.alert(t('error'), error.response?.data?.message || 'Failed to save GIS tag');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>;
  }

  if (loadError || (!asset && !qrInfo)) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle" size={48} color="#f59e0b" />
        <Text style={styles.errorText}>{loadError || 'Asset not found'}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={resolveAsset}>
          <Text style={styles.retryText}>{t('refresh')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.retryBtn, { backgroundColor: '#64748b' }]} onPress={() => navigation.goBack()}>
          <Text style={styles.retryText}>{t('back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const alreadyTagged = asset ? asset.gisTag?.tagged : qrInfo?.tagged;

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      {/* Unbound QR card (pole-only) */}
      {!asset && qrInfo && (
        <View style={styles.assetCard}>
          <View style={styles.assetHeader}>
            <View style={styles.assetIcon}>
              <Ionicons name="qr-code" size={26} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.assetName}>Pole #{qrInfo.poleNumber || '—'}</Text>
              <Text style={styles.assetId}>{qrInfo.code}</Text>
              <Text style={styles.assetMeta}>{t('qrOnlyHint')}</Text>
            </View>
            <View style={[styles.tagBadge, { backgroundColor: alreadyTagged ? '#dcfce7' : '#fef3c7' }]}>
              <Text style={[styles.tagBadgeText, { color: alreadyTagged ? '#166534' : '#92400e' }]}>
                {alreadyTagged ? t('gisTagged') : t('gisPending')}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Asset card */}
      {asset && (
      <View style={styles.assetCard}>
        <View style={styles.assetHeader}>
          <View style={styles.assetIcon}>
            <Ionicons name="cube" size={26} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.assetName}>{asset.name || asset.assetType?.replace(/_/g, ' ')}</Text>
            <Text style={styles.assetId}>{asset.assetId}</Text>
            <Text style={styles.assetMeta}>
              {asset.assetType?.replace(/_/g, ' ')}{asset.poleNumber ? ` · ${asset.poleNumber}` : ''}
            </Text>
          </View>
          <View style={[styles.tagBadge, { backgroundColor: alreadyTagged ? '#dcfce7' : '#fef3c7' }]}>
            <Text style={[styles.tagBadgeText, { color: alreadyTagged ? '#166534' : '#92400e' }]}>
              {alreadyTagged ? t('gisTagged') : t('gisPending')}
            </Text>
          </View>
        </View>
        {asset.description ? (
          <Text style={styles.assetDesc}>{asset.description}</Text>
        ) : null}
        <TouchableOpacity
          onPress={() => openGoogleTranslate(
            `${asset.name || ''}\n${asset.assetType || ''}\n${asset.description || ''}`,
            language === 'en' ? 'hi' : language
          )}
          style={styles.translateLink}
        >
          <Ionicons name="language" size={14} color={theme.primary} />
          <Text style={styles.translateLinkText}>{t('translateWithGoogle')}</Text>
        </TouchableOpacity>
      </View>
      )}

      {/* Step 1: GPS */}
      <View style={styles.section}>
        <Text style={styles.stepTitle}>① {t('location')} (GPS) *</Text>
        {coords ? (
          <View style={styles.gpsBox}>
            <Ionicons name="location" size={20} color="#22c55e" />
            <View style={{ flex: 1 }}>
              <Text style={styles.gpsCoords}>
                {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
              </Text>
              {accuracy != null && (
                <Text style={styles.gpsAccuracy}>{t('gpsAccuracy')}: ±{Math.round(accuracy)} {t('meters')}</Text>
              )}
            </View>
            <TouchableOpacity onPress={() => Linking.openURL(`https://maps.google.com/maps?q=${coords.latitude},${coords.longitude}`)}>
              <Ionicons name="map-outline" size={22} color={theme.primary} />
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.hint}>{t('noLocation')}</Text>
        )}
        <TouchableOpacity style={styles.gpsBtn} onPress={captureGPS} disabled={capturing}>
          {capturing ? <ActivityIndicator color={theme.primary} /> : (
            <>
              <Ionicons name="navigate" size={18} color={theme.primary} />
              <Text style={styles.gpsBtnText}>{coords ? t('updateLocation') : t('captureLocation')}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Step 2: short address */}
      <View style={styles.section}>
        <Text style={styles.stepTitle}>② {t('shortAddress')} *</Text>
        <TextInput
          style={styles.input}
          placeholder={t('shortAddressHint')}
          value={shortAddress}
          onChangeText={setShortAddress}
          maxLength={200}
          placeholderTextColor="#94a3b8"
        />
        <Text style={styles.charCount}>{shortAddress.length}/200</Text>
      </View>

      {/* Save */}
      <TouchableOpacity style={[styles.saveBtn, saving && styles.disabled]} onPress={handleSave} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : (
          <>
            <Ionicons name="checkmark-circle" size={22} color="#fff" />
            <Text style={styles.saveBtnText}>{t('saveGisTag')}</Text>
          </>
        )}
      </TouchableOpacity>
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', padding: 12 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc' },
  errorText: { fontSize: 15, color: '#64748b', marginTop: 12, textAlign: 'center' },
  retryBtn: { backgroundColor: theme.primary, paddingHorizontal: 28, paddingVertical: 10, borderRadius: 8, marginTop: 12 },
  retryText: { color: '#fff', fontWeight: '600' },
  assetCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  assetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  assetIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.soft, justifyContent: 'center', alignItems: 'center' },
  assetName: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  assetId: { fontSize: 12, fontFamily: 'monospace', color: theme.primary, marginTop: 2 },
  assetMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  tagBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  tagBadgeText: { fontSize: 10, fontWeight: 'bold' },
  assetDesc: { fontSize: 13, color: '#64748b', marginTop: 10 },
  translateLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  translateLinkText: { fontSize: 12, color: theme.primary, fontWeight: '600' },
  section: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  stepTitle: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 10 },
  gpsBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f0fdf4', padding: 12, borderRadius: 8, marginBottom: 10 },
  gpsCoords: { fontSize: 13, fontFamily: 'monospace', color: '#166534', fontWeight: '600' },
  gpsAccuracy: { fontSize: 11, color: '#16a34a', marginTop: 2 },
  hint: { fontSize: 13, color: '#94a3b8', marginBottom: 10 },
  gpsBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: theme.soft,
  },
  gpsBtnText: { fontSize: 14, color: theme.primary, fontWeight: '600' },
  input: {
    backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1,
    borderColor: '#e2e8f0', padding: 12, fontSize: 14, color: '#1e293b',
  },
  charCount: { fontSize: 11, color: '#94a3b8', textAlign: 'right', marginTop: 4 },
  saveBtn: {
    flexDirection: 'row', backgroundColor: '#16a34a', borderRadius: 12,
    paddingVertical: 16, alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4,
  },
  saveBtnText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  disabled: { opacity: 0.7 },
});
