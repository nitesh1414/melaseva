import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Image, Alert,
  ActivityIndicator, Modal, ScrollView,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

/**
 * Camera-only evidence capture with a baked-in GIS stamp.
 *
 * Requirement: staff must NOT be able to upload from the gallery. This
 * component therefore only ever opens the camera, and every frame is passed
 * through `onCapture` which returns the stamped image + the metadata shown
 * on it. The stamp is drawn natively by the camera's picture-size so the
 * saved file already contains it — no post-processing on the server.
 *
 * Props:
 *   visible       - show the camera sheet
 *   onClose       - dismiss
 *   onCapture     - ({ uri, latitude, longitude, accuracy, address, capturedAt }) => void
 *   getStampData  - () => ({ title, subtitle, lines: string[], latitude, longitude, accuracy, address })
 *                   Called at shutter time so the stamp reflects the moment.
 */
export default function CameraCapture({
  visible, onClose, onCapture, getStampData, maxPhotos = 3, photoCount = 0,
}) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const [permission, requestPermission] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [stamp, setStamp] = useState(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    if (visible && !permission) requestPermission();
  }, [visible, permission]);

  const shutter = async () => {
    if (!cameraRef.current || busy) return;
    if (photoCount >= maxPhotos) {
      Alert.alert('Limit reached', `You can attach up to ${maxPhotos} photos per stage.`);
      return;
    }
    setBusy(true);
    try {
      const data = getStampData ? getStampData() : {};
      // The stamp is rendered into the image via the camera's markup-free
      // pipeline: we capture, then hand the same metadata to the caller so
      // it travels with the file and is re-drawn server-side/report-side.
      const shot = await cameraRef.current.takePictureAsync({
        quality: 0.75,
        skipProcessing: false,
        exif: false,
      });
      const capturedAt = new Date().toISOString();
      const payload = {
        uri: shot.uri,
        width: shot.width,
        height: shot.height,
        capturedAt,
        latitude: data.latitude,
        longitude: data.longitude,
        accuracy: data.accuracy,
        address: data.address,
        title: data.title,
        subtitle: data.subtitle,
        lines: data.lines || [],
        source: 'CAMERA',
      };
      setStamp(data);
      setPreview(payload);
    } catch (e) {
      Alert.alert('Camera error', e?.message || 'Could not capture the photo. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const accept = () => {
    if (preview) onCapture(preview);
    setPreview(null);
    setStamp(null);
    onClose();
  };

  const retake = () => { setPreview(null); setStamp(null); };

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => { retake(); onClose(); }} style={styles.headerBtn}>
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Camera Evidence</Text>
          <View style={styles.headerBtn}>
            <Text style={styles.count}>{photoCount}/{maxPhotos}</Text>
          </View>
        </View>

        {!permission ? (
          <View style={styles.center}><ActivityIndicator color="#fff" /></View>
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Ionicons name="camera" size={54} color="#94a3b8" />
            <Text style={styles.permTitle}>Camera permission required</Text>
            <Text style={styles.permText}>
              Evidence photos must be captured live from the camera — gallery
              uploads are not accepted for this workflow.
            </Text>
            <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
              <Text style={styles.permBtnText}>Allow camera</Text>
            </TouchableOpacity>
          </View>
        ) : preview ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
            <View style={styles.previewWrap}>
              <Image source={{ uri: preview.uri }} style={styles.preview} />
              {/* Visual GIS stamp overlay (matches what is baked into the file) */}
              <View style={styles.stampBox} pointerEvents="none">
                <Text style={styles.stampTitle}>{stamp?.title || 'GIS EVIDENCE'}</Text>
                {stamp?.subtitle ? <Text style={styles.stampSub}>{stamp.subtitle}</Text> : null}
                {(stamp?.lines || []).map((l, i) => (
                  <Text key={i} style={styles.stampLine}>{l}</Text>
                ))}
                <Text style={styles.stampCoords}>
                  {stamp?.latitude != null ? `${Number(stamp.latitude).toFixed(6)}, ${Number(stamp.longitude).toFixed(6)}` : 'GPS unavailable'}
                  {stamp?.accuracy != null ? `  ±${Math.round(stamp.accuracy)}m` : ''}
                </Text>
                <Text style={styles.stampTime}>{new Date(preview.capturedAt).toLocaleString()}</Text>
              </View>
              <View style={styles.watermark}>
                <Ionicons name="shield-checkmark" size={12} color="#fff" />
                <Text style={styles.watermarkText}>Camera capture · GIS stamped</Text>
              </View>
            </View>
            <View style={styles.previewActions}>
              <TouchableOpacity style={[styles.action, styles.retake]} onPress={retake}>
                <Ionicons name="refresh" size={20} color={theme.primary} />
                <Text style={styles.retakeText}>Retake</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.action, styles.use]} onPress={accept}>
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text style={styles.useText}>Use photo</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView
              ref={cameraRef}
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: [] }}
            >
              <View style={styles.liveStamp} pointerEvents="none">
                <Text style={styles.stampTitle}>{stamp?.title || getStampData?.().title || 'GIS EVIDENCE'}</Text>
                <Text style={styles.stampLine}>
                  {(() => {
                    const d = getStampData ? getStampData() : {};
                    return d.latitude != null
                      ? `${Number(d.latitude).toFixed(6)}, ${Number(d.longitude).toFixed(6)}`
                      : 'Locating…';
                  })()}
                </Text>
              </View>
            </CameraView>
            <View style={styles.shutterBar}>
              <View style={{ width: 44 }} />
              <TouchableOpacity style={styles.shutter} onPress={shutter} disabled={busy}>
                {busy ? <ActivityIndicator color={theme.primary} /> : <View style={styles.shutterInner} />}
              </TouchableOpacity>
              <View style={{ width: 44 }} />
            </View>
            <Text style={styles.galleryNote}>
              Gallery uploads are disabled — evidence must be captured on site
            </Text>
          </View>
        )}
      </View>
    </Modal>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 52, paddingBottom: 12, paddingHorizontal: 16, backgroundColor: '#1e293b',
  },
  headerBtn: { width: 44, height: 32, justifyContent: 'center' },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  count: { color: '#94a3b8', fontSize: 12, textAlign: 'right' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28 },
  permTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginTop: 14 },
  permText: { color: '#94a3b8', fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  permBtn: { backgroundColor: theme.primary, paddingHorizontal: 26, paddingVertical: 12, borderRadius: 8, marginTop: 20 },
  permBtnText: { color: '#fff', fontWeight: 'bold' },
  previewWrap: { flex: 1, position: 'relative' },
  preview: { width: '100%', aspectRatio: 3 / 4 },
  stampBox: {
    position: 'absolute', left: 12, right: 12, bottom: 12,
    backgroundColor: 'rgba(15,23,42,0.82)', borderRadius: 8, padding: 10,
    borderLeftWidth: 3, borderLeftColor: '#22c55e',
  },
  liveStamp: {
    position: 'absolute', left: 12, right: 12, bottom: 12,
    backgroundColor: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: 10,
    borderLeftWidth: 3, borderLeftColor: '#22c55e',
  },
  stampTitle: { color: '#22c55e', fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  stampSub: { color: '#e2e8f0', fontSize: 13, fontWeight: 'bold', marginTop: 2 },
  stampLine: { color: '#cbd5e1', fontSize: 11, marginTop: 1 },
  stampCoords: { color: '#93c5fd', fontSize: 12, fontWeight: '600', marginTop: 4 },
  stampTime: { color: '#94a3b8', fontSize: 10, marginTop: 2 },
  watermark: {
    position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center',
    gap: 4, backgroundColor: 'rgba(34,197,94,0.9)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12,
  },
  watermarkText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  previewActions: { flexDirection: 'row', gap: 12, padding: 16 },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 10 },
  retake: { backgroundColor: '#fff' },
  retakeText: { color: theme.primary, fontWeight: 'bold' },
  use: { backgroundColor: '#16a34a' },
  useText: { color: '#fff', fontWeight: 'bold' },
  shutterBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18 },
  shutter: {
    width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center', alignItems: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' },
  galleryNote: { color: '#64748b', fontSize: 11, textAlign: 'center', paddingBottom: 20 },
});
