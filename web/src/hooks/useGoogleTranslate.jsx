import { useState, useEffect } from 'react';

const GOOGLE_TRANSLATE_API_KEY = import.meta.env.VITE_GOOGLE_TRANSLATE_API_KEY;

/**
 * Custom hook for Google Translate API
 * @returns {Object} Translation functions and state
 */
export const useGoogleTranslate = () => {
  const [currentLanguage, setCurrentLanguage] = useState('en');
  const [translations, setTranslations] = useState({});
  const [isLoading, setIsLoading] = useState(false);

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
   * Change current language
   * @param {string} langCode - Language code to switch to
   */
  const changeLanguage = (langCode) => {
    setCurrentLanguage(langCode);
    localStorage.setItem('appLanguage', langCode);
  };

  // Load saved language on mount
  useEffect(() => {
    const savedLang = localStorage.getItem('appLanguage');
    if (savedLang) {
      setCurrentLanguage(savedLang);
    }
  }, []);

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
