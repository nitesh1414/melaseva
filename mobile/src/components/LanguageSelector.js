import React, { useState, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, Modal, StyleSheet, TextInput,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage, LANGUAGES } from '../i18n';
import { useTheme } from '../theme';

/**
 * Language picker.
 *
 * One menu, every language the app supports. English/Hindi/Marathi are
 * hand-written and instant; the rest are translated live through Google
 * Translate (proxied by our API) and cached on the device, so picking Marathi
 * today and Odia tomorrow both just work.
 *
 * There is no "switch to Hindi / English" toggle — the choice lives here and
 * is remembered between launches.
 */
export default function LanguageSelector({ color = '#fff', showLabel = false, variant = 'dark' }) {
  const { language, setLanguage, t, translating } = useLanguage();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const current = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) => l.name.toLowerCase().includes(q) || l.nativeName.includes(query.trim()),
    );
  }, [query]);

  const close = () => { setOpen(false); setQuery(''); };

  const isLight = variant === 'light';

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        style={[styles.trigger, isLight && styles.triggerLight]}
        accessibilityLabel={t('selectLanguage')}
        accessibilityRole="button"
      >
        {translating
          ? <ActivityIndicator size="small" color={isLight ? theme.primary : color} />
          : <Ionicons name="language" size={20} color={isLight ? theme.primary : color} />}
        {showLabel && (
          <Text style={[styles.triggerLabel, { color: isLight ? theme.primary : color }]} numberOfLines={1}>
            {current.nativeName}
          </Text>
        )}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={close} />

          <View style={styles.sheet}>
            <View style={styles.grabber} />

            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{t('selectLanguage')}</Text>
                <Text style={styles.subtitle}>
                  {translating ? 'Translating…' : 'Your choice is remembered'}
                </Text>
              </View>
              <TouchableOpacity onPress={close} style={styles.closeBtn} accessibilityLabel="Close">
                <Ionicons name="close" size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.searchWrap}>
              <Ionicons name="search" size={16} color="#94a3b8" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search a language…"
                placeholderTextColor="#94a3b8"
                style={styles.search}
                autoCorrect={false}
              />
              {query ? (
                <TouchableOpacity onPress={() => setQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#cbd5e1" />
                </TouchableOpacity>
              ) : null}
            </View>

            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
              {results.length === 0 && (
                <Text style={styles.empty}>No language matches “{query}”</Text>
              )}
              {results.map((lang) => {
                const active = language === lang.code;
                return (
                  <TouchableOpacity
                    key={lang.code}
                    style={[styles.option, active && styles.optionActive]}
                    onPress={() => { setLanguage(lang.code); close(); }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optionNative, active && styles.optionActiveText]}>
                        {lang.nativeName}
                      </Text>
                      <Text style={styles.optionName}>{lang.name}</Text>
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={22} color={theme.primary} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.footnote}>
              Powered by Google Translate · works offline from cache
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (theme) => StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5 },
  triggerLight: {
    backgroundColor: theme.soft, borderRadius: 10,
    borderWidth: 1, borderColor: theme.soft,
  },
  triggerLabel: { fontSize: 13, fontWeight: '700', maxWidth: 90 },
  backdrop: { flex: 1, backgroundColor: 'rgba(6,7,11,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingBottom: 22, maxHeight: '86%',
  },
  grabber: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: '#e2e8f0',
    alignSelf: 'center', marginTop: 10, marginBottom: 4,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: '#f1f5f9',
    justifyContent: 'center', alignItems: 'center',
  },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 20, marginBottom: 8, paddingHorizontal: 12,
    backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0',
  },
  search: { flex: 1, paddingVertical: 10, fontSize: 14, color: '#0f172a' },
  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 13,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  optionActive: { backgroundColor: theme.soft },
  optionNative: { fontSize: 16, fontWeight: '600', color: '#0f172a' },
  optionActiveText: { color: theme.primary },
  optionName: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  empty: { textAlign: 'center', color: '#94a3b8', paddingVertical: 28, fontSize: 13 },
  footnote: {
    textAlign: 'center', fontSize: 11, color: '#94a3b8',
    paddingTop: 12, paddingHorizontal: 20,
  },
});
