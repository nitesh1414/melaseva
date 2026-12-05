const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorization');
const {
  updateQRCode, markInstalled,
  getQRCodes, getQRCode, getQRCodesForMap, getAssetByQRCode, deleteQRCode,
  getQRCodeHealth, gisTagQRCode,
} = require('../controllers/qrCodeController');

// QR codes are generated automatically when an asset is created and are
// auto-deleted when that asset is deleted. There is no manual generate/bind.

// Public route - QR scan (no auth needed)
router.get('/scan/:code', getAssetByQRCode);

// Staff scan flow: GIS-tag ANY QR by its code (bound → tags the asset too)
router.put('/:code/gis-tag', authenticate, authorize('asset:gis_tag', 'asset:update', 'qr:assign'), gisTagQRCode);

// Diagnostics + on-demand repair (admin) — must precede '/:id'
router.get('/health', authenticate, authorize('qr:manage', 'asset:manage'), getQRCodeHealth);

// Read routes — any authenticated staff user
router.get('/map/:eventId', authenticate, getQRCodesForMap);
router.get('/', authenticate, getQRCodes);
router.get('/:id', authenticate, getQRCode);

// Update / install — QR management (admin) or asset management (event admin);
// install also allowed for surveyors (qr:assign)
router.put('/:id', authenticate, authorize('qr:manage', 'asset:manage'), updateQRCode);
router.put('/:id/install', authenticate, authorize('qr:assign', 'qr:manage', 'asset:manage'), markInstalled);

// Delete a QR code from QR Code Management
router.delete('/:id', authenticate, authorize('qr:manage', 'asset:manage'), deleteQRCode);

module.exports = router;
