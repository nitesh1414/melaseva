/**
 * Geo helpers shared by complaint proximity verification.
 * Coordinates in GeoJSON are [longitude, latitude].
 */

const EARTH_RADIUS_METERS = 6371008.8; // mean Earth radius (m)

const toRad = (deg) => (deg * Math.PI) / 180;

/** Finite number in valid latitude/longitude ranges. */
const isValidLatLng = (lat, lng) => {
  const la = typeof lat === 'string' ? parseFloat(lat) : lat;
  const ln = typeof lng === 'string' ? parseFloat(lng) : lng;
  return (
    Number.isFinite(la) && Number.isFinite(ln) &&
    la >= -90 && la <= 90 && ln >= -180 && ln <= 180 &&
    !(la === 0 && ln === 0) // (0,0) is the classic "no GPS fix" placeholder
  );
};

/**
 * Great-circle distance between two points in meters (haversine).
 * Returns NaN for invalid inputs — callers must validate first.
 */
const haversineMeters = (lat1, lng1, lat2, lng2) => {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
};

/** Extract { latitude, longitude } from a GeoJSON Point, or null. */
const pointFromGeoJSON = (location) => {
  if (
    location && location.type === 'Point' &&
    Array.isArray(location.coordinates) && location.coordinates.length === 2 &&
    isValidLatLng(location.coordinates[1], location.coordinates[0])
  ) {
    return { latitude: location.coordinates[1], longitude: location.coordinates[0] };
  }
  return null;
};

module.exports = { isValidLatLng, haversineMeters, pointFromGeoJSON };
