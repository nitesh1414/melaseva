import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage, LANGUAGES } from '../i18n';

/**
 * Globe button + language modal.
 * - Switches the app UI language (English / हिन्दी / मराठी)
 * - "Open Google Translate" launches Google Translate for any other language
 */
export default function LanguageSelector({ color = '#fff', showLabel = false }) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        style={styles.trigger}
        accessibilityLabel={t('selectLanguage')}
      >
        <Ionicons name="language" size={22} color={color} />
        {showLabel && <Text style={[styles.triggerLabel, { color }]}>{t('language')}</Text>}
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <Ionicons name="language" size={20} color="#1d4ed8" />
              <Text style={styles.title}>{t('selectLanguage')}</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Ionicons name="close" size={22} color="#64748b" />
              </TouchableOpacity>
            </View>

            {LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.code}
                style={[styles.option, language === lang.code && styles.optionActive]}
                onPress={() => { setLanguage(lang.code); setOpen(false); }}
              >
                <View>
                  <Text style={[styles.optionNative, language === lang.code && styles.optionTextActive]}>
                    {lang.nativeName}
                  </Text>
                  <Text style={styles.optionName}>{lang.name}</Text>
                </View>
                {language === lang.code && <Ionicons name="checkmark-circle" size={22} color="#1d4ed8" />}
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              style={styles.googleBtn}
              onPress={() => {
                setOpen(false);
                Linking.openURL('https://translate.google.com/').catch(() => {});
              }}
            >
              <Ionicons name="open-outline" size={18} color="#1d4ed8" />
              <Text style={styles.googleBtnText}>Google Translate (other languages)</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },
  triggerLabel: { fontSize: 13, fontWeight: '600' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 16, borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  title: { flex: 1, fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  option: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  optionActive: { backgroundColor: '#eff6ff' },
  optionNative: { fontSize: 16, fontWeight: '600', color: '#1e293b' },
  optionTextActive: { color: '#1d4ed8' },
  optionName: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 14, backgroundColor: '#f8fafc', justifyContent: 'center',
  },
  googleBtnText: { fontSize: 13, color: '#1d4ed8', fontWeight: '600' },
});
