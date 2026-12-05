import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';

export default function WelcomeScreen({ navigation }) {
  const { t } = useLanguage();
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1d4ed8" />

      {/* Language switcher */}
      <View style={{ position: 'absolute', top: 40, right: 16, zIndex: 10 }}>
        <LanguageSelector color="#fff" showLabel />
      </View>

      {/* Hero Section */}
      <View style={styles.hero}>
        <View style={styles.logoCircle}>
          <Ionicons name="flash" size={48} color="#fff" />
        </View>
        <Text style={styles.appName}>{t('appName')}</Text>
        <Text style={styles.tagline}>{t('tagline')}</Text>
      </View>

      {/* Options */}
      <View style={styles.options}>
        {/* Public Access */}
        <TouchableOpacity
          style={styles.publicBtn}
          onPress={() => navigation.replace('Public')}
          activeOpacity={0.8}
        >
          <View style={styles.btnIconWrap}>
            <Ionicons name="people-outline" size={28} color="#1d4ed8" />
          </View>
          <View style={styles.btnTextWrap}>
            <Text style={styles.publicBtnTitle}>Public Access</Text>
            <Text style={styles.publicBtnSubtitle}>
              Scan QR, register complaint, track status, view map
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94a3b8" />
        </TouchableOpacity>

        {/* Staff Login */}
        <TouchableOpacity
          style={styles.staffBtn}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.8}
        >
          <View style={styles.staffBtnIconWrap}>
            <Ionicons name="lock-closed" size={28} color="#fff" />
          </View>
          <View style={styles.btnTextWrap}>
            <Text style={styles.staffBtnTitle}>{t('staffLoginBtn')}</Text>
            <Text style={styles.staffBtnSubtitle}>
              Officers, field staff & surveyors
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="rgba(255,255,255,0.6)" />
        </TouchableOpacity>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>Mela Seva v1.0</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  hero: {
    backgroundColor: '#1d4ed8',
    paddingTop: 60,
    paddingBottom: 48,
    alignItems: 'center',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  appName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 1,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 6,
  },
  options: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 16,
  },
  publicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  staffBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1d4ed8',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  btnIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#eff6ff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  staffBtnIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  btnTextWrap: {
    flex: 1,
  },
  publicBtnTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
  },
  publicBtnSubtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  staffBtnTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  staffBtnSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  footer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#94a3b8',
  },
});
