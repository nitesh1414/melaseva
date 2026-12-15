import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ScrollView, ActivityIndicator,
} from 'react-native';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '../../services/api';
import { getBrowserPosition } from '../../utils/geo';
import { useLanguage } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';
import { useTheme } from '../../theme';

const FALLBACK_TYPES = ['Light Pole', 'Water Tap', 'Toilet', 'Medical Post', 'Emergency Station', 'Sign Board', 'Gate/Entry', 'Parking', 'Generator', 'Other'];

export default function AddAssetScreen({ navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState('');
  const [assetNumber, setAssetNumber] = useState('');
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [types, setTypes] = useState(FALLBACK_TYPES);

  useEffect(() => {
    navigation.setOptions({
      title: t('addAsset'),
      headerRight: () => <LanguageSelector color="#fff" />,
    });
  }, [navigation, t]);

  // Asset types from Master Data
  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/masters/public/entries', { params: { type: 'ASSET_TYPE' } });
        if (res.data.success && res.data.data?.length) {
          const names = res.data.data.map(e => e.name);
          setTypes(names);
          setAssetType(names[0]);
          return;
        }
      } catch (e) { /* fallback below */ }
      setAssetType(FALLBACK_TYPES[0]);
    })();
  }, []);

  const getCurrentLocation = async () => {
    setFetchingLocation(true);
    try {
      if (Platform.OS === 'web') {
        const pos = await getBrowserPosition();
        setCoords({ latitude: pos.latitude, longitude: pos.longitude });
        setAccuracy(pos.accuracy);
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(t('error'), 'Location permission is needed to tag the asset.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
      setAccuracy(loc.coords.accuracy);
    } catch (error) {
      Alert.alert(t('error'), 'Failed to get current location');
    } finally {
      setFetchingLocation(false);
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert(t('error'), `${t('assetName')} *`);
      return;
    }
    if (!assetType) {
      Alert.alert(t('error'), `${t('assetType')} *`);
      return;
    }

    setLoading(true);
    try {
      // Backend auto-generates assetNumber + QR; event comes from the logged-in user
      const response = await api.post('/assets', {
        name: name.trim(),
        assetType,
        assetNumber: assetNumber.trim() || undefined,
        description: description.trim() || undefined,
        latitude: coords?.latitude,
        longitude: coords?.longitude,
        gpsAccuracy: accuracy || undefined,
      });

      if (response.data.success) {
        const qr = response.data.qrCode;
        Alert.alert(
          t('success'),
          `${t('addAsset')} ✅\n${response.data.data.assetId}${qr ? `\nQR: ${qr.code}` : ''}\n\n${qr ? 'Print the QR from the web portal, paste it on the asset, then scan it to GIS-tag.' : ''}`,
          [{ text: 'OK', onPress: () => navigation.goBack() }]
        );
      }
    } catch (error) {
      Alert.alert(t('error'), error.response?.data?.message || 'Failed to add asset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.section}>
        <Text style={styles.label}>{t('assetName')} *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g., Light Pole #42"
          value={name}
          onChangeText={setName}
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('assetType')} *</Text>
        <View style={styles.typeGrid}>
          {types.map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.typeChip, assetType === type && styles.typeChipActive]}
              onPress={() => setAssetType(type)}
            >
              <Text style={[styles.typeText, assetType === type && styles.typeTextActive]}>
                {type}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Asset Number</Text>
        <TextInput
          style={styles.input}
          placeholder="Auto-generated if blank"
          value={assetNumber}
          onChangeText={setAssetNumber}
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('description')}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          placeholder="Additional details about the asset..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          placeholderTextColor="#94a3b8"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>{t('location')} (optional — can GIS-tag later by scanning QR)</Text>
        {coords ? (
          <View style={styles.locationBox}>
            <Ionicons name="location" size={20} color="#22c55e" />
            <Text style={styles.locationText}>
              {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
              {accuracy != null ? ` (±${Math.round(accuracy)}m)` : ''}
            </Text>
          </View>
        ) : (
          <Text style={styles.locationHint}>{t('noLocation')}</Text>
        )}
        <TouchableOpacity
          style={styles.locationBtn}
          onPress={getCurrentLocation}
          disabled={fetchingLocation}
        >
          {fetchingLocation ? (
            <ActivityIndicator color={theme.primary} />
          ) : (
            <>
              <Ionicons name="navigate" size={18} color={theme.primary} />
              <Text style={styles.locationBtnText}>
                {coords ? t('updateLocation') : t('captureLocation')}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.noteBox}>
        <Ionicons name="qr-code" size={18} color={theme.primary} />
        <Text style={styles.noteText}>
          QR code is generated automatically after saving. Print &amp; paste it on the asset, then scan it to add the GIS tag.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.submitBtn, loading && styles.disabledBtn]}
        onPress={handleSubmit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.submitBtnText}>{t('addAsset')}</Text>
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
  input: {
    backgroundColor: '#f8fafc', borderRadius: 8, borderWidth: 1,
    borderColor: '#e2e8f0', padding: 12, fontSize: 14, color: '#1e293b',
  },
  textArea: { minHeight: 80 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#f8fafc',
  },
  typeChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  typeText: { fontSize: 13, color: '#64748b' },
  typeTextActive: { color: '#fff', fontWeight: '600' },
  locationBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#f0fdf4', padding: 12, borderRadius: 8, marginBottom: 8,
  },
  locationText: { fontSize: 13, color: '#166534', flex: 1 },
  locationHint: { fontSize: 13, color: '#94a3b8', marginBottom: 8 },
  locationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 12, borderRadius: 8,
    borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: theme.soft,
  },
  locationBtnText: { fontSize: 14, color: theme.primary, fontWeight: '600' },
  noteBox: {
    flexDirection: 'row', gap: 10, backgroundColor: theme.soft,
    borderRadius: 12, padding: 14, marginBottom: 12, alignItems: 'flex-start',
  },
  noteText: { flex: 1, fontSize: 12, color: theme.primaryDark, lineHeight: 18 },
  submitBtn: {
    backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 16,
    alignItems: 'center', marginTop: 4,
  },
  submitBtnText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  disabledBtn: { opacity: 0.7 },
});
