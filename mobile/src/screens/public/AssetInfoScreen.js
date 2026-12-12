import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  ActivityIndicator, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import api from '../../services/api';
import { useLanguage, openGoogleTranslate } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';
import { useTheme } from '../../theme';

const STAFF_ROLES = [
  'SUPER_ADMIN', 'EVENT_ADMIN', 'CONTROL_ROOM_OPERATOR', 'DEPARTMENT_ADMIN',
  'DEPARTMENT_OFFICER', 'FIELD_STAFF', 'SURVEYOR', 'MIS_EXECUTIVE',
];

export default function AssetInfoScreen({ route, navigation }) {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const { asset } = route.params || {};
  const [assetData, setAssetData] = useState(asset?.assetId ? asset : null);
  const [loading, setLoading] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  // QR scan metadata: tagged GPS, allowed complaint radius, QR code string
  const [scanMeta, setScanMeta] = useState(null);

  useEffect(() => {
    navigation.setOptions({
      title: t('assetDetails'),
      headerRight: () => <LanguageSelector color="#fff" />,
    });
  }, [navigation, t]);

  useEffect(() => {
    (async () => {
      let staff = false;
      try {
        const token = await SecureStore.getItemAsync('userToken');
        const userJson = await SecureStore.getItemAsync('userData');
        const role = userJson ? JSON.parse(userJson)?.role : null;
        staff = !!token && STAFF_ROLES.includes(role);
        setIsStaff(staff);
      } catch (e) { setIsStaff(false); }
      loadAsset(staff);
    })();
  }, []);

  const loadAsset = async (staff) => {
    setLoading(true);
    try {
      const mongoId = asset?._id || asset?.qrData?.id;
      const code = (typeof asset?.qrCode === 'string' ? asset.qrCode : asset?.qrCode?.code)
        || asset?.qrData?.code;

      if (staff && mongoId && String(mongoId).match(/^[a-f\d]{24}$/i)) {
        // Staff: full authenticated asset record
        const response = await api.get(`/assets/${mongoId}`);
        if (response.data.success) setAssetData(response.data.data);
      } else if (code) {
        // Public: the scan endpoint returns ALL info linked to the QR
        // (asset details, GIS-tagged GPS, event, allowed complaint radius)
        const response = await api.get(`/qr-codes/scan/${encodeURIComponent(code)}`);
        if (response.data.success) {
          const data = response.data.data;
          setScanMeta({
            code: data.qrCode?.code || code,
            poleNumber: data.qrCode?.poleNumber,
            location: data.location,
            radius: data.complaintRadiusMeters,
            event: data.event,
          });
          if (data.asset) {
            setAssetData({
              ...data.asset,
              location: data.asset.location || data.location,
              address: data.asset.address || (data.label?.address ? { text: data.label.address } : undefined),
            });
          } else {
            // QR exists but not bound to an asset yet
            setAssetData({
              assetId: data.qrCode?.code,
              name: `Pole #${data.qrCode?.poleNumber || ''}`,
              assetType: 'QR_CODE',
              location: data.location,
              address: data.label?.address ? { text: data.label.address } : undefined,
              status: 'UNVERIFIED',
            });
          }
        }
      } else if (asset?.assetId) {
        setAssetData(asset);
      }
    } catch (error) {
      console.log('Error fetching asset:', error?.response?.data || error.message);
      if (asset) setAssetData(asset);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!assetData) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle" size={48} color="#f59e0b" />
        <Text style={styles.notFound}>Asset not found</Text>
      </View>
    );
  }

  const openMap = () => {
    if (assetData.location?.coordinates) {
      const [lng, lat] = assetData.location.coordinates;
      Linking.openURL(`https://maps.google.com/maps?q=${lat},${lng}`);
    }
  };

  const gisTagged = assetData.gisTag?.tagged || assetData.location?.coordinates?.length === 2;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View style={[styles.iconBox, { backgroundColor: theme.soft }]}>
          <Ionicons name="cube" size={40} color={theme.primary} />
        </View>
        <Text style={styles.assetName}>{assetData.name || assetData.assetType?.replace(/_/g, ' ')}</Text>
        <Text style={styles.assetType}>{assetData.assetType?.replace(/_/g, ' ')}</Text>
        <View style={[styles.statusBadge, { backgroundColor: assetData.status === 'ACTIVE' ? '#22c55e' : '#f59e0b' }]}>
          <Text style={styles.statusText}>{assetData.status || 'ACTIVE'}</Text>
        </View>
      </View>

      {assetData.description && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('description')}</Text>
          <Text style={styles.sectionText}>{assetData.description}</Text>
          <TouchableOpacity
            style={[styles.translateLink, { backgroundColor: theme.soft }]}
            onPress={() => openGoogleTranslate(
              `${assetData.name || ''}\n${assetData.description || ''}\n${assetData.address?.text || ''}`,
              language === 'en' ? 'hi' : language
            )}
          >
            <Ionicons name="language" size={15} color={theme.primary} />
            <Text style={[styles.translateLinkText, { color: theme.primary }]}>{t('translateWithGoogle')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('assetDetails')}</Text>
        <View style={styles.detailRow}>
          <Ionicons name="barcode" size={16} color="#64748b" />
          <Text style={styles.detailLabel}>Asset ID:</Text>
          <Text style={styles.detailValue}>{assetData.assetId || assetData._id}</Text>
        </View>
        {assetData.department && (
          <View style={styles.detailRow}>
            <Ionicons name="business" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>Department:</Text>
            <Text style={styles.detailValue}>{assetData.department?.name || assetData.department}</Text>
          </View>
        )}
        {assetData.sector && (
          <View style={styles.detailRow}>
            <Ionicons name="grid" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>Sector:</Text>
            <Text style={styles.detailValue}>{assetData.sector?.name || assetData.sector}</Text>
          </View>
        )}
        {assetData.road && (
          <View style={styles.detailRow}>
            <Ionicons name="navigate" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>Road:</Text>
            <Text style={styles.detailValue}>{assetData.road?.name || assetData.road}</Text>
          </View>
        )}
        {(assetData.poleNumber || scanMeta?.poleNumber) && (
          <View style={styles.detailRow}>
            <Ionicons name="flag" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>Pole #:</Text>
            <Text style={styles.detailValue}>{assetData.poleNumber || scanMeta?.poleNumber}</Text>
          </View>
        )}
        {(scanMeta?.code || assetData.qrCode?.code) && (
          <View style={styles.detailRow}>
            <Ionicons name="qr-code" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>QR Code:</Text>
            <Text style={styles.detailValue}>{scanMeta?.code || assetData.qrCode?.code}</Text>
          </View>
        )}
        {assetData.installationDate && (
          <View style={styles.detailRow}>
            <Ionicons name="calendar" size={16} color="#64748b" />
            <Text style={styles.detailLabel}>Installed:</Text>
            <Text style={styles.detailValue}>{new Date(assetData.installationDate).toLocaleDateString()}</Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Ionicons name={gisTagged ? 'checkmark-circle' : 'time'} size={16} color={gisTagged ? '#16a34a' : '#f59e0b'} />
          <Text style={styles.detailLabel}>{t('gisTag')}:</Text>
          <Text style={[styles.detailValue, { color: gisTagged ? '#16a34a' : '#b45309', fontWeight: '600' }]}>
            {gisTagged ? t('gisTagged') : t('gisPending')}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('location')}</Text>
        {assetData.address?.text ? (
          <Text style={styles.sectionText}>{assetData.address.text}</Text>
        ) : null}
        {assetData.location?.coordinates?.length === 2 ? (
          <>
            <TouchableOpacity style={[styles.mapBtn, { backgroundColor: theme.soft }]} onPress={openMap}>
              <Ionicons name="navigate" size={18} color={theme.primary} />
              <Text style={[styles.mapBtnText, { color: theme.primary }]}>{t('openInGoogleMaps')}</Text>
            </TouchableOpacity>
            <Text style={styles.coords}>
              {assetData.location.coordinates[1]?.toFixed(6)}, {assetData.location.coordinates[0]?.toFixed(6)}
            </Text>
            <View style={[styles.radiusHint, { backgroundColor: theme.soft }]}>
              <Ionicons name="radio" size={15} color={theme.primary} />
              <Text style={[styles.radiusHintText, { color: theme.primary }]}>
                {t('complaintRadiusHint')}: {scanMeta?.radius || 50} m
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.coords}>{t('noLocation')}</Text>
        )}
      </View>

      {/* Action buttons */}
      <View style={styles.actions}>
        {isStaff && assetData._id && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#16a34a', marginBottom: 10 }]}
            onPress={() => navigation.navigate('GISTag', { assetId: assetData._id })}
          >
            <Ionicons name="location" size={20} color="#fff" />
            <Text style={styles.actionBtnText}>{gisTagged ? `${t('updateLocation')} (${t('gisTag')})` : t('gisTagAsset')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => navigation.navigate('RegisterComplaint', {
            assetId: assetData._id,
            qrCode: scanMeta?.code || assetData.qrCode?.code || (typeof asset?.qrCode === 'string' ? asset.qrCode : undefined),
            asset: assetData,
            qrLocation: scanMeta?.location || assetData.location,
            radiusMeters: scanMeta?.radius,
          })}
        >
          <Ionicons name="alert-circle" size={20} color="#fff" />
          <Text style={styles.actionBtnText}>{t('reportIssue')}</Text>
        </TouchableOpacity>
      </View>
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  notFound: { fontSize: 16, color: '#64748b', marginTop: 12 },
  header: {
    backgroundColor: '#fff', padding: 24, alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  iconBox: {
    width: 72, height: 72, borderRadius: 24,
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  assetName: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginBottom: 4, textAlign: 'center' },
  assetType: { fontSize: 14, color: '#64748b', marginBottom: 12 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  section: { backgroundColor: '#fff', marginHorizontal: 12, marginTop: 12, borderRadius: 12, padding: 16 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 12 },
  sectionText: { fontSize: 14, color: '#64748b', lineHeight: 22 },
  translateLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  translateLinkText: { fontSize: 12, fontWeight: '600' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  detailLabel: { fontSize: 14, color: '#64748b', width: 95 },
  detailValue: { fontSize: 14, color: '#1e293b', flex: 1 },
  mapBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, borderRadius: 12, marginTop: 8,
  },
  mapBtnText: { fontSize: 14, fontWeight: '600' },
  coords: { fontSize: 12, color: '#94a3b8', marginTop: 8 },
  radiusHint: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 12, padding: 10, marginTop: 10,
  },
  radiusHintText: { fontSize: 12, flex: 1, lineHeight: 17 },
  actions: { padding: 16 },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#dc2626', paddingVertical: 14, borderRadius: 12,
  },
  actionBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
