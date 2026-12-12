const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');

/**
 * Google Translate proxy.
 *
 * The mobile app needs to translate at runtime (labels, complaint text, asset
 * details). Calling Google directly from the device means embedding a key in
 * the APK, and the free widget cannot help inside React Native — so the server
 * makes the call and hands back clean JSON.
 *
 * Works two ways:
 *   1. GOOGLE_TRANSLATE_API_KEY set  → the paid Cloud Translation v2 endpoint.
 *   2. no key                        → the same public endpoint Google's own
 *                                      website widget uses, which needs no key.
 *
 * Results are cached in memory for a day. Translation is a pure function of
 * (text, target) so caching is safe and keeps the UI instant on repeat views.
 */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 2000;
const cache = new Map(); // `${lang}:${text}` -> { value, expires }

const LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'हिन्दी', nativeName: 'हिन्दी' },
  { code: 'mr', name: 'मराठी', nativeName: 'मराठी' },
  { code: 'gu', name: 'ગુજરાતી', nativeName: 'ગુજરાતી' },
  { code: 'bn', name: 'বাংলা', nativeName: 'বাংলা' },
  { code: 'ta', name: 'தமிழ்', nativeName: 'தமிழ்' },
  { code: 'te', name: 'తెలుగు', nativeName: 'తెలుగు' },
  { code: 'kn', name: 'ಕನ್ನಡ', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'മലയാളം', nativeName: 'മലയാളം' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'or', name: 'ଓଡ଼ିଆ', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'as', name: 'অসমীয়া', nativeName: 'অসমীয়া' },
  { code: 'ur', name: 'اردو', nativeName: 'اردو' },
  { code: 'ne', name: 'नेपाली', nativeName: 'नेपाली' },
  { code: 'sd', name: 'سنڌي', nativeName: 'سنڌي' },
];

function prune() {
  if (cache.size <= MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, v] of cache) {
    if (v.expires <= now) cache.delete(k);
  }
  // Still too big? Drop oldest insertions (Map preserves order).
  while (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
}

async function translateText(text, target, source = 'auto') {
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;

  // ── Paid Cloud Translation ───────────────────────────────────────────
  if (key) {
    const url = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: text, target, source, format: 'text' }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Google Translation API ${res.status}: ${body.slice(0, 200)}`);
    }
    const json = await res.json();
    const out = json?.data?.translations?.[0];
    return {
      text: out?.translatedText || text,
      detectedSource: out?.detectedSourceLanguage || source,
    };
  }

  // ── Keyless endpoint (what the website widget uses) ──────────────────
  const params = new URLSearchParams({
    client: 'gtx',
    sl: source,
    tl: target,
    dt: 't',
    q: text,
  });
  const res = await fetch(`https://translate.googleapis.com/translate_a/single?${params}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MelaSeva/1.0)' },
  });
  if (!res.ok) throw new Error(`Translate upstream ${res.status}`);

  const json = await res.json();
  // Shape: [[[ "translated", "original", null, null, 1 ], ...], null, "en", ...]
  const translated = Array.isArray(json?.[0])
    ? json[0].map((chunk) => (Array.isArray(chunk) ? chunk[0] : '')).join('')
    : null;
  if (!translated) throw new Error('Unrecognised translation response');

  return {
    text: translated,
    detectedSource: json?.[2] || source,
  };
}

/**
 * POST /api/translate
 * body: { texts: string[] | string, target: 'hi', source?: 'auto' }
 * Returns translations in the same order as the input.
 */
router.post('/', async (req, res) => {
  try {
    const { texts, target, source = 'auto' } = req.body || {};

    if (!target) {
      return res.status(400).json({ success: false, message: 'target language is required' });
    }
    if (!LANGUAGES.some((l) => l.code === target)) {
      return res.status(400).json({
        success: false,
        message: `Unsupported target language: ${target}`,
        data: { supported: LANGUAGES.map((l) => l.code) },
      });
    }

    const list = (Array.isArray(texts) ? texts : [texts])
      .filter((t) => typeof t === 'string' && t.trim())
      .map((t) => t.slice(0, 5000));

    if (!list.length) {
      return res.status(400).json({ success: false, message: 'No text supplied' });
    }
    if (list.length > 40) {
      return res.status(400).json({ success: false, message: 'Maximum 40 strings per request' });
    }

    // Serve what we already know, fetch the rest.
    const results = new Array(list.length);
    const misses = [];
    list.forEach((text, i) => {
      const entry = cache.get(`${target}:${text}`);
      if (entry && entry.expires > Date.now()) results[i] = entry.value;
      else misses.push({ text, index: i });
    });

    if (misses.length) {
      await Promise.all(misses.map(async ({ text, index }) => {
        try {
          const { text: out, detectedSource } = await translateText(text, target, source);
          results[index] = out;
          cache.set(`${target}:${text}`, { value: out, expires: Date.now() + CACHE_TTL_MS });
          if (index === 0 && source === 'auto') results.detectedSource = detectedSource;
        } catch (e) {
          logger.warn(`translate failed (${target}): ${e.message}`);
          results[index] = text; // fall back to the original rather than blank
        }
      }));
      prune();
    }

    return res.json({
      success: true,
      data: {
        translations: results,
        target,
        detectedSource: results.detectedSource || source,
        cached: misses.length === 0,
      },
    });
  } catch (error) {
    logger.error('translate route failed:', error);
    return res.status(500).json({ success: false, message: 'Translation failed' });
  }
});

/** GET /api/translate/languages — the list the app offers. */
router.get('/languages', (req, res) => {
  res.json({ success: true, data: LANGUAGES });
});

module.exports = router;
