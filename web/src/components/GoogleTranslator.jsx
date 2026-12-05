import { useState } from 'react';
import { FiGlobe, FiX, FiCheck } from 'react-icons/fi';
import { useGoogleTranslate } from '../hooks/useGoogleTranslate';

const languages = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو' },
];

export default function GoogleTranslator() {
  const [isOpen, setIsOpen] = useState(false);
  const { currentLanguage, changeLanguage, isLoading } = useGoogleTranslate();

  const handleLanguageChange = (langCode) => {
    // Applies whole-page Google translation live (widget) with reload fallback
    changeLanguage(langCode);
    setIsOpen(false);
  };

  const currentLang = languages.find(l => l.code === currentLanguage) || languages[0];

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
        title="Translate"
      >
        <FiGlobe size={16} />
        <span className="hidden sm:inline">{currentLang.nativeName}</span>
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden">
            <div className="px-4 py-3 bg-primary-600 text-white flex items-center justify-between">
              <span className="font-medium text-sm">Select Language</span>
              <button onClick={() => setIsOpen(false)} className="text-white hover:text-primary-100">
                <FiX size={16} />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {languages.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => handleLanguageChange(lang.code)}
                  disabled={isLoading}
                  className={`w-full px-4 py-2.5 text-left hover:bg-gray-50 flex items-center justify-between ${
                    currentLanguage === lang.code ? 'bg-primary-50 text-primary-700' : 'text-gray-700'
                  } ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <span>
                    <span className="font-medium">{lang.nativeName}</span>
                    <span className="text-xs text-gray-500 ml-2">({lang.name})</span>
                  </span>
                  {currentLanguage === lang.code && (
                    <FiCheck className="text-primary-600" size={16} />
                  )}
                </button>
              ))}
            </div>
            <div className="px-4 py-2 bg-gray-50 border-t text-xs text-gray-500">
              Powered by Google Translate API
            </div>
          </div>
        </>
      )}
    </div>
  );
}
