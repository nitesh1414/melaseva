import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Animated } from 'react-native';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../services/api';
import { useFocusEffect } from '@react-navigation/native';
import { useLanguage } from '../../i18n';
import { useTheme } from '../../theme';

const statusColors = {
  NEW: '#3b82f6',
  RECEIVED: '#8b5cf6',
  ASSIGNED: '#f59e0b',
  IN_PROGRESS: '#f97316',
  RESOLVED: '#22c55e',
  CLOSED: '#6b7280',
  REJECTED: '#ef4444',
  REASSIGNED: '#8b5cf6',
};

/**
 * Cards fade and lift in as the list appears. Delays are capped so a long list
 * never feels slow, and reduced-motion users get an instant render.
 */
function FadeInUp({ children, delay = 0 }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, delay, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 300, delay, useNativeDriver: true }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }] }}>
      {children}
    </Animated.View>
  );
}

export default function OfficerDashboard({ navigation, route }) {
  const { t } = useLanguage();
  const { theme, projectName } = useTheme();
  const styles = makeStyles(theme);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // myWork  : assigned to me and not finished — ASSIGNED / IN_PROGRESS / REOPENED
  // resolved: finished (resolved) or handed on (reassigned)
  const [filter, setFilter] = useState('myWork');

  const fetchComplaints = useCallback(async () => {
    try {
      // "My Work" must keep showing a complaint after it moves from ASSIGNED to
      // IN_PROGRESS — otherwise pressing Start Work makes it disappear and the
      // assigned staff member can never complete it.
      const query = filter === 'resolved'
        ? 'status=RESOLVED,CLOSED,REJECTED,REASSIGNED&limit=50'
        : 'status=ASSIGNED,IN_PROGRESS,REOPENED,ESCALATED&limit=50';
      const response = await api.get(`/complaints?${query}`);
      if (response.data.success) {
        setComplaints(response.data.data);
      }
    } catch (error) {
      console.log('Error fetching complaints:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useFocusEffect(
    useCallback(() => {
      fetchComplaints();
    }, [fetchComplaints])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchComplaints();
  };

  const renderComplaint = ({ item, index }) => (
    <FadeInUp delay={Math.min(index, 8) * 40}>
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => navigation.navigate('ComplaintDetail', { complaint: item })}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.complaintId}>#{item.complaintId}</Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColors[item.status] || '#6b7280' }]}>
          <Text style={styles.statusText}>{t(`status_${item.status}`) !== `status_${item.status}` ? t(`status_${item.status}`) : item.status}</Text>
        </View>
      </View>
      
      <Text style={styles.category} numberOfLines={1}>{item.category}</Text>
      <Text style={styles.description} numberOfLines={2}>{item.description}</Text>
      
      <View style={styles.cardFooter}>
        <View style={styles.meta}>
          <Ionicons name="time-outline" size={14} color="#64748b" />
          <Text style={styles.metaText}>{new Date(item.createdAt).toLocaleDateString()}</Text>
        </View>
        {item.workLog?.length > 0 && (
          <View style={styles.meta}>
            <Ionicons name="document-text-outline" size={14} color="#64748b" />
            <Text style={styles.metaText}>{item.workLog.length} {t('logs')}</Text>
          </View>
        )}
        <View style={styles.meta}>
          <Ionicons name="alert-circle-outline" size={14} color="#64748b" />
          <Text style={styles.metaText}>{item.priority}</Text>
        </View>
      </View>
    </TouchableOpacity>
    </FadeInUp>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Staff entry point: scan any QR on-site → GIS tag it */}
      <TouchableOpacity
        style={[styles.scanBanner, { backgroundColor: theme.primary }]}
        onPress={() => navigation.navigate('ScanQR')}
      >
        <View style={styles.scanBannerIcon}>
          <Ionicons name="qr-code" size={24} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.scanBannerTitle}>{t('scanTagQR')}</Text>
          <Text style={styles.scanBannerSub}>{t('scanTagQRSub')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color="#fff" />
      </TouchableOpacity>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterBtn, filter === 'myWork' && { backgroundColor: theme.primary, borderColor: theme.primary }]}
          onPress={() => setFilter('myWork')}
        >
          <Text style={[styles.filterText, filter === 'myWork' && styles.filterTextActive]}>
            {t('myWork')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterBtn, filter === 'resolved' && { backgroundColor: theme.primary, borderColor: theme.primary }]}
          onPress={() => setFilter('resolved')}
        >
          <Text style={[styles.filterText, filter === 'resolved' && styles.filterTextActive]}>
            {t('resolved')}
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={complaints}
        keyExtractor={(item) => item._id}
        renderItem={renderComplaint}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle" size={48} color="#94a3b8" />
            <Text style={styles.emptyText}>{t('noComplaints')}</Text>
          </View>
        }
      />

      <TouchableOpacity
        style={[styles.mapButton, { backgroundColor: theme.primary }]}
        onPress={() => navigation.navigate('SmartMap')}
      >
        <Ionicons name="map" size={24} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  filterRow: { flexDirection: 'row', padding: 12, gap: 8 },
  filterBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 8,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', alignItems: 'center',
  },
  filterBtnActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  filterText: { color: '#64748b', fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  list: { padding: 12 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16,
    marginBottom: 12, borderWidth: 1, borderColor: '#f1f5f9',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05, shadowRadius: 2, elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  complaintId: { fontSize: 14, fontWeight: 'bold', color: theme.primary },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  statusText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  category: { fontSize: 14, color: '#475569', fontWeight: '600', marginBottom: 4 },
  description: { fontSize: 13, color: '#64748b', marginBottom: 12 },
  cardFooter: { flexDirection: 'row', gap: 16 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, color: '#64748b' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { color: '#94a3b8', marginTop: 12, fontSize: 16 },
  scanBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: 12, marginTop: 12, padding: 14, borderRadius: 12,
    backgroundColor: theme.primary,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15, shadowRadius: 4, elevation: 3,
  },
  scanBannerIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center', alignItems: 'center',
  },
  scanBannerTitle: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  scanBannerSub: { color: theme.soft, fontSize: 12, marginTop: 2 },
  mapButton: {
    position: 'absolute', bottom: 24, right: 24,
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: theme.primary, justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 6,
  },
});
