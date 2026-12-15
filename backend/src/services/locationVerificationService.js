/**
 * Location verification for QR-linked complaints.
 *
 * When a complaint references an asset whose QR has been GIS-tagged by staff,
 * the reporter's device GPS must be within COMPLAINT_LOCATION_RADIUS_METERS
 * (50 m) of the tagged coordinates. The tagged point is resolved from the
 * asset location first, falling back to the linked QR's location (both are
 * kept in sync by assetController.gisTagAsset).
 */

const Asset = require('../models/Asset');
const QRCode = require('../models/QRCode');
const { COMPLAINT_LOCATION_RADIUS_METERS } = require('../../../shared/constants');
const { isValidLatLng, haversineMeters, pointFromGeoJSON } = require('../utils/geoUtils');

const RADIUS = COMPLAINT_LOCATION_RADIUS_METERS;

/** Resolve the authoritative GIS-tagged point for an asset (asset → linked QR). */
const getTaggedPoint = async (assetDoc) => {
  if (!assetDoc) return null;
  let point = pointFromGeoJSON(assetDoc.location);
  if (!point && assetDoc.qrCode?.id) {
    const qr = await QRCode.findById(assetDoc.qrCode.id).select('location');
    point = pointFromGeoJSON(qr?.location);
  }
  return point;
};

/**
 * Verify a reporter's position against the asset's GIS-tagged location.
 *
 * Returns:
 *  {
 *    assetDoc, taggedPoint,           // resolved context (either may be null)
 *    ok,                              // false → public registration must be rejected
 *    code, message, data,             // present when !ok (HTTP 400 payload)
 *    location,                        // GeoJSON Point to store on the complaint (or null)
 *    locationVerified,                // true only when a real GPS match succeeded
 *    locationVerification,            // audit details (distance, radius, points, reason)
 *  }
 */
const verifyComplaintLocation = async ({ assetId, userLocation }) => {
  const result = {
    assetDoc: null,
    taggedPoint: null,
    ok: true,
    location: null,
    locationVerified: false,
    locationVerification: null,
  };

  // Normalize reporter GPS ({latitude, longitude} — numbers or numeric strings)
  const rLat = parseFloat(userLocation?.latitude);
  const rLng = parseFloat(userLocation?.longitude);
  const reporterValid = isValidLatLng(rLat, rLng);
  if (reporterValid) {
    result.location = { type: 'Point', coordinates: [rLng, rLat] };
  }

  if (!assetId) {
    result.locationVerification = { reason: 'NO_ASSET', radiusMeters: RADIUS, checkedAt: new Date() };
    return result;
  }

  result.assetDoc = await Asset.findById(assetId).select('location gisTag qrCode isDeleted assetId');
  if (!result.assetDoc || result.assetDoc.isDeleted) {
    return {
      ...result,
      ok: false,
      code: 'ASSET_NOT_FOUND',
      message: 'The asset linked to this QR code no longer exists',
      data: { radiusMeters: RADIUS },
    };
  }

  result.taggedPoint = await getTaggedPoint(result.assetDoc);

  // Asset not GIS-tagged yet — nothing to match against; accept but flag.
  if (!result.taggedPoint) {
    result.locationVerification = {
      reason: 'ASSET_NOT_TAGGED',
      radiusMeters: RADIUS,
      checkedAt: new Date(),
      ...(reporterValid ? { reporterCoordinates: [rLng, rLat] } : {}),
    };
    return result;
  }

  const taggedData = {
    radiusMeters: RADIUS,
    taggedLocation: { latitude: result.taggedPoint.latitude, longitude: result.taggedPoint.longitude },
  };

  if (!reporterValid) {
    return {
      ...result,
      ok: false,
      code: 'LOCATION_REQUIRED',
      message: `Please allow location access and register the complaint from the asset site (within ${RADIUS} meters of the QR code)`,
      data: taggedData,
      locationVerification: {
        reason: 'NO_REPORTER_GPS',
        radiusMeters: RADIUS,
        checkedAt: new Date(),
        taggedCoordinates: [result.taggedPoint.longitude, result.taggedPoint.latitude],
      },
    };
  }

  const distance = haversineMeters(
    result.taggedPoint.latitude, result.taggedPoint.longitude, rLat, rLng
  );
  const distanceMeters = Math.round(distance * 10) / 10;

  result.locationVerification = {
    distanceMeters,
    radiusMeters: RADIUS,
    checkedAt: new Date(),
    method: 'QR_GIS_MATCH',
    taggedCoordinates: [result.taggedPoint.longitude, result.taggedPoint.latitude],
    reporterCoordinates: [rLng, rLat],
  };

  if (distance > RADIUS) {
    return {
      ...result,
      ok: false,
      code: 'OUT_OF_RANGE',
      message: `You are ${Math.round(distance)} meters away from this asset. Complaints for this QR code can only be registered within ${RADIUS} meters of its GIS-tagged location. Please move closer and try again.`,
      data: { ...taggedData, distanceMeters },
      locationVerification: { ...result.locationVerification, reason: 'OUT_OF_RANGE' },
    };
  }

  result.locationVerified = true;
  return result;
};

module.exports = { verifyComplaintLocation, getTaggedPoint, RADIUS };
