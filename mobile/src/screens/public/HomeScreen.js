import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import { useTheme } from '../../theme';

export default function HomeScreen({ navigation }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();

  const quickActions = [
    { icon: 'qr-code', title: t('scanQRCode'), desc: t('scanQRDesc'), screen: 'Scan QR', color: theme.primary },
    { icon: 'map', title: t('smartMap'), desc: t('smartMapDesc'), screen: 'Map', color: '#059669' },
    { icon: 'clipboard', title: t('registerComplaint'), desc: t('registerComplaintDesc'), screen: 'Register', color: '#dc2626' },
    { icon: 'search', title: t('trackComplaint'), desc: t('trackComplaintDesc'), screen: 'Track', color: '#7c3aed' },
  ];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.hero}>
        <Ionicons name="location" size={48} color="#fff" />
        <Text style={styles.heroTitle}>{t('appName')}</Text>
        <Text style={styles.heroSubtitle}>{t('heroSubtitle')}</Text>
      </View>

      <View style={styles.actionsGrid}>
        {quickActions.map((action, index) => (
          <TouchableOpacity
            key={index}
            style={styles.actionCard}
            onPress={() => navigation.navigate(action.screen)}
          >
            <View style={[styles.actionIcon, { backgroundColor: action.color + '15' }]}>
              <Ionicons name={action.icon} size={28} color={action.color} />
            </View>
            <Text style={styles.actionTitle}>{action.title}</Text>
            <Text style={styles.actionDesc}>{action.desc}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.infoSection}>
        <Text style={styles.infoTitle}>{t('aboutTitle')}</Text>
        <Text style={styles.infoText}>{t('aboutText')}</Text>
      </View>

      <View style={styles.helpSection}>
        <Ionicons name="information-circle" size={20} color="#64748b" />
        <Text style={styles.helpText}>{t('noLoginRequired')}</Text>
      </View>

      {/* Staff login link */}
      <TouchableOpacity
        style={styles.staffLink}
        onPress={() => {
          // Navigate up to RootStack level to access Login screen
          let nav = navigation;
          while (nav.getParent()) {
            nav = nav.getParent();
          }
          nav.navigate('Login');
        }}
      >
        <Ionicons name="lock-closed-outline" size={16} color="#94a3b8" />
        <Text style={styles.staffLinkText}>{t('staffLoginBtn')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  hero: {
    backgroundColor: theme.primary, padding: 32, alignItems: 'center',
    borderBottomLeftRadius: 24, borderBottomRightRadius: 24,
  },
  heroTitle: { fontSize: 28, fontWeight: 'bold', color: '#fff', marginTop: 12 },
  heroSubtitle: { fontSize: 14, color: '#bfdbfe', textAlign: 'center', marginTop: 8 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 16, gap: 12 },
  actionCard: {
    width: '47%', backgroundColor: '#fff', borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  actionIcon: {
    width: 48, height: 48, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  actionTitle: { fontSize: 15, fontWeight: 'bold', color: '#1e293b', marginBottom: 4 },
  actionDesc: { fontSize: 12, color: '#64748b' },
  infoSection: { marginHorizontal: 16, marginBottom: 12, backgroundColor: '#fff', borderRadius: 12, padding: 16 },
  infoTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 8 },
  infoText: { fontSize: 14, color: '#64748b', lineHeight: 22 },
  helpSection: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 16, marginBottom: 24,
    backgroundColor: '#f0f9ff', borderRadius: 12, padding: 12,
  },
  helpText: { flex: 1, fontSize: 13, color: '#475569' },
  staffLink: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 16, marginBottom: 24,
  },
  staffLinkText: { fontSize: 14, color: '#94a3b8', fontWeight: '500' },
});
