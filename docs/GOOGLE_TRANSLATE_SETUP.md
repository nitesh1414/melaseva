# Google Translate API Integration

This project uses Google Cloud Translation API for multi-language support.

## Setup Instructions

### 1. Get Google Cloud API Key

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **Cloud Translation API**:
   - Go to "APIs & Services" > "Library"
   - Search for "Cloud Translation API"
   - Click "Enable"
4. Create API credentials:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "API Key"
   - Copy the generated API key

### 2. Configure Environment Variables

Create or update your `.env` file in the `web` directory:

```env
VITE_GOOGLE_TRANSLATE_API_KEY=your_api_key_here
```

### 3. Restart Development Server

After setting the API key, restart your development server:

```bash
npm run dev
```

## How It Works

### Web Application

The translation system consists of:

1. **TranslationContext** (`web/src/contexts/TranslationContext.jsx`)
   - Provides translation functions throughout the app
   - Manages current language state
   - Caches translated UI labels

2. **useGoogleTranslate Hook** (`web/src/hooks/useGoogleTranslate.js`)
   - Makes API calls to Google Translate
   - Supports single text and batch translation
   - Handles errors gracefully

3. **GoogleTranslator Component** (`web/src/components/GoogleTranslator.jsx`)
   - Language selector dropdown in the header
   - Supports 10 Indian languages
   - Persists language selection in localStorage

### Supported Languages

- English (en)
- Hindi (hi) - हिन्दी
- Marathi (mr) - मराठी
- Gujarati (gu) - ગુજરાતી
- Tamil (ta) - தமிழ்
- Telugu (te) - తెలుగు
- Kannada (kn) - ಕನ್ನಡ
- Bengali (bn) - বাংলা
- Punjabi (pa) - ਪੰਜਾਬੀ
- Urdu (ur) - اردو

### Usage in Components

```jsx
import { useTranslation } from '../contexts/TranslationContext';

function MyComponent() {
  const { t, currentLanguage } = useTranslation();
  
  return (
    <div>
      <h1>{t('dashboard')}</h1>
      <p>{t('welcome_message')}</p>
    </div>
  );
}
```

### Translating Dynamic Content

For translating dynamic content (like database values):

```jsx
import { useGoogleTranslate } from '../hooks/useGoogleTranslate';

function ComplaintCard({ complaint }) {
  const { translate } = useGoogleTranslate();
  const [translatedDesc, setTranslatedDesc] = useState(complaint.description);
  
  useEffect(() => {
    const translateDescription = async () => {
      const translated = await translate(complaint.description);
      setTranslatedDesc(translated);
    };
    translateDescription();
  }, [complaint.description]);
  
  return <p>{translatedDesc}</p>;
}
```

## Mobile Application

For the mobile app, you'll need to implement similar functionality using:

1. **Google Translate REST API** directly
2. Or use a library like `react-native-google-translate`

Example for React Native:

```javascript
const translateText = async (text, targetLang = 'hi') => {
  const response = await fetch(
    `https://translation.googleapis.com/language/translate/v2?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: text,
        source: 'en',
        target: targetLang,
        format: 'text',
      }),
    }
  );
  const data = await response.json();
  return data.data.translations[0].translatedText;
};
```

## API Costs

Google Cloud Translation API has:
- **Free tier**: 500,000 characters per month
- **Paid tier**: $20 per 1 million characters after free tier

Monitor your usage in Google Cloud Console to avoid unexpected charges.

## Fallback Behavior

If the API key is not configured or the API call fails:
- The app will display the original English text
- No errors will be shown to users
- Console warnings will be logged for debugging

## Adding New Languages

To add support for more languages:

1. Update the `languages` array in `GoogleTranslator.jsx`
2. Add the language code (from [Google's supported languages list](https://cloud.google.com/translate/docs/languages))
3. The API will automatically handle the translation

## Troubleshooting

### Translation not working
- Check if API key is set in `.env`
- Verify the API key has Cloud Translation API enabled
- Check browser console for error messages
- Ensure you haven't exceeded your quota

### Slow translations
- Use batch translation for multiple texts
- Cache translated content when possible
- Consider translating only user-facing labels, not all content

### API quota exceeded
- Check your usage in Google Cloud Console
- Consider upgrading to a paid plan
- Implement caching to reduce API calls
