const path = require('path');
const fs = require('fs');
const QRCodeLib = require('qrcode');
const QRCodeModel = require('../models/QRCode');
const Asset = require('../models/Asset');
const Event = require('../models/Event');
const config = require('../config');
const logger = require('./logger');

// A location is only valid for the 2dsphere index when it is full GeoJSON
// Point: { type: 'Point', coordinates: [lng, lat] }. Anything else (absent is
// fine — the index is sparse) must not be written.
function isValidGeoJSON(loc) {
  return !!loc
    && loc.type === 'Point'
    && Array.isArray(loc.coordinates)
    && loc.coordinates.length === 2
    && loc.coordinates.every((n) => typeof n === 'number' && Number.isFinite(n));
}

// Last QR generation failure, surfaced by GET /api/qr-codes/health so a
// broken environment (DB index, permissions, ...) is diagnosable instead of
// silently producing assets with "No QR".
let lastQRError = null;
function recordQRError(context, err) {
  lastQRError = {
    context,
    message: err?.message || String(err),
    code: err?.code || err?.codeName || undefined,
    at: new Date().toISOString(),
  };
  logger.error(`QR generation failed (${context}):`, err);
}

/**
 * Generate (or reuse) the QR code for an asset.
 *
 * Order matters for robustness:
 *   1. Upsert the QRCode document — THIS is what makes the QR appear in
 *      QR Code Management, so it must happen first and must not depend on
 *      the filesystem.
 *   2. Link asset.qrCode { id, code, url } with a surgical $set (no full
 *      document re-validation, so an unrelated invalid field can never
 *      leave the asset showing "No QR").
 *   3. Write the printable PNG best-effort — the web UI renders QRs
 *      client-side, so a file-write failure (read-only disk, bad
 *      UPLOAD_DIR, ...) must never prevent the QR from being listed.
 *
 * The QR payload is JSON so the mobile scanner can read it offline:
 *   { code, assetId, id, type: 'ASSET', url }
 * Scanning the printed QR with any camera app opens `url` (public asset page).
 */
async function ensureAssetQR(asset, eventDoc, userId) {
  const code = `QR-${asset.assetId}`;
  const baseUrl = (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const url = `${baseUrl}/asset/${code}`;

  // A soft-deleted QR (deliberately deleted from QR Code Management) is a
  // tombstone: never resurrect it, so deleting a QR stays deleted.
  const existing = await QRCodeModel.findOne({ code });
  if (existing && existing.isDeleted) {
    logger.info(`QR ${code} was deleted deliberately — not resurrecting it`);
    return null;
  }

  // Heal a malformed `location` on an existing doc (e.g. { coordinates: [] }
  // with no type) before updating — otherwise the 2dsphere index rejects the
  // write. $unset removes the bad index entry; valid GeoJSON is left intact.
  if (existing && existing.location && !isValidGeoJSON(existing.location)) {
    await QRCodeModel.findByIdAndUpdate(existing._id, { $unset: { location: '' } });
    logger.info(`QR ${code}: removed malformed location so the 2dsphere index accepts the update`);
  }

  // 1. Upsert QR document — bound to this asset (source of truth for the list).
  //    NOTE: `setDefaultsOnInsert` is deliberately NOT used. It would apply the
  //    schema's array default and write `location: { coordinates: [] }` (no
  //    type), which the sparse 2dsphere index rejects with "Can't extract geo
  //    keys" — leaving the asset with no QR. We set the defaults we need
  //    explicitly and never touch `location` here (GIS tagging sets it later
  //    with valid GeoJSON; an absent location is skipped by the sparse index).
  const qrDoc = await QRCodeModel.findOneAndUpdate(
    { code },
    {
      $set: {
        code,
        asset: asset._id,
        event: asset.event?._id || asset.event,
        poleNumber: asset.poleNumber || asset.assetNumber || asset.assetId,
        url,
        qrImage: `/uploads/qr-codes/${code}.png`,
        bindingStatus: 'BOUND',
        boundAt: new Date(),
        boundBy: userId,
        'label.assetNumber': asset.assetNumber,
        'label.poleNumber': asset.poleNumber || '',
        'label.eventName': eventDoc?.name || '',
        'label.address': asset.address?.text || '',
        updatedBy: userId,
      },
      $setOnInsert: {
        createdBy: userId,
        installationStatus: 'GENERATED',
        status: 'ACTIVE',
        isDeleted: false,
        scanCount: 0,
      },
    },
    { upsert: true, new: true }
  );

  // 2. Link back on the asset — targeted $set, and keep the in-memory doc in
  //    sync so the API response carries the link too.
  const link = { id: qrDoc._id, code: qrDoc.code, url };
  await Asset.findByIdAndUpdate(asset._id, { $set: { qrCode: link } });
  asset.qrCode = link;

  // 3. Printable PNG — best-effort, never fatal
  try {
    const qrDir = path.join(config.UPLOAD_DIR, 'qr-codes');
    if (!fs.existsSync(qrDir)) {
      fs.mkdirSync(qrDir, { recursive: true });
    }
    const imagePath = path.join(qrDir, `${code}.png`);
    const qrPayload = {
      code,
      assetId: asset.assetId,
      id: asset._id.toString(),
      type: 'ASSET',
      url,
    };
    await QRCodeLib.toFile(imagePath, JSON.stringify(qrPayload), {
      width: 300,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    });
  } catch (fileError) {
    logger.warn(`QR PNG write failed for ${code} (QR is still registered and listed): ${fileError.message}`);
  }

  logger.info(`QR ${code} ensured for asset ${asset.assetId}`);
  return qrDoc;
}

/**
 * Self-healing sync: keep QR Code Management in lock-step with assets.
 *
 * Invariant: every active asset has exactly ONE live QR code — unless that QR
 * was deliberately deleted from QR Code Management (its tombstone is kept).
 *
 * This repairs data created before QR auto-generation existed (e.g. seeded
 * assets), assets whose QR generation failed transiently, and QR codes left
 * behind by asset deletes that predate the cascade. It runs at startup, after
 * seeding, and lazily whenever the asset / QR lists are read, so a QR can never
 * be "generated but not listed".
 *
 * - Active asset with no QR document  → generate + bind it (backfill)
 * - Active asset with a stale QR link → repair asset.qrCode
 * - Live QR whose asset is deleted/gone → soft-delete the QR (orphan cleanup)
 * - QR deliberately deleted (tombstone) → left deleted
 */
let syncInFlight = null;

async function doSyncAssetQRs(userId) {
  // Fast path: counts agree and no asset is missing its QR link → nothing to do.
  // (3 indexed counts instead of 2 full scans on every list request)
  const [assetCount, liveQRCount, missingLinkCount] = await Promise.all([
    Asset.countDocuments({ isDeleted: false }),
    QRCodeModel.countDocuments({ isDeleted: false }),
    Asset.countDocuments({
      isDeleted: false,
      $or: [
        { 'qrCode.code': { $exists: false } },
        { 'qrCode.code': null },
        { 'qrCode.code': '' },
      ],
    }),
  ]);
  if (assetCount === liveQRCount && missingLinkCount === 0) {
    return { created: 0, repaired: 0, orphansRemoved: 0 };
  }

  const assets = await Asset.find({ isDeleted: false }).select('_id assetId qrCode event');
  // Include deleted docs so tombstones are visible (deliberate QR deletes)
  const allQRs = await QRCodeModel.find({}).select('code asset isDeleted url');

  const liveByAsset = new Map();
  const anyByCode = new Map();
  const liveQRs = [];
  for (const q of allQRs) {
    anyByCode.set(String(q.code).toUpperCase(), q);
    if (!q.isDeleted) {
      liveQRs.push(q);
      if (q.asset) liveByAsset.set(String(q.asset), q);
    }
  }
  const activeIds = new Set(assets.map((a) => String(a._id)));

  let created = 0;
  let repaired = 0;
  for (const asset of assets) {
    const expectedCode = `QR-${asset.assetId}`.toUpperCase();
    let doc = liveByAsset.get(String(asset._id));
    if (!doc) {
      const byCode = anyByCode.get(expectedCode);
      if (byCode && !byCode.isDeleted) doc = byCode;
    }

    if (!doc) {
      // No live QR. A tombstone means the QR was deliberately deleted — respect it.
      const tombstone = anyByCode.get(expectedCode);
      if (tombstone && tombstone.isDeleted) continue;
      try {
        const fullAsset = await Asset.findById(asset._id);
        if (!fullAsset) continue;
        const eventDoc = await Event.findById(fullAsset.event?._id || fullAsset.event);
        await ensureAssetQR(fullAsset, eventDoc, userId || null);
        created += 1;
      } catch (err) {
        recordQRError(`backfill ${asset.assetId}`, err);
      }
      continue;
    }

    // Repair a missing / stale link on the asset
    const link = asset.qrCode;
    if (!link?.code || link.code !== doc.code || String(link?.id || '') !== String(doc._id)) {
      try {
        await Asset.findByIdAndUpdate(asset._id, {
          $set: { qrCode: { id: doc._id, code: doc.code, url: doc.url } },
        });
        repaired += 1;
      } catch (err) {
        recordQRError(`link repair ${asset.assetId}`, err);
      }
    }
  }

  // Orphan cleanup: live QR whose asset no longer exists (or is deleted)
  const orphanIds = liveQRs
    .filter((q) => !q.asset || !activeIds.has(String(q.asset)))
    .map((q) => q._id);
  let orphansRemoved = 0;
  if (orphanIds.length) {
    await QRCodeModel.updateMany(
      { _id: { $in: orphanIds } },
      { $set: { isDeleted: true, updatedBy: userId || null } }
    );
    orphansRemoved = orphanIds.length;
  }

  if (created || repaired || orphansRemoved) {
    logger.info(`QR sync: ${created} QR(s) generated, ${repaired} link(s) repaired, ${orphansRemoved} orphan QR(s) removed`);
  }
  return { created, repaired, orphansRemoved };
}

let lastSync = null;

function syncAssetQRs(userId = null) {
  // Share one run across concurrent readers (list endpoints, startup, seed)
  if (syncInFlight) return syncInFlight;
  syncInFlight = doSyncAssetQRs(userId)
    .then((result) => {
      lastSync = { ...result, at: new Date().toISOString() };
      return result;
    })
    .catch((err) => {
      recordQRError('sync', err);
      throw err;
    })
    .finally(() => { syncInFlight = null; });
  return syncInFlight;
}

/**
 * Diagnostics for QR Code Management: counts + last sync + last error.
 * Used by GET /api/qr-codes/health so a broken environment is visible
 * (e.g. a legacy unique DB index rejecting every QR insert) instead of
 * silently showing "No QR".
 */
async function getQRHealth() {
  const [activeAssets, liveQRs, assetsMissingLink, tombstones] = await Promise.all([
    Asset.countDocuments({ isDeleted: false }),
    QRCodeModel.countDocuments({ isDeleted: false }),
    Asset.countDocuments({
      isDeleted: false,
      $or: [
        { 'qrCode.code': { $exists: false } },
        { 'qrCode.code': null },
        { 'qrCode.code': '' },
      ],
    }),
    QRCodeModel.countDocuments({ isDeleted: true }),
  ]);
  return {
    activeAssets,
    liveQRs,
    assetsMissingLink,
    deletedQRTombstones: tombstones,
    lastSync,
    lastError: lastQRError,
  };
}

module.exports = { ensureAssetQR, syncAssetQRs, getQRHealth, recordQRError };
