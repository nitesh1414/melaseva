import React, { useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, StatusBar, Animated, Image, Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../../i18n';
import { useTheme, shadows } from '../../theme';
import LanguageSelector from '../../components/LanguageSelector';

// Small stagger helper: cards fade + lift as the screen mounts.
function Rise({ delay = 0, children, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1, duration: 420, delay,
      easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[style, {
        opacity: v,
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
      }]}
    >
      {children}
    </Animated.View>
  );
}

export default function WelcomeScreen({ navigation }) {
  const { t } = useLanguage();
  const { theme, projectName, logoUrl } = useTheme();
  const heroScale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    Animated.spring(heroScale, {
      toValue: 1, friction: 6, tension: 70, useNativeDriver: true,
    }).start();
  }, [heroScale]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.canvas }]}>
      <StatusBar barStyle="light-content" backgroundColor={theme.primary} />

      {/* Language switcher */}
      <View style={{ position: 'absolute', top: 40, right: 16, zIndex: 10 }}>
        <LanguageSelector color="#fff" showLabel />
      </View>

      {/* Hero Section */}
      <Animated.View style={[styles.hero, { backgroundColor: theme.primary, transform: [{ scale: heroScale }] }]}>
        <View style={styles.logoCircle}>
          {logoUrl
            ? <Image source={{ uri: logoUrl }} style={styles.logoImg} resizeMode="contain" />
            : <Ionicons name="flash" size={44} color={theme.primary} />}
        </View>
        <Text style={styles.appName}>{projectName || t('appName')}</Text>
        <Text style={styles.tagline}>{t('tagline')}</Text>
        <View style={styles.heroPill}>
          <View style={styles.heroDot} />
          <Text style={styles.heroPillText}>Live · Mela Seva 2026</Text>
        </View>
      </Animated.View>

      {/* Options */}
      <View style={styles.options}>
        {/* Public Access */}
        <Rise delay={120}>
        <TouchableOpacity
          style={[styles.publicBtn, shadows.card]}
          onPress={() => navigation.replace('Public')}
          activeOpacity={0.8}
        >
          <View style={[styles.btnIconWrap, { backgroundColor: theme.soft }]}>
            <Ionicons name="people-outline" size={28} color={theme.primary} />
          </View>
          <View style={styles.btnTextWrap}>
            <Text style={styles.publicBtnTitle}>Public Access</Text>
            <Text style={styles.publicBtnSubtitle}>
              Scan QR, register complaint, track status, view map
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94a3b8" />
        </TouchableOpacity>
        </Rise>

        {/* Staff Login */}
        <Rise delay={200}>
        <TouchableOpacity
          style={[styles.staffBtn, { backgroundColor: theme.primary, shadowColor: theme.primary }]}
          onPress={() => navigation.navigate('Login')}
          activeOpacity={0.85}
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
        </Rise>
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
    backgroundColor: '#fafbfb',
  },
  hero: {
    paddingTop: 56,
    paddingBottom: 48,
    alignItems: 'center',
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    overflow: 'hidden',
  },
  logoCircle: {
    width: 74,
    height: 74,
    borderRadius: 24,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    ...shadows.card,
  },
  logoImg: { width: 46, height: 46 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 14,
  },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#4ade80' },
  heroPillText: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '600' },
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
    borderRadius: 16,
    padding: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  btnIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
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
