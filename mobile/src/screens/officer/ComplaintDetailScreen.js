import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, Linking, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { useFocusEffect } from '@react-navigation/native';
import api from '../../services/api';
import { useLanguage } from '../../i18n';
import { useTheme } from '../../theme';

const statusColors = {
  NEW: '#3b82f6', RECEIVED: '#8b5cf6', ASSIGNED: '#f59e0b',
  IN_PROGRESS: '#f97316', RESOLVED: '#22c55e', CLOSED: '#6b7280',
  REJECTED: '#ef4444', VERIFIED: '#06b6d4',
};

export default function ComplaintDetailScreen({ route, navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  // Keep our own copy: after a stage is recorded the complaint's status moves,
  // and the screen has to show that straight away rather than the stale object
  // passed in by the list.
  const [complaint, setComplaint] = useState(route.params?.complaint);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await api.get(`/complaints/${complaint._id}`);
      if (res.data?.success) setComplaint(res.data.data);
    } catch (e) {
      console.log('refresh failed', e?.message);
    }
  }, [complaint?._id]);

  // Refresh whenever the screen comes back into focus (e.g. returning from
  // WorkStage) but not on the very first mount, where params are already fresh.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) { firstFocus.current = false; return; }
      reload();
    }, [reload])
  );

  const statusLabel = (s) => t(`status_${s}`) !== `status_${s}` ? t(`status_${s}`) : (s || '').replace(/_/g, ' ');

  const updateStatus = async (newStatus) => {
    Alert.alert(
      t('confirm'),
      `${t('changeStatusTo')} ${statusLabel(newStatus)}?`,
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('confirm'),
          onPress: async () => {
            setLoading(true);
            try {
              const response = await api.put(`/complaints/${complaint._id}/status`, {
                status: newStatus,
              });
              if (response.data.success) {
                Alert.alert(t('success'), `${t('statusUpdated')} ${statusLabel(newStatus)}`);
                navigation.goBack();
              }
            } catch (error) {
              Alert.alert(t('error'), error.response?.data?.message || t('failedUpdateStatus'));
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // Who am I — COMPLETE and REASSIGN belong to the assigned officer only
  const [me, setMe] = useState(null);
  useEffect(() => {
    SecureStore.getItemAsync('userData')
      .then((raw) => setMe(raw ? JSON.parse(raw) : null))
      .catch(() => setMe(null));
  }, []);

  // Stage availability mirrors the server's WORK_ACTION_TRANSITIONS plus the
  // assignment rule: the holder closes the work out or hands it on.
  const OPEN_STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'];
  const assigneeId = complaint.assignedTo?._id || complaint.assignedTo || null;
  const assigneeName = complaint.assignedTo?.name || null;
  // While the user is still loading, don't flash buttons the server may refuse.
  const isAssignee = !!me && !!assigneeId && String(me._id || me.id) === String(assigneeId);
  const holdsWork = !assigneeId || isAssignee;

  const canStart = ['ASSIGNED', 'REOPENED', 'ESCALATED'].includes(complaint.status) && holdsWork;
  const canComplete = complaint.status === 'IN_PROGRESS' && holdsWork;
  const canReassign = OPEN_STATUSES.includes(complaint.status) && holdsWork;
  const canReject = OPEN_STATUSES.includes(complaint.status);
  const lockedOut = OPEN_STATUSES.includes(complaint.status) && !holdsWork;
  const workLog = complaint.workLog || [];
  // Newest first, so the most recent movement is at the top.
  const statusHistory = [...(complaint.statusHistory || [])].reverse();

  const actionColor = (a) => ({
    START_WORK: '#f59e0b', COMPLETE: '#16a34a', REASSIGN: '#6366f1', REJECT: '#ef4444',
  }[a] || '#64748b');

  const resolveUrl = (u) => (u && u.startsWith('/')
    ? `${(api.defaults.baseURL || '').replace(/\/api$/, '')}${u}`
    : u);

  const openMap = () => {
    if (complaint.location?.coordinates) {
      const [lng, lat] = complaint.location.coordinates;
      const url = `https://maps.google.com/maps?q=${lat},${lng}`;
      Linking.openURL(url);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.idRow}>
          <Text style={styles.complaintId}>#{complaint.complaintId}</Text>
          <View style={[styles.badge, { backgroundColor: statusColors[complaint.status] }]}>
            <Text style={styles.badgeText}>{statusLabel(complaint.status)}</Text>
          </View>
        </View>
        <Text style={styles.category}>{complaint.category}</Text>
      </View>

      {/* Description */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('description')}</Text>
        <Text style={styles.description}>{complaint.description}</Text>
      </View>

      {/* Reporter Info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('reporterInfo')}</Text>
        <View style={styles.infoRow}>
          <Ionicons name="person" size={16} color="#64748b" />
          <Text style={styles.infoText}>{complaint.reporterName || t('anonymous')}</Text>
        </View>
        {complaint.reporterMobile && (
          <View style={styles.infoRow}>
            <Ionicons name="call" size={16} color="#64748b" />
            <Text style={styles.infoText}>{complaint.reporterMobile}</Text>
          </View>
        )}
      </View>

      {/* Location */}
      {complaint.location?.coordinates && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('location')}</Text>
          <TouchableOpacity style={styles.mapLink} onPress={openMap}>
            <Ionicons name="location" size={16} color={theme.primary} />
            <Text style={styles.mapLinkText}>{t('openInGoogleMaps')}</Text>
          </TouchableOpacity>
          <Text style={styles.coords}>
            Lat: {complaint.location.coordinates[1]?.toFixed(6)}, Lng: {complaint.location.coordinates[0]?.toFixed(6)}
          </Text>
        </View>
      )}

      {/* Images */}
      {complaint.images && complaint.images.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('photos')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {complaint.images.map((img, index) => (
              <Image key={index} source={{ uri: img }} style={styles.image} />
            ))}
          </ScrollView>
        </View>
      )}

      {/* Status history — every status the complaint has passed through, with
          who moved it and why. This is what staff read when a complaint comes
          back to them or lands in their Resolved list. */}
      {statusHistory.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('statusHistory')}</Text>
          {statusHistory.map((entry, index) => (
            <View key={index} style={styles.timelineItem}>
              <View style={[styles.timelineDot, { backgroundColor: statusColors[entry.status] || '#94a3b8' }]} />
              <View style={styles.timelineContent}>
                <View style={styles.historyHead}>
                  <View style={[styles.statusBadge, { backgroundColor: statusColors[entry.status] || '#6b7280' }]}>
                    <Text style={styles.statusBadgeText}>{statusLabel(entry.status)}</Text>
                  </View>
                  {entry.fromStatus && (
                    <Text style={styles.historyFrom}>from {statusLabel(entry.fromStatus)}</Text>
                  )}
                </View>
                {entry.remarks ? (
                  <Text style={styles.timelineText}>{entry.remarks}</Text>
                ) : null}
                <Text style={styles.timelineTime}>
                  {entry.changedAt ? new Date(entry.changedAt).toLocaleString() : ''}
                  {entry.changedBy?.name ? ` · ${entry.changedBy.name}` : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* ── Assigned-work stages ───────────────────────────────
          Every stage opens WorkStageScreen, which requires a written reason
          and a camera photo stamped with GIS + asset information. */}
      <View style={styles.workSection}>
        <Text style={styles.workTitle}>{t('workStages')}</Text>
        <Text style={styles.workHint}>
          Each stage records a reason, your GPS and a geo-stamped camera photo.
        </Text>

        {canStart && (
          <TouchableOpacity
            style={[styles.workBtn, { backgroundColor: '#f59e0b' }]}
            onPress={() => navigation.navigate('WorkStage', { complaint, action: 'START_WORK' })}
          >
            <Ionicons name="play-circle" size={20} color="#fff" />
            <Text style={styles.workBtnText}>{t('startWork')}</Text>
          </TouchableOpacity>
        )}

        {canComplete && (
          <TouchableOpacity
            style={[styles.workBtn, { backgroundColor: '#16a34a' }]}
            onPress={() => navigation.navigate('WorkStage', { complaint, action: 'COMPLETE' })}
          >
            <Ionicons name="checkmark-done-circle" size={20} color="#fff" />
            <Text style={styles.workBtnText}>{t('completed')}</Text>
          </TouchableOpacity>
        )}

        {canReassign && (
          <TouchableOpacity
            style={[styles.workBtn, { backgroundColor: '#6366f1' }]}
            onPress={() => navigation.navigate('WorkStage', { complaint, action: 'REASSIGN' })}
          >
            <Ionicons name="swap-horizontal" size={20} color="#fff" />
            <Text style={styles.workBtnText}>{t('reassignDept')}</Text>
          </TouchableOpacity>
        )}

        {canReject && (
          <TouchableOpacity
            style={[styles.workBtn, { backgroundColor: '#ef4444' }]}
            onPress={() => navigation.navigate('WorkStage', { complaint, action: 'REJECT' })}
          >
            <Ionicons name="close-circle" size={20} color="#fff" />
            <Text style={styles.workBtnText}>{t('reject')}</Text>
          </TouchableOpacity>
        )}

        {/* Completed and Reassign belong to whoever holds the work — say so
            rather than leaving the reader wondering where the buttons went */}
        {lockedOut && (
          <View style={styles.lockNote}>
            <Ionicons name="lock-closed" size={15} color="#92400e" />
            <Text style={styles.lockNoteText}>
              This work is assigned to {assigneeName || t('anotherOfficer')}. Only
              they can mark it completed or send it to another department.
            </Text>
          </View>
        )}

        {!canStart && !canComplete && !canReassign && !canReject && !lockedOut && (
          <Text style={styles.workDone}>
            This work is {String(complaint.status || '').replace(/_/g, ' ').toLowerCase()} — no further stages available.
          </Text>
        )}
      </View>

      {/* Work log — every stage with its reason and stamped evidence */}
      {workLog.length > 0 && (
        <View style={styles.workSection}>
          <Text style={styles.workTitle}>{t('workLog')}</Text>
          {workLog.map((entry, idx) => (
            <View key={idx} style={[styles.logEntry, { borderLeftColor: actionColor(entry.action) }]}>
              <View style={styles.logHead}>
                <Text style={[styles.logAction, { color: actionColor(entry.action) }]}>
                  {String(entry.action || '').replace(/_/g, ' ')}
                </Text>
                <Text style={styles.logTime}>{new Date(entry.actedAt).toLocaleString()}</Text>
              </View>
              <Text style={styles.logReason}>{entry.reason}</Text>
              {entry.remarks ? <Text style={styles.logRemarks}>{entry.remarks}</Text> : null}
              {entry.distanceToTagMeters != null && (
                <Text style={styles.logMeta}>📍 {entry.distanceToTagMeters} m from the QR tag</Text>
              )}
              {entry.photos && entry.photos.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                  {entry.photos.map((ph, i) => (
                    <Image key={i} source={{ uri: resolveUrl(ph.url) }} style={styles.logPhoto} />
                  ))}
                </ScrollView>
              )}
            </View>
          ))}
        </View>
      )}

    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { backgroundColor: '#fff', padding: 20, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  idRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  complaintId: { fontSize: 18, fontWeight: 'bold', color: theme.primary },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  category: { fontSize: 16, color: '#475569', fontWeight: '600' },
  section: { backgroundColor: '#fff', marginHorizontal: 12, marginTop: 12, borderRadius: 12, padding: 16 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', color: '#475569', marginBottom: 8 },
  description: { fontSize: 14, color: '#64748b', lineHeight: 22 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  infoText: { fontSize: 14, color: '#475569' },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  mapLinkText: { fontSize: 14, color: theme.primary, fontWeight: '600' },
  coords: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
  image: { width: 150, height: 150, borderRadius: 8, marginRight: 8 },
  historyHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  historyFrom: { fontSize: 10, color: '#94a3b8' },
  timelineItem: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, paddingLeft: 8 },
  timelineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.primary, marginTop: 6 },
  timelineContent: { marginLeft: 12 },
  timelineText: { fontSize: 14, color: '#475569' },
  timelineTime: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  actions: { flexDirection: 'row', padding: 16, gap: 12, marginTop: 12 },
  actionBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  actionBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  lockNote: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, marginTop: 4,
  },
  lockNoteText: { flex: 1, fontSize: 12, color: '#92400e', lineHeight: 17 },
  workSection: { backgroundColor: '#fff', marginHorizontal: 12, marginTop: 12, borderRadius: 12, padding: 16 },
  workTitle: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  workHint: { fontSize: 12, color: '#64748b', marginTop: 4, marginBottom: 12, lineHeight: 17 },
  workBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 10, marginBottom: 10,
  },
  workBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  workDone: { fontSize: 13, color: '#94a3b8', fontStyle: 'italic' },
  logEntry: {
    borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 8, marginTop: 12,
    backgroundColor: '#f8fafc', borderRadius: 6,
  },
  logHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logAction: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 0.5 },
  logTime: { fontSize: 10, color: '#94a3b8' },
  logReason: { fontSize: 13, color: '#334155', marginTop: 4 },
  logRemarks: { fontSize: 12, color: '#64748b', marginTop: 2, fontStyle: 'italic' },
  logMeta: { fontSize: 11, color: theme.primary, marginTop: 4 },
  logPhoto: { width: 90, height: 90, borderRadius: 6, marginRight: 8 },
});
