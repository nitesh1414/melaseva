import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Alert, TouchableOpacity, Linking, TextInput, Platform,
  Animated, Easing, Vibration,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useLanguage } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';
import { useTheme } from '../../theme';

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
  const { theme } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [lastScan, setLastScan] = useState(null);
  const [isStaff, setIsStaff] = useState(false);
  const [manualCode, setManualCode] = useState('');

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

  /** Route a resolved QR payload — staff → GIS tag, public → asset info */
  const routeParsed = (parsed) => {
    if (isStaff) {
      // Staff flow: scan → GIS tag (GPS + short address)
      navigation.navigate('GISTag', {
        assetId: parsed.id,
        code: parsed.code,
        qrData: parsed.qrData,
      });
      return;
    }
    // Public flow: asset info + report issue
    navigation.navigate('AssetInfo', {
      asset: parsed.id
        ? { _id: parsed.id, qrData: parsed.qrData }
        : { qrCode: parsed.code, qrData: parsed.qrData },
    });
  };

  /** Manual code entry — camera unavailable, damaged QR, or desktop browser */
  const handleManualSubmit = () => {
    const raw = manualCode.trim();
    if (!raw) return;
    const parsed = parseQR(raw) || (/^QR-/i.test(raw) ? { code: raw.toUpperCase() } : null);
    if (!parsed) {
      Alert.alert(t('scanQR'), raw);
      return;
    }
    setManualCode('');
    routeParsed(parsed);
  };

  const handleBarCodeScanned = ({ data }) => {
    if (scanned && lastScan === data) return;
    setScanned(true);
    setLastScan(data);

    const parsed = parseQR(data);

    if (parsed) {
      routeParsed(parsed);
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

  // Animated scan line — a small signal that the camera is actually working.
  // Declared here, above every early return, so the hook order stays stable
  // across the permission states.
  const scanLine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLine, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(scanLine, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [scanLine]);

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
        <TouchableOpacity style={[styles.button, { backgroundColor: theme.primary }]} onPress={requestPermission}>
          <Text style={styles.buttonText}>{t('grantPermission')}</Text>
        </TouchableOpacity>

        {/* Manual fallback — always available when the camera is blocked */}
        <View style={styles.manualCard}>
          <Text style={styles.manualLabel}>{t('enterQrCode')}</Text>
          <TextInput
            style={styles.manualInput}
            placeholder={t('qrCodePlaceholder')}
            value={manualCode}
            onChangeText={setManualCode}
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={handleManualSubmit}
            placeholderTextColor="#94a3b8"
          />
          <TouchableOpacity style={[styles.button, { backgroundColor: theme.primary }]} onPress={handleManualSubmit}>
            <Text style={styles.buttonText}>{t('openGisTag')}</Text>
          </TouchableOpacity>
        </View>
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
          <Animated.View
            style={[
              styles.scanLine,
              {
                backgroundColor: theme.primary,
                transform: [{ translateY: scanLine.interpolate({ inputRange: [0, 1], outputRange: [4, 238] }) }],
              },
            ]}
          />
        </View>
        <Text style={styles.scanText}>
          {isStaff ? t('scanAssetQR') : t('pointCamera')}
        </Text>
        {isStaff && (
          <View style={[styles.staffHint, { backgroundColor: theme.primary }]}>
            <Ionicons name="location" size={14} color="#fff" />
            <Text style={styles.staffHintText}>{t('gisTagAsset')} → GPS + {t('shortAddress')}</Text>
          </View>
        )}
      </View>

      {scanned && (
        <TouchableOpacity style={[styles.rescanBtn, { backgroundColor: theme.primary }]} onPress={resetScan}>
          <Ionicons name="refresh" size={20} color="#fff" />
          <Text style={styles.rescanText}>{t('scanAgain')}</Text>
        </TouchableOpacity>
      )}

      {/* Manual entry — browser preview, damaged QR, or unreadable print */}
      {!scanned && (
        <View style={styles.manualBar}>
          <TextInput
            style={styles.manualBarInput}
            placeholder={t('qrCodePlaceholder')}
            value={manualCode}
            onChangeText={setManualCode}
            autoCapitalize="characters"
            autoCorrect={false}
            onSubmitEditing={handleManualSubmit}
            placeholderTextColor="#cbd5e1"
          />
          <TouchableOpacity style={[styles.manualBarBtn, { backgroundColor: theme.primary }]} onPress={handleManualSubmit}>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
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
  scanFrame: { width: 250, height: 250, position: 'relative', overflow: 'hidden', borderRadius: 20 },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: '#fff', borderWidth: 3, borderRadius: 6 },
  scanLine: { position: 'absolute', left: 12, right: 12, height: 2.5, borderRadius: 2, opacity: 0.9 },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  scanText: { color: '#fff', fontSize: 16, marginTop: 24, textAlign: 'center', paddingHorizontal: 24 },
  staffHint: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
  },
  staffHintText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  title: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginTop: 16 },
  text: { fontSize: 14, color: '#64748b', marginTop: 8, textAlign: 'center' },
  button: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12, marginTop: 24 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  rescanBtn: {
    position: 'absolute', bottom: 88, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 20, paddingVertical: 12, borderRadius: 24,
  },
  rescanText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  manualCard: { width: '100%', marginTop: 28 },
  manualLabel: { fontSize: 13, color: '#64748b', marginBottom: 8, textAlign: 'center' },
  manualInput: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: '#1e293b',
  },
  manualBar: {
    position: 'absolute', bottom: 24, left: 16, right: 16,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  manualBarInput: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 24,
    paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: '#1e293b',
  },
  manualBarBtn: {
    width: 46, height: 46, borderRadius: 23,
    justifyContent: 'center', alignItems: 'center',
  },
});
