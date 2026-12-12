import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView,
  Platform, ScrollView, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../services/api';
import { useLanguage } from '../../i18n';
import LanguageSelector from '../../components/LanguageSelector';
import { useTheme } from '../../theme';

export default function LoginScreen({ onLogin, navigation }) {
  const { t } = useLanguage();
  const { theme, projectName, logoUrl } = useTheme();
  const styles = makeStyles(theme);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [secureText, setSecureText] = useState(true);

  const handleLogin = async () => {
    if (!identifier.trim() || !password.trim()) {
      Alert.alert(t('error'), `${t('loginIdOrMobile')} + ${t('password')}`);
      return;
    }

    // 10-digit number → mobile login; anything else → Login ID
    const trimmed = identifier.trim();
    const credentials = /^\d{10}$/.test(trimmed)
      ? { mobile: trimmed, password }
      : { loginId: trimmed, password };

    setLoading(true);
    try {
      const response = await api.post('/auth/login', credentials);

      if (response.data.success) {
        const { accessToken } = response.data.data;
        const user = response.data.data.user;
        await onLogin(accessToken, user);
      }
    } catch (error) {
      const message = error.response?.data?.message || 'Login failed. Please try again.';
      Alert.alert('Login Failed', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Back button */}
        <TouchableOpacity
          onPress={() => navigation?.canGoBack() ? navigation.goBack() : navigation?.replace('Welcome')}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color="#64748b" />
          <Text style={styles.backBtnText}>{t('back')}</Text>
        </TouchableOpacity>

        {/* Language switcher */}
        <View style={styles.langBtn}>
          <LanguageSelector variant="light" showLabel />
        </View>

        <View style={styles.header}>
          <View style={[styles.logoContainer, { backgroundColor: `${theme.primary}14` }]}>
            {logoUrl ? (
              <Image source={{ uri: logoUrl }} style={styles.logoImage} resizeMode="contain" />
            ) : (
              <View style={[styles.logoBadge, { backgroundColor: theme.primary }]}>
                <Text style={styles.logoBadgeText}>
                  {(projectName || 'MS').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.title}>{projectName}</Text>
          <Text style={styles.subtitle}>{t('staffLogin')}</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputContainer}>
            <Ionicons name="person" size={20} color="#64748b" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={t('loginIdOrMobile')}
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor="#94a3b8"
            />
          </View>

          <View style={styles.inputContainer}>
            <Ionicons name="lock-closed" size={20} color="#64748b" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder={t('password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={secureText}
              placeholderTextColor="#94a3b8"
            />
            <TouchableOpacity onPress={() => setSecureText(!secureText)} style={styles.eyeIcon}>
              <Ionicons name={secureText ? 'eye-off' : 'eye'} size={20} color="#64748b" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.loginButton, loading && styles.disabledButton]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.loginButtonText}>{t('login')}</Text>
            )}
          </TouchableOpacity>
        </View>

        <Text style={styles.footerText}>
          For public use, just open the app — no login required.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: 60 },
  backBtn: {
    position: 'absolute', top: 50, left: 20, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', padding: 8,
  },
  langBtn: { position: 'absolute', top: 50, right: 20, zIndex: 10 },
  backBtnText: { fontSize: 15, color: '#64748b', marginLeft: 4, fontWeight: '500' },
  header: { alignItems: 'center', marginBottom: 48 },
  logoContainer: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: theme.soft, justifyContent: 'center', alignItems: 'center',
    marginBottom: 16,
  },
  logoImage: { width: 62, height: 62 },
  logoBadge: {
    width: 62, height: 62, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
  },
  logoBadgeText: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  title: { fontSize: 32, fontWeight: 'bold', color: '#1e293b' },
  subtitle: { fontSize: 14, color: '#64748b', marginTop: 4 },
  form: { gap: 16 },
  inputContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1, borderColor: '#e2e8f0', paddingHorizontal: 16,
  },
  inputIcon: { marginRight: 12 },
  input: { flex: 1, paddingVertical: 16, fontSize: 16, color: '#1e293b' },
  eyeIcon: { padding: 8 },
  loginButton: {
    backgroundColor: theme.primary, borderRadius: 12,
    paddingVertical: 16, alignItems: 'center', marginTop: 8,
  },
  loginButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  disabledButton: { opacity: 0.7 },
  footerText: { textAlign: 'center', color: '#94a3b8', fontSize: 13, marginTop: 24 },
});
