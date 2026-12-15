import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ScrollView, ActivityIndicator, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import api from '../../services/api';
import { useLanguage } from '../../i18n';
import {
  DEFAULT_COMPLAINT_RADIUS_M, haversineMeters, pointFromGeoJSON, getBrowserPosition,
} from '../../utils/geo';
import { useTheme } from '../../theme';

// Last-resort fallback when the master list cannot be fetched (offline).
// The authoritative list comes from /masters/public/complaint-categories.
const FALLBACK_CATEGORIES = [
  'Street Light Issue', 'Water Supply', 'Sanitation/Cleanliness',
  'Road Damage', 'Sign Board Missing', 'Garbage Overflow',
  'Electricity Issue', 'Security Concern', 'Other',
];

/**
 * Public complaint registration.
 *
 * When opened from a QR scan (params: assetId / qrCode / asset / qrLocation),
 * the complaint is linked to that asset and the reporter's DEVICE GPS must be
 * within the GIS-tagged radius (50 m) of the QR's tagged coordinates. The
 * backend re-validates this on submit — the live distance card here is UX.
 */
export default function RegisterComplaintScreen({ route, navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  const params = route?.params || {};
  const { assetId, qrCode, asset: assetParam, qrLocation, qrData } = params;

  const [assetInfo, setAssetInfo] = useState(assetParam || null);
  const [taggedPoint, setTaggedPoint] = useState(pointFromGeoJSON(qrLocation) || pointFromGeoJSON(assetParam?.location));
  const [radius, setRadius] = useState(params.radiusMeters || DEFAULT_COMPLAINT_RADIUS_M);
  const [eventId, setEventId] = useState(null);
  const [departmentId, setDepartmentId] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [pickedDepartment, setPickedDepartment] = useState('');

  const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterMobile, setReporterMobile] = useState('');
  const [deviceLocation, setDeviceLocation] = useState(null); // {latitude, longitude, accuracy}
  const [images, setImages] = useState([]); // ImagePicker assets {uri, fileName, mimeType}
  const [loading, setLoading] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

  const resolvedCode = qrCode
    || assetParam?.qrCode?.code
    || qrData?.code
    || (typeof qrData === 'string' && qrData.startsWith('QR-') ? qrData : null);

  // ── Load QR/asset context + masters ─────────────────────
  useEffect(() => {
    const loadContext = async () => {
      let evId = null;
      let depId = null;
      try {
        if (resolvedCode) {
          // Public scan endpoint — works without login, returns QR GPS + asset
          const res = await api.get(`/qr-codes/scan/${encodeURIComponent(resolvedCode)}`);
          const data = res.data?.data;
          if (data) {
            if (data.asset) setAssetInfo(data.asset);
            const point = pointFromGeoJSON(data.location) || pointFromGeoJSON(data.asset?.location);
            if (point) setTaggedPoint(point);
            if (data.complaintRadiusMeters) setRadius(data.complaintRadiusMeters);
            evId = data.event?._id || data.event;
            depId = data.asset?.department?._id || data.asset?.department;
          }
        } else if (assetParam?._id || assetId) {
          // Staff context (authenticated) — full asset record
          const res = await api.get(`/assets/${assetParam?._id || assetId}`);
          const asset = res.data?.data;
          if (asset) {
            setAssetInfo(asset);
            const point = pointFromGeoJSON(asset.location);
            if (point) setTaggedPoint(point);
            evId = asset.event?._id || asset.event;
            depId = asset.department?._id || asset.department;
          }
        }
      } catch (e) {
        // Public users cannot call /assets/:id — keep whatever was passed in
        console.log('Asset context fetch failed:', e?.response?.status || e?.message);
        if (assetParam) {
          evId = assetParam.event?._id || assetParam.event;
          depId = assetParam.department?._id || assetParam.department;
        }
      }

      try {
        if (!evId) {
          const evRes = await api.get('/events/public/active');
          const active = evRes.data?.data;
          evId = active?._id || (Array.isArray(active) ? active[0]?._id : null);
        }
        if (evId) {
          setEventId(evId);
          const catRes = await api.get('/masters/public/complaint-categories', { params: { event: evId } });
          const names = (catRes.data?.data || []).map(c => c.name).filter(Boolean);
          if (names.length > 0) setCategories(names);
          if (!depId) {
            const depRes = await api.get('/masters/public/departments', { params: { event: evId } });
            setDepartments(depRes.data?.data || []);
          }
        }
        if (depId) setDepartmentId(String(depId));
      } catch (e) {
        console.log('Master fetch failed, using fallback:', e?.message);
      }
    };
    loadContext();
    // Capture the reporter's own GPS up front — never the asset's location
    getCurrentLocation();
  }, [resolvedCode, assetId]);

  // ── Device GPS (the reporter's position, NOT the asset's) ─
  const getCurrentLocation = async () => {
    setFetchingLocation(true);
    try {
      // expo-location is native-only — on web use the browser Geolocation API,
      // otherwise every call fails and the complaint can never be submitted.
      if (Platform.OS === 'web') {
        const pos = await getBrowserPosition();
        setDeviceLocation({ ...pos });
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('permissionRequired'), t('locationPermissionNeeded'));
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setDeviceLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        accuracy: loc.coords.accuracy,
      });
    } catch (error) {
      // Explain the real reason instead of a generic failure
      const code = error?.code;
      const message = code === 'INSECURE_CONTEXT'
        ? 'Location is only available on an HTTPS (secure) address. Open this page over HTTPS and try again.'
        : code === 'PERMISSION_DENIED'
          ? 'Location permission is blocked. Allow Location for this site in your browser settings, then try again.'
          : code === 'UNSUPPORTED'
            ? 'This browser cannot provide your location.'
            : code === 'TIMEOUT'
              ? 'Getting your location took too long. Move to an open area and try again.'
              : t('failedGetLocation');
      Alert.alert(t('error'), message);
    } finally {
      setFetchingLocation(false);
    }
  };

  // Live distance between the reporter and the GIS-tagged QR point
  const distance = useMemo(() => {
    if (!taggedPoint || !deviceLocation) return null;
    return haversineMeters(
      taggedPoint.latitude, taggedPoint.longitude,
      deviceLocation.latitude, deviceLocation.longitude
    );
  }, [taggedPoint, deviceLocation]);

  const withinRange = distance != null && distance <= radius;
  const linkedAssetId = assetInfo?._id || assetId || null;
  const effectiveDepartment = departmentId || pickedDepartment;

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('permissionRequired'), t('galleryPermissionNeeded'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.7, allowsMultipleSelection: true, selectionLimit: 3,
    });
    if (!result.canceled) {
      setImages([...images, ...result.assets].slice(0, 3));
    }
  };

  const handleSubmit = async () => {
    if (!category) { Alert.alert(t('error'), t('selectCategoryError')); return; }
    if (!description.trim()) { Alert.alert(t('error'), t('describeIssueError')); return; }
    if (!reporterName.trim() || !reporterMobile.trim()) {
      Alert.alert(t('error'), t('nameMobileRequired')); return;
    }
    if (!/^[0-9]{10}$/.test(reporterMobile.trim())) {
      Alert.alert(t('error'), t('invalidMobile')); return;
    }
    if (!effectiveDepartment) { Alert.alert(t('error'), t('departmentRequired')); return; }
    if (!deviceLocation) { Alert.alert(t('locationRequiredTitle'), t('provideLocationError')); return; }

    // 50 m rule — client-side gate (backend re-checks and is authoritative)
    if (linkedAssetId && taggedPoint && !withinRange) {
      Alert.alert(
        t('outOfRangeTitle'),
        `${Math.round(distance)} m ${t('fromAsset')}.\n${t('maxDistance')}: ${radius} m.\n\n${t('moveCloser')}`
      );
      return;
    }

    setLoading(true);
    try {
      // Multipart so photos upload as real files (field name 'attachments')
      const form = new FormData();
      form.append('complainantName', reporterName.trim());
      form.append('complainantMobile', reporterMobile.trim());
      form.append('department', effectiveDepartment);
      form.append('category', category);
      form.append('description', description.trim());
      form.append('source', 'MOBILE');
      if (eventId) form.append('event', eventId);
      if (linkedAssetId) form.append('asset', linkedAssetId);
      form.append('userLocation', JSON.stringify(deviceLocation));
      images.forEach((img, i) => {
        form.append('attachments', {
          uri: img.uri,
          name: img.fileName || `complaint_${Date.now()}_${i}.jpg`,
          type: img.mimeType || 'image/jpeg',
        });
      });

      const response = await api.post('/complaints/public', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (response.data.success) {
        const complaintNumber = response.data.data?.complaintNumber || response.data.data?._id;
        Alert.alert(
          t('complaintRegistered'),
          `${t('complaintRegisteredMsg')}\nID: ${complaintNumber}\n\n${t('trackInSection')}`,
          [{ text: t('ok'), onPress: () => {
            setCategory(''); setDescription(''); setReporterName('');
            setReporterMobile(''); setImages([]);
            if (navigation.canGoBack()) navigation.goBack();
            else navigation.navigate('Track');
          }}]
        );
      }
    } catch (error) {
      const data = error.response?.data;
      if (data?.code === 'OUT_OF_RANGE') {
        Alert.alert(t('outOfRangeTitle'), data.message || t('moveCloser'));
      } else if (data?.code === 'LOCATION_REQUIRED') {
        Alert.alert(t('locationRequiredTitle'), data.message || t('provideLocationError'));
      } else {
        Alert.alert(t('error'), data?.message || t('failedRegisterComplaint'));
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Proximity status card ───────────────────────────────
  const renderProximity = () => {
    if (!linkedAssetId) return null;
    if (!taggedPoint) {
      return (
        <View style={[styles.proximityBox, { backgroundColor: '#fffbeb', borderColor: '#fcd34d' }]}>
          <Ionicons name="time" size={18} color="#b45309" />
          <Text style={[styles.proximityText, { color: '#b45309' }]}>{t('gisPendingNoVerify')}</Text>
        </View>
      );
    }
    if (distance == null) {
      return (
        <View style={[styles.proximityBox, { backgroundColor: '#fffbeb', borderColor: '#fcd34d' }]}>
          <Ionicons name="navigate" size={18} color="#b45309" />
          <Text style={[styles.proximityText, { color: '#b45309' }]}>
            {t('enableLocationToVerify')} ({t('maxDistance')}: {radius} m)
          </Text>
        </View>
      );
    }
    return (
      <View style={[
        styles.proximityBox,
        withinRange
          ? { backgroundColor: '#f0fdf4', borderColor: '#86efac' }
          : { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
      ]}>
        <Ionicons
          name={withinRange ? 'checkmark-circle' : 'alert-circle'}
          size={20}
          color={withinRange ? '#16a34a' : '#dc2626'}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.proximityDistance, { color: withinRange ? '#166534' : '#991b1b' }]}>
            {Math.round(distance)} m {t('fromAsset')} · {t('maxDistance')}: {radius} m
          </Text>
          <Text style={[styles.proximityText, { color: withinRange ? '#16a34a' : '#dc2626' }]}>
            {withinRange ? t('withinRange') : `${t('outsideRange')} — ${t('moveCloser')}`}
          </Text>
        </View>
      </View>
    );
  };

  const submitBlocked = loading || (linkedAssetId && taggedPoint && deviceLocation && !withinRange);

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      {/* QR / asset context */}
      {linkedAssetId && assetInfo && (
        <View style={styles.assetBanner}>
          <View style={styles.assetBannerHeader}>
            <Ionicons name="qr-code" size={18} color={theme.primary} />
            <Text style={styles.assetBannerTitle}>{t('qrAssetInfo')}</Text>
          </View>
          <Text style={styles.assetBannerName}>{assetInfo.name || assetInfo.assetType?.replace(/_/g, ' ')}</Text>
          {!!assetInfo.assetId && <Text style={styles.assetBannerMeta}>ID: {assetInfo.assetId}</Text>}
          {!!assetInfo.address?.text && <Text style={styles.assetBannerMeta}>{assetInfo.address.text}</Text>}
          {taggedPoint && (
            <Text style={styles.assetBannerCoords}>
              📍 {taggedPoint.latitude.toFixed(6)}, {taggedPoint.longitude.toFixed(6)}
            </Text>
          )}
        </View>
      )}

      {/* Live proximity verification */}
      {renderProximity()}

      <View style={styles.section}>
        <Text style={styles.label}>{t('category')} *</Text>
        <View style={styles.categoryGrid}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[styles.catChip, category === cat && styles.catChipActive]}
              onPress={() => setCategory(cat)}
            >
              <Text style={[styles.catText, category === cat && styles.catTextActive]}>{cat}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Department picker only when not derived from the scanned asset */}
      {!departmentId && departments.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.label}>{t('department')} *</Text>
          <View style={styles.categoryGrid}>
            {departments.map((dep) => (
              <TouchableOpacity
                key={dep._id}
                style={[styles.catChip, pickedDepartment === dep._id && styles.catChipActive]}
                onPress={() => setPickedDepartment(dep._id)}
              >
                <Text style={[styles.catText, pickedDepartment === dep._id && styles.catTextActive]}>{dep.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.label}>{t('description')} *</Text>
        <TextInput
          style={styles.textArea}
          placeholder={t('describeIssue')}
          value={description}
          onChangeText={setDescription}
          multiline numberOfLines={4} textAlignVertical="top"
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('yourName')} *</Text>
        <TextInput
          style={styles.input}
          placeholder={t('namePlaceholder')}
          value={reporterName}
          onChangeText={setReporterName}
          placeholderTextColor="#94a3b8"
        />
        <Text style={[styles.label, { marginTop: 12 }]}>{t('mobileNumber')} *</Text>
        <TextInput
          style={styles.input}
          placeholder={t('mobilePlaceholder')}
          value={reporterMobile}
          onChangeText={setReporterMobile}
          keyboardType="phone-pad" maxLength={10}
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('location')} *</Text>
        {deviceLocation ? (
          <View style={styles.locationBox}>
            <Ionicons name="location" size={18} color="#22c55e" />
            <Text style={styles.locationText}>
              {deviceLocation.latitude.toFixed(5)}, {deviceLocation.longitude.toFixed(5)}
              {deviceLocation.accuracy ? ` (±${Math.round(deviceLocation.accuracy)} m)` : ''}
            </Text>
          </View>
        ) : null}
        <TouchableOpacity style={styles.locationBtn} onPress={getCurrentLocation} disabled={fetchingLocation}>
          {fetchingLocation ? (
            <ActivityIndicator color={theme.primary} />
          ) : (
            <>
              <Ionicons name="navigate" size={18} color={theme.primary} />
              <Text style={styles.locationBtnText}>{deviceLocation ? t('updateLocation') : t('getCurrentLocation')}</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('photosOptional')}</Text>
        <TouchableOpacity style={styles.photoBtn} onPress={pickImage}>
          <Ionicons name="images" size={20} color={theme.primary} />
          <Text style={styles.photoBtnText}>{t('attachPhotos')} ({images.length}/3)</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[styles.submitBtn, submitBlocked && styles.disabledBtn]}
        onPress={handleSubmit}
        disabled={submitBlocked}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.submitBtnText}>{t('submitComplaint')}</Text>
        )}
      </TouchableOpacity>
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', padding: 12 },
  section: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  label: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 8 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc',
  },
  catChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  catText: { fontSize: 12, color: '#64748b' },
  catTextActive: { color: '#fff', fontWeight: '600' },
  assetBanner: {
    backgroundColor: theme.soft, borderRadius: 12, padding: 14, marginBottom: 12,
    borderWidth: 1, borderColor: '#bfdbfe',
  },
  assetBannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  assetBannerTitle: { fontSize: 13, fontWeight: '700', color: theme.primary },
  assetBannerName: { fontSize: 15, fontWeight: '600', color: '#1e293b' },
  assetBannerMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  assetBannerCoords: { fontSize: 11, color: '#64748b', marginTop: 4, fontVariant: ['tabular-nums'] },
  proximityBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 12,
  },
  proximityDistance: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  proximityText: { fontSize: 12, lineHeight: 17, flex: 1 },
  input: {
    backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1,
    borderColor: '#e2e8f0', padding: 12, fontSize: 14, color: '#1e293b',
  },
  textArea: {
    backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1,
    borderColor: '#e2e8f0', padding: 12, fontSize: 14,
    color: '#1e293b', minHeight: 100,
  },
  locationBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#f0fdf4', padding: 10, borderRadius: 8, marginBottom: 8,
  },
  locationText: { fontSize: 13, color: '#166534' },
  locationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 12, borderRadius: 8,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: theme.soft,
  },
  locationBtnText: { fontSize: 14, color: theme.primary, fontWeight: '600' },
  photoBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingVertical: 12, borderRadius: 8,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc',
  },
  photoBtnText: { fontSize: 14, color: theme.primary, fontWeight: '600' },
  submitBtn: {
    backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 16,
    alignItems: 'center', marginTop: 8,
  },
  submitBtnText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  disabledBtn: { opacity: 0.5 },
});
