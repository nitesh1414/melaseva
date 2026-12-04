const path = require('path');
const fs = require('fs');
const QRCodeLib = require('qrcode');
const QRCodeModel = require('../models/QRCode');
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

module.exports = { ensureAssetQR };
