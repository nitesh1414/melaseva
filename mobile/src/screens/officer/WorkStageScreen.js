import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  ScrollView, ActivityIndicator, Image, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '../../services/api';
import { getBrowserPosition } from '../../utils/geo';
import {
  buildStampLines, formatCoords, formatTimestamp,
} from '../../utils/stamp';
import CameraCapture from '../../components/CameraCapture';
import { useLanguage } from '../../i18n';
import { useTheme } from '../../theme';

/**
 * Assigned-work stage screen (mobile staff).
 *
 * Stage selected by the caller: START_WORK | COMPLETE | REASSIGN | REJECT.
 * Every stage requires:
 *   • a written reason (logged),
 *   • at least one photo captured live from the CAMERA (no gallery),
 *     stamped on the image with GIS coordinates + asset/QR + complaint info,
 *   • the device GPS at the moment of the action.
 * REASSIGN additionally requires the destination department.
 */

const STAGE_CONFIG = {
  START_WORK: {
    title: 'Start Work', icon: 'play-circle', color: '#f59e0b',
    reasonLabel: 'Why are you starting now? (logged)',
    reasonPlaceholder: 'e.g. Reached the site, inspected the pole',
    cta: 'Start Work & Log',
  },
  COMPLETE: {
    title: 'Complete Work', icon: 'checkmark-done-circle', color: '#16a34a',
    reasonLabel: 'What was done? (logged)',
    reasonPlaceholder: 'e.g. Replaced the 90W LED bulb and tested',
    cta: 'Complete & Log',
  },
  REASSIGN: {
    title: 'Assign to Another Department', icon: 'swap-horizontal', color: '#6366f1',
    reasonLabel: 'Why does another department need this? (logged)',
    reasonPlaceholder: 'e.g. This is a water pipeline issue, not electrical',
    cta: 'Reassign & Log',
  },
  REJECT: {
    title: 'Reject', icon: 'close-circle', color: '#ef4444',
    reasonLabel: 'Why are you rejecting this? (logged)',
    reasonPlaceholder: 'e.g. Duplicate of complaint already closed',
    cta: 'Reject & Log',
  },
};

export default function WorkStageScreen({ route, navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  const { complaint, action = 'START_WORK' } = route.params || {};
  const cfg = STAGE_CONFIG[action] || STAGE_CONFIG.START_WORK;

  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [departments, setDepartments] = useState([]);
  const [toDepartment, setToDepartment] = useState('');
  const [photos, setPhotos] = useState([]);
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [address, setAddress] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const stampViewRef = useRef(null);

  // ── GPS + reverse-geocoded address for the stamp ──
  const captureGPS = useCallback(async () => {
    setLocating(true);
    try {
      let pos;
      if (Platform.OS === 'web') {
        pos = await getBrowserPosition();
      } else {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(t('permissionRequired'), 'Location is needed to stamp the evidence photo.');
          return;
        }
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        pos = { latitude: loc.coords.latitude, longitude: loc.coords.longitude, accuracy: loc.coords.accuracy };
      }
      setCoords({ latitude: pos.latitude, longitude: pos.longitude });
      setAccuracy(pos.accuracy ?? null);
      // Best-effort reverse geocode for the stamp's address line
      try {
        if (Platform.OS !== 'web') {
          const geo = await Location.reverseGeocodeAsync({ latitude: pos.latitude, longitude: pos.longitude });
          const g = geo?.[0];
          if (g) setAddress([g.name, g.street, g.district || g.subregion].filter(Boolean).join(', '));
        }
      } catch (e) { /* address is optional */ }
    } catch (e) {
      Alert.alert(t('error'), e?.code === 'INSECURE_CONTEXT'
        ? 'Location needs an HTTPS connection. Open the app over HTTPS and retry.'
        : 'Could not read your location. Move to an open area and retry.');
    } finally {
      setLocating(false);
    }
  }, [t]);

  useEffect(() => { captureGPS(); }, [captureGPS]);

  // ── Load departments for REASSIGN ──
  useEffect(() => {
    if (action !== 'REASSIGN') return;
    (async () => {
      try {
        const evId = complaint?.event?._id || complaint?.event;
        const res = await api.get('/masters/public/departments', { params: { event: evId } });
        const list = res.data?.data || [];
        const current = String(complaint?.department?._id || complaint?.department || '');
        setDepartments(list.filter((d) => String(d._id) !== current));
      } catch (e) {
        console.log('departments load failed:', e?.message);
      }
    })();
  }, [action, complaint]);

  // ── Stamp content shown on (and baked into) the photo ──
  const stampData = () => ({
    title: 'GIS EVIDENCE',
    subtitle: cfg.title,
    lines: buildStampLines({
      complaintNumber: complaint?.complaintNumber,
      assetName: complaint?.asset?.name,
      assetId: complaint?.asset?.assetId,
      qrCode: complaint?.asset?.qrCode?.code || complaint?.qrCode,
      poleNumber: complaint?.asset?.poleNumber,
      address,
      action,
    }),
    latitude: coords?.latitude,
    longitude: coords?.longitude,
    accuracy,
    address,
  });

  const handleCapture = (shot) => {
    setPhotos((p) => [...p, shot].slice(0, 3));
  };

  const removePhoto = (i) => setPhotos((p) => p.filter((_, idx) => idx !== i));

  const submit = async () => {
    if (!reason.trim()) {
      Alert.alert(t('error'), 'A reason is required for every stage — it is recorded in the log.');
      return;
    }
    if (action === 'REASSIGN' && !toDepartment) {
      Alert.alert(t('error'), 'Select the department to reassign this work to.');
      return;
    }
    if (photos.length === 0) {
      Alert.alert(t('error'), 'At least one camera photo is required as evidence.');
      return;
    }
    if (!coords) {
      Alert.alert(t('error'), 'Capture your GPS location first — evidence must be geo-tagged.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('action', action);
      fd.append('reason', reason.trim());
      if (remarks.trim()) fd.append('remarks', remarks.trim());
      if (action === 'REASSIGN') fd.append('toDepartment', toDepartment);
      fd.append('latitude', String(coords.latitude));
      fd.append('longitude', String(coords.longitude));
      if (accuracy != null) fd.append('gpsAccuracy', String(accuracy));

      const meta = [];
      photos.forEach((p, i) => {
        // Camera-captured only — the component has no gallery path at all
        const name = `evidence_${Date.now()}_${i}.jpg`;
        fd.append('photos', {
          uri: Platform.OS === 'web' ? p.uri : p.uri,
          name,
          type: 'image/jpeg',
        });
        meta.push({
          latitude: p.latitude ?? coords.latitude,
          longitude: p.longitude ?? coords.longitude,
          accuracy: p.accuracy ?? accuracy,
          address: p.address || address,
          source: 'CAMERA',
        });
      });
      fd.append('photoMeta', JSON.stringify(meta));

      const res = await api.put(`/complaints/${complaint._id}/work`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        Alert.alert('Logged ✅', `${cfg.title} recorded with reason and ${photos.length} geo-stamped photo(s).`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    } catch (error) {
      const code = error.response?.data?.code;
      Alert.alert(t('error'), error.response?.data?.message
        || (code === 'CAMERA_ONLY' ? 'Evidence must come from the camera.' : 'Failed to record the stage.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      {/* Stage header */}
      <View style={[styles.stageHeader, { borderLeftColor: cfg.color }]}>
        <Ionicons name={cfg.icon} size={30} color={cfg.color} />
        <View style={{ flex: 1 }}>
          <Text style={styles.stageTitle}>{cfg.title}</Text>
          <Text style={styles.stageSub}>
            {complaint?.complaintNumber} · {complaint?.category}
          </Text>
        </View>
      </View>

      {/* Asset context */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Work item</Text>
        <Text style={styles.assetName}>{complaint?.asset?.name || 'Complaint'}</Text>
        {complaint?.asset?.assetId ? <Text style={styles.assetMeta}>{complaint.asset.assetId}</Text> : null}
        <Text style={styles.desc}>{complaint?.description}</Text>
      </View>

      {/* GPS for the stamp */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>① Location stamp *</Text>
        {locating ? (
          <View style={styles.row}><ActivityIndicator color={theme.primary} /><Text style={styles.hint}>Reading GPS…</Text></View>
        ) : coords ? (
          <>
            <Text style={styles.coords}>{formatCoords(coords.latitude, coords.longitude)}</Text>
            <Text style={styles.hint}>
              {accuracy != null ? `Accuracy ±${Math.round(accuracy)} m` : 'Accuracy unknown'}
              {address ? ` · ${address}` : ''}
            </Text>
          </>
        ) : (
          <Text style={styles.warnText}>No GPS yet — required for the geo-stamp.</Text>
        )}
        <TouchableOpacity style={styles.ghostBtn} onPress={captureGPS} disabled={locating}>
          <Ionicons name="navigate" size={16} color={theme.primary} />
          <Text style={styles.ghostBtnText}>{coords ? 'Refresh GPS' : 'Capture GPS'}</Text>
        </TouchableOpacity>
      </View>

      {/* Reassign target */}
      {action === 'REASSIGN' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>② Destination department *</Text>
          {departments.length === 0 ? (
            <Text style={styles.hint}>No other departments available for this event.</Text>
          ) : (
            <View style={styles.chips}>
              {departments.map((d) => (
                <TouchableOpacity
                  key={d._id}
                  style={[styles.chip, toDepartment === d._id && styles.chipActive]}
                  onPress={() => setToDepartment(d._id)}
                >
                  <Text style={[styles.chipText, toDepartment === d._id && styles.chipTextActive]}>
                    {d.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Reason + remarks */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{action === 'REASSIGN' ? '③' : '②'} {cfg.reasonLabel} *</Text>
        <TextInput
          style={styles.input}
          placeholder={cfg.reasonPlaceholder}
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={300}
          placeholderTextColor="#94a3b8"
        />
        <Text style={styles.charCount}>{reason.length}/300</Text>
        <TextInput
          style={[styles.input, { marginTop: 8 }]}
          placeholder="Additional remarks (optional)"
          value={remarks}
          onChangeText={setRemarks}
          maxLength={300}
          placeholderTextColor="#94a3b8"
        />
      </View>

      {/* Camera evidence */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {action === 'REASSIGN' ? '④' : '③'} Photo evidence * <Text style={styles.requiredNote}>(camera only)</Text>
        </Text>
        <Text style={styles.hint}>
          Each photo is stamped with GPS coordinates, asset/QR and complaint number.
          Gallery uploads are not accepted.
        </Text>
        <View style={styles.photoRow}>
          {photos.map((p, i) => (
            <View key={i} style={styles.photoWrap}>
              <Image source={{ uri: p.uri }} style={styles.photo} />
              <TouchableOpacity style={styles.photoRemove} onPress={() => removePhoto(i)}>
                <Ionicons name="close" size={14} color="#fff" />
              </TouchableOpacity>
              <View style={styles.photoTag}>
                <Text style={styles.photoTagText}>GIS ✓</Text>
              </View>
            </View>
          ))}
          {photos.length < 3 && (
            <TouchableOpacity style={styles.addPhoto} onPress={() => setCameraOpen(true)}>
              <Ionicons name="camera" size={26} color={theme.primary} />
              <Text style={styles.addPhotoText}>Capture</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Submit */}
      <TouchableOpacity
        style={[styles.submit, { backgroundColor: cfg.color }, submitting && { opacity: 0.7 }]}
        onPress={submit}
        disabled={submitting}
      >
        {submitting ? <ActivityIndicator color="#fff" /> : (
          <>
            <Ionicons name={cfg.icon} size={20} color="#fff" />
            <Text style={styles.submitText}>{cfg.cta}</Text>
          </>
        )}
      </TouchableOpacity>
      <View style={{ height: 40 }} />

      {/* Camera sheet — the ONLY way to add evidence */}
      <CameraCapture
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCapture}
        getStampData={stampData}
        maxPhotos={3}
        photoCount={photos.length}
      />
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc', padding: 12 },
  stageHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff',
    borderRadius: 12, padding: 16, borderLeftWidth: 4, marginBottom: 12,
  },
  stageTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  stageSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8 },
  requiredNote: { fontSize: 11, color: '#ef4444', fontWeight: '600' },
  assetName: { fontSize: 15, fontWeight: '600', color: '#1e293b' },
  assetMeta: { fontSize: 12, color: theme.primary, fontFamily: 'monospace', marginTop: 2 },
  desc: { fontSize: 13, color: '#64748b', marginTop: 8, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coords: { fontSize: 13, fontFamily: 'monospace', fontWeight: '600', color: '#166534' },
  hint: { fontSize: 12, color: '#64748b', marginTop: 4, lineHeight: 17 },
  warnText: { fontSize: 12, color: '#b45309' },
  ghostBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: 10, paddingVertical: 10, borderRadius: 8,
    borderWidth: 1, borderColor: '#bfdbfe', backgroundColor: theme.soft,
  },
  ghostBtnText: { color: theme.primary, fontWeight: '600', fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  chipActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
  chipText: { fontSize: 13, color: '#475569', fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  input: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 8, padding: 12, fontSize: 14, color: '#1e293b', minHeight: 44,
  },
  charCount: { fontSize: 10, color: '#94a3b8', textAlign: 'right', marginTop: 2 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  photoWrap: { position: 'relative' },
  photo: { width: 92, height: 92, borderRadius: 8 },
  photoRemove: {
    position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#ef4444', justifyContent: 'center', alignItems: 'center',
  },
  photoTag: {
    position: 'absolute', bottom: 4, left: 4, backgroundColor: 'rgba(22,163,74,0.92)',
    paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4,
  },
  photoTagText: { color: '#fff', fontSize: 8, fontWeight: 'bold' },
  addPhoto: {
    width: 92, height: 92, borderRadius: 8, borderWidth: 2, borderStyle: 'dashed',
    borderColor: '#bfdbfe', backgroundColor: theme.soft,
    justifyContent: 'center', alignItems: 'center', gap: 4,
  },
  addPhotoText: { fontSize: 11, color: theme.primary, fontWeight: '600' },
  submit: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 16, borderRadius: 12,
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
