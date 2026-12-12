import { useState, useEffect } from 'react';

const GOOGLE_TRANSLATE_API_KEY = import.meta.env.VITE_GOOGLE_TRANSLATE_API_KEY;

// ─── Free Google Website Translator widget (no API key needed) ──────────────
// The official Google Translate element translates the WHOLE page in-place.
// Language selection is persisted via the `googtrans` cookie so it survives
// reloads and applies automatically on the next visit.
const WIDGET_LANGS = 'en,hi,mr,gu,ta,te,kn,bn,pa,ur';

function setGoogTransCookie(lang) {
  const value = `/en/${lang}`;
  document.cookie = `googtrans=${value};path=/`;
  // Also set for the exact host so it works on subdomains / preview hosts
  document.cookie = `googtrans=${value};path=/;domain=${window.location.hostname}`;
}

function clearGoogTransCookie() {
  const expire = 'expires=Thu, 01 Jan 1970 00:00:00 GMT';
  document.cookie = `googtrans=;path=/;${expire}`;
  document.cookie = `googtrans=;path=/;domain=${window.location.hostname};${expire}`;
  document.cookie = `googtrans=;path=/;domain=.${window.location.hostname};${expire}`;
}

function loadTranslateWidget() {
  if (window.__gtWidgetRequested) return;
  window.__gtWidgetRequested = true;

  // Hidden container for the widget
  let el = document.getElementById('google_translate_element');
  if (!el) {
    el = document.createElement('div');
    el.id = 'google_translate_element';
    el.style.display = 'none';
    document.body.appendChild(el);
  }

  window.googleTranslateElementInit = () => {
    try {
      new window.google.translate.TranslateElement(
        {
          pageLanguage: 'en',
          includedLanguages: WIDGET_LANGS,
          autoDisplay: false,
        },
        'google_translate_element'
      );
      window.__gtWidgetReady = true;
    } catch (e) {
      console.warn('Google Translate widget init failed:', e);
    }
  };

  const script = document.createElement('script');
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
  script.async = true;
  script.onerror = () => console.warn('Google Translate widget could not be loaded (offline or blocked).');
  document.body.appendChild(script);
}

/**
 * Custom hook for Google Translate.
 * - Whole-page translation via the free Google Website Translator widget.
 * - Optional label translation via the REST API when VITE_GOOGLE_TRANSLATE_API_KEY is set.
 */
export const useGoogleTranslate = () => {
  const [currentLanguage, setCurrentLanguage] = useState(
    () => localStorage.getItem('appLanguage') || 'en'
  );
  const [translations, setTranslations] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  // Boot the widget once; it auto-applies the persisted googtrans cookie
  useEffect(() => {
    const saved = localStorage.getItem('appLanguage');
    if (saved && saved !== 'en') {
      setGoogTransCookie(saved);
      loadTranslateWidget();
    }
  }, []);

  /**
   * Translate text using Google Translate API
   * @param {string} text - Text to translate
   * @param {string} targetLang - Target language code (e.g., 'hi', 'mr')
   * @param {string} sourceLang - Source language code (default: 'en')
   * @returns {Promise<string>} Translated text
   */
  const translate = async (text, targetLang = currentLanguage, sourceLang = 'en') => {
    if (!GOOGLE_TRANSLATE_API_KEY) {
      console.warn('Google Translate API key not configured');
      return text;
    }

    if (!text || text.trim() === '') {
      return text;
    }

    if (targetLang === sourceLang) {
      return text;
    }

    try {
      const response = await fetch(
        `https://translation.googleapis.com/language/translate/v2?key=${GOOGLE_TRANSLATE_API_KEY}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            q: text,
            source: sourceLang,
            target: targetLang,
            format: 'text',
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Translation API error: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data.translations[0].translatedText;
    } catch (error) {
      console.error('Translation error:', error);
      return text; // Return original text on error
    }
  };

  /**
   * Translate multiple texts at once
   * @param {Array<string>} texts - Array of texts to translate
   * @param {string} targetLang - Target language code
   * @param {string} sourceLang - Source language code
   * @returns {Promise<Array<string>>} Array of translated texts
   */
  const translateBatch = async (texts, targetLang = currentLanguage, sourceLang = 'en') => {
    if (!GOOGLE_TRANSLATE_API_KEY) {
      console.warn('Google Translate API key not configured');
      return texts;
    }

    if (targetLang === sourceLang) {
      return texts;
    }

    try {
      const response = await fetch(
        `https://translation.googleapis.com/language/translate/v2?key=${GOOGLE_TRANSLATE_API_KEY}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            q: texts,
            source: sourceLang,
            target: targetLang,
            format: 'text',
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`Translation API error: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data.translations.map(t => t.translatedText);
    } catch (error) {
      console.error('Batch translation error:', error);
      return texts;
    }
  };

  /**
   * Translate UI labels/strings
   * @param {Object} labels - Object with label keys and English values
   * @param {string} targetLang - Target language code
   * @returns {Promise<Object>} Object with translated values
   */
  const translateLabels = async (labels, targetLang = currentLanguage) => {
    if (!GOOGLE_TRANSLATE_API_KEY || targetLang === 'en') {
      return labels;
    }

    setIsLoading(true);
    try {
      const keys = Object.keys(labels);
      const values = Object.values(labels);
      
      const translatedValues = await translateBatch(values, targetLang, 'en');
      
      const translatedLabels = {};
      keys.forEach((key, index) => {
        translatedLabels[key] = translatedValues[index];
      });
      
      setTranslations(translatedLabels);
      return translatedLabels;
    } catch (error) {
      console.error('Label translation error:', error);
      return labels;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Change current language.
   * Persists the choice, updates the googtrans cookie and applies the
   * translation live via the widget (falls back to a reload).
   * @param {string} langCode - Language code to switch to
   */
  const changeLanguage = (langCode) => {
    setCurrentLanguage(langCode);
    localStorage.setItem('appLanguage', langCode);

    if (langCode === 'en') {
      clearGoogTransCookie();
    } else {
      setGoogTransCookie(langCode);
      loadTranslateWidget();
    }

    // Try live switch through the widget's hidden <select>
    const tryLiveSwitch = () => {
      const combo = document.querySelector('.goog-te-combo');
      if (combo) {
        combo.value = langCode === 'en' ? '' : langCode;
        combo.dispatchEvent(new Event('change'));
        return true;
      }
      return false;
    };

    if (!tryLiveSwitch()) {
      // Widget not ready yet — reload so the cookie is applied on boot
      setTimeout(() => {
        if (!tryLiveSwitch()) window.location.reload();
      }, 600);
    }
  };

  return {
    currentLanguage,
    translations,
    isLoading,
    translate,
    translateBatch,
    translateLabels,
    changeLanguage,
  };
};

/**
 * Component wrapper for translated text
 */
export const TranslatedText = ({ text, targetLang, sourceLang = 'en', fallback = text }) => {
  const [translatedText, setTranslatedText] = useState(fallback);
  const { translate } = useGoogleTranslate();

  useEffect(() => {
    const translateText = async () => {
      if (!targetLang || targetLang === sourceLang) {
        setTranslatedText(text);
        return;
      }

      const result = await translate(text, targetLang, sourceLang);
      setTranslatedText(result);
    };

    translateText();
  }, [text, targetLang, sourceLang]);

  return <>{translatedText}</>;
};

export default useGoogleTranslate;
