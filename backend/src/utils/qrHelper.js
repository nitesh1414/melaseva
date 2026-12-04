const path = require('path');
const fs = require('fs');
const QRCodeLib = require('qrcode');
const QRCodeModel = require('../models/QRCode');
const Asset = require('../models/Asset');
const Event = require('../models/Event');
const config = require('../config');
const logger = require('./logger');

/**
 * Generate (or reuse) the QR code for an asset.
 *
 * - Writes a printable PNG to /uploads/qr-codes/<code>.png
 * - Upserts the QRCode document (never duplicates on asset update)
 * - Links asset.qrCode { id, code, url }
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

  // 1. QR image file (idempotent — overwrite with latest payload)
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

  // 2. Upsert QR document — bound to this asset
  const qrDoc = await QRCodeModel.findOneAndUpdate(
    { code },
    {
      $set: {
        code,
        asset: asset._id,
        event: asset.event._id || asset.event,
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
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  // 3. Link back on the asset
  asset.qrCode = { id: qrDoc._id, code: qrDoc.code, url };
  await asset.save();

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
        logger.error(`QR backfill failed for asset ${asset.assetId}:`, err);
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
        logger.error(`QR link repair failed for asset ${asset.assetId}:`, err);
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

function syncAssetQRs(userId = null) {
  // Share one run across concurrent readers (list endpoints, startup, seed)
  if (syncInFlight) return syncInFlight;
  syncInFlight = doSyncAssetQRs(userId).finally(() => { syncInFlight = null; });
  return syncInFlight;
}

module.exports = { ensureAssetQR, syncAssetQRs };
