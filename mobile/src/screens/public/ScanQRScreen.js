import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Alert, TouchableOpacity, Linking,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useLanguage } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';

const STAFF_ROLES = [
  'SUPER_ADMIN', 'EVENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'DEPARTMENT_ADMIN',
  'DEPARTMENT_OFFICER', 'FIELD_STAFF', 'SURVEYOR', 'MIS_EXECUTIVE',
];

/** Extract { code, id } from any of our QR payload shapes */
function parseQR(data) {
  // 1. JSON payload: { code, assetId, id, type: 'ASSET', url }
  try {
    const parsed = JSON.parse(data);
    if (parsed.code || parsed.assetId || parsed.id) {
      return { code: parsed.code, id: parsed.id, qrData: parsed };
    }
    if (parsed.url) return parseQR(parsed.url);
  } catch (e) { /* not JSON */ }

  // 2. URL: https://host/asset/QR-XXXX
  const urlMatch = String(data).match(/\/asset\/([A-Za-z0-9-]+)/);
  if (urlMatch) return { code: urlMatch[1] };

  // 3. Plain code text: QR-XXXX
  if (/^QR-[A-Za-z0-9-]+$/i.test(String(data).trim())) {
    return { code: String(data).trim() };
  }
  return null;
}

export default function ScanQRScreen({ navigation }) {
  const { t } = useLanguage();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [lastScan, setLastScan] = useState(null);
  const [isStaff, setIsStaff] = useState(false);

  useEffect(() => {
    if (!permission) requestPermission();
  }, [permission]);

  // Detect logged-in staff → scanning offers the GIS-tag flow
  useEffect(() => {
    (async () => {
      try {
        const token = await SecureStore.getItemAsync('userToken');
        const userJson = await SecureStore.getItemAsync('userData');
        const role = userJson ? JSON.parse(userJson)?.role : null;
        setIsStaff(!!token && STAFF_ROLES.includes(role));
      } catch (e) { setIsStaff(false); }
    })();
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: t('scanQR'),
      headerRight: () => <LanguageSelector color="#fff" />,
    });
  }, [navigation, t]);

  const resetScan = () => { setScanned(false); setLastScan(null); };

  const handleBarCodeScanned = ({ data }) => {
    if (scanned && lastScan === data) return;
    setScanned(true);
    setLastScan(data);

    const parsed = parseQR(data);

    if (parsed) {
      if (isStaff) {
        // Staff flow: scan → GIS tag (GPS + short address)
        navigation.navigate('GISTag', {
          assetId: parsed.id,
          code: parsed.code,
          qrData: parsed.qrData,
        });
        setTimeout(resetScan, 1500);
        return;
      }
      // Public flow: asset info + report issue
      navigation.navigate('AssetInfo', {
        asset: parsed.id
          ? { _id: parsed.id, qrData: parsed.qrData }
          : { qrCode: parsed.code, qrData: parsed.qrData },
      });
      setTimeout(resetScan, 1500);
      return;
    }

    // External URL
    if (String(data).startsWith('http')) {
      Linking.openURL(data);
      resetScan();
      return;
    }

    // Unknown plain text
    Alert.alert(t('scanQR'), data, [
      { text: t('registerComplaint'), onPress: () => { navigation.navigate('RegisterComplaint', { qrData: data }); resetScan(); } },
      { text: t('scanAgain'), onPress: resetScan },
    ]);
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{t('loading')}</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Ionicons name="camera" size={48} color="#94a3b8" />
        <Text style={styles.title}>{t('cameraPermission')}</Text>
        <Text style={styles.text}>{t('cameraPermissionText')}</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>{t('grantPermission')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
      />

      {/* Overlay */}
      <View style={styles.overlay} pointerEvents="none">
        <View style={styles.scanFrame}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
        <Text style={styles.scanText}>
          {isStaff ? t('scanAssetQR') : t('pointCamera')}
        </Text>
        {isStaff && (
          <View style={styles.staffHint}>
            <Ionicons name="location" size={14} color="#fff" />
            <Text style={styles.staffHintText}>{t('gisTagAsset')} → GPS + {t('shortAddress')}</Text>
          </View>
        )}
      </View>

      {scanned && (
        <TouchableOpacity style={styles.rescanBtn} onPress={resetScan}>
          <Ionicons name="refresh" size={20} color="#fff" />
          <Text style={styles.rescanText}>{t('scanAgain')}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#f8fafc' },
  camera: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center', alignItems: 'center',
  },
  scanFrame: { width: 250, height: 250, position: 'relative' },
  corner: { position: 'absolute', width: 30, height: 30, borderColor: '#fff', borderWidth: 3 },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  scanText: { color: '#fff', fontSize: 16, marginTop: 24, textAlign: 'center', paddingHorizontal: 24 },
  staffHint: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10,
    backgroundColor: 'rgba(29,78,216,0.85)', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
  },
  staffHintText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginTop: 16 },
  text: { fontSize: 14, color: '#64748b', marginTop: 8, textAlign: 'center' },
  button: { backgroundColor: '#1d4ed8', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, marginTop: 24 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  rescanBtn: {
    position: 'absolute', bottom: 40, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#1d4ed8', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24,
  },
  rescanText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
