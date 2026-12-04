const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorization');
const {
  generateQRCode, bulkGenerateQRCodes, updateQRCode, bindQRToAsset, markInstalled,
  getQRCodes, getQRCode, getQRCodesForMap, getAssetByQRCode, deleteQRCode,
} = require('../controllers/qrCodeController');

// Public route - QR scan (no auth needed)
router.get('/scan/:code', getAssetByQRCode);

// Read routes — any authenticated staff user
router.get('/map/:eventId', authenticate, getQRCodesForMap);
router.get('/', authenticate, getQRCodes);
router.get('/:id', authenticate, getQRCode);

// Write routes — QR management (admin) or asset management (event admin)
router.post('/generate', authenticate, authorize('qr:manage', 'asset:manage'), generateQRCode);
router.post('/bulk-generate', authenticate, authorize('qr:manage', 'asset:manage'), bulkGenerateQRCodes);
router.put('/:id', authenticate, authorize('qr:manage', 'asset:manage'), updateQRCode);
router.delete('/:id', authenticate, authorize('qr:manage', 'asset:manage'), deleteQRCode);

// Bind / install — surveyors (qr:assign) as well as QR/asset managers
router.put('/:id/bind', authenticate, authorize('qr:assign', 'qr:manage', 'asset:manage'), bindQRToAsset);
router.put('/:id/install', authenticate, authorize('qr:assign', 'qr:manage', 'asset:manage'), markInstalled);

module.exports = router;
