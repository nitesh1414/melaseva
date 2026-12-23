/**
 * Client-side geo helpers for the QR proximity rule.
 * The backend is authoritative (it re-checks every complaint); these values
 * drive the live "within 50 m" UX before submission.
 */

export const DEFAULT_COMPLAINT_RADIUS_M = 50;

const EARTH_RADIUS_METERS = 6371008.8;
const toRad = (deg) => (deg * Math.PI) / 180;

export const isValidLatLng = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) &&
  lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
  !(lat === 0 && lng === 0);

/** Great-circle distance in meters (haversine). */
export const haversineMeters = (lat1, lng1, lat2, lng2) => {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
};

/** Extract { latitude, longitude } from a GeoJSON Point, or null. */
export const pointFromGeoJSON = (location) => {
  const c = location?.coordinates;
  if (location?.type === 'Point' && Array.isArray(c) && c.length === 2 && isValidLatLng(c[1], c[0])) {
    return { latitude: c[1], longitude: c[0] };
  }
  return null;
};

/**
 * Browser-only geolocation.
 * expo-location has no web implementation, so on `expo start --web` every
 * Location call fails. Fall back to the standard Geolocation API and return
 * the same { latitude, longitude, accuracy } shape the screens expect.
 */
export const getBrowserPosition = (options = {}) => new Promise((resolve, reject) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    const err = new Error('Geolocation is not supported by this browser');
    err.code = 'UNSUPPORTED';
    reject(err);
    return;
  }
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    const err = new Error('Geolocation requires HTTPS or localhost');
    err.code = 'INSECURE_CONTEXT';
    reject(err);
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => resolve({
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    }),
    (err) => {
      const e = new Error(err?.message || 'Could not read location');
      e.code = err?.code === 1 ? 'PERMISSION_DENIED'
        : err?.code === 3 ? 'TIMEOUT' : 'UNAVAILABLE';
      reject(e);
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0, ...options }
  );
});
