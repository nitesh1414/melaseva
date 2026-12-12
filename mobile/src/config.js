import Constants from 'expo-constants';

/**
 * App configuration.
 *
 * Priority:
 *   1. app.json → expo.extra.apiUrl  (set per-environment or via EAS_BUILD)
 *   2. Platform-aware default
 *
 * How to change:
 *   • Local dev   → edit "extra.apiUrl" in app.json
 *   • EAS Build   → set API_URL env var (mapped in eas.json)
 *   • Production  → set expo.extra.apiUrl to your live backend URL
 *
 * Android emulator  → http://10.0.2.2:5000/api
 * iOS simulator     → http://localhost:5000/api
 * Physical device   → http://<your-computer-lan-ip>:5000/api
 * Production        → https://your-backend.com/api
 */

const extra = Constants.expoConfig?.extra || Constants.manifest2?.extra || {};

// Determine smart default based on platform
function getDefaultApiUrl() {
  // If set in app.json extra, use it
  if (extra.apiUrl) return extra.apiUrl;

  // Otherwise fall back to a sensible default
  // Users should override this in app.json for their setup
  return 'http://10.0.2.2:5000/api'; // Android emulator default
}

export const API_URL = getDefaultApiUrl();

// WebSocket URL (derived from API_URL by default)
export const SOCKET_URL = extra.socketUrl || API_URL.replace(/\/api$/, '');

// App metadata
export const APP_NAME = extra.appName || 'Mela Seva';
export const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export default {
  API_URL,
  SOCKET_URL,
  APP_NAME,
  APP_VERSION,
};
