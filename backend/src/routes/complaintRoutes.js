const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/authorization');
const { uploadComplaintPhoto, uploadResolutionPhoto } = require('../middleware/upload');
const {
  createComplaint, getComplaints, getComplaint, assignComplaint,
  reassignDepartment, updateComplaintStatus, resolveComplaint,
  getDashboardStats, trackComplaint, getComplaintsForMap, createPublicComplaint,
  submitWorkAction,
  getGisTaggedAssetsForMap,
} = require('../controllers/complaintController');

// Upload middleware for public complaints (multiple files, field name 'attachments')
const publicUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(__dirname, '..', '..', 'uploads', 'complaints')),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `public_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|pdf/;
    const extOk = allowed.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = allowed.test(file.mimetype);
    cb(null, extOk || mimeOk);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
}).array('attachments', 5);

// Public routes (no auth)
router.post('/public', publicUpload, createPublicComplaint);
// optionalAuth: staff tokens are recognized (remote registration allowed,
// proximity recorded); anonymous callers get the strict 50 m GPS check.
router.post('/', optionalAuth, uploadComplaintPhoto, createComplaint);
router.get('/track', trackComplaint);
router.get('/track/:complaintNumber', (req, res) => {
  req.query = { ...req.query, complaintNumber: req.params.complaintNumber };
  trackComplaint(req, res);
});

// GIS-tagged asset pins — public so citizens and staff share one live map.
// Declared before '/:id' so it is not swallowed by the id route.
router.get('/map-assets/public/:eventId', getGisTaggedAssetsForMap);

// Protected routes
router.get('/map/:eventId', authenticate, getComplaintsForMap);
router.get('/map-assets/:eventId', authenticate, getGisTaggedAssetsForMap);
router.get('/dashboard/:eventId', authenticate, getDashboardStats);
router.get('/', authenticate, getComplaints);
router.get('/:id', authenticate, getComplaint);
router.put('/:id/assign', authenticate, authorize('complaint:assign'), assignComplaint);
router.put('/:id/reassign-department', authenticate, authorize('complaint:assign'), reassignDepartment);
router.put('/:id/status', authenticate, authorize('complaint:update'), updateComplaintStatus);
// Resolution upload — support multiple proof files
const config = require('../config');
const uploadResolutionFiles = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '..', '..', 'uploads', 'complaints');
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      cb(null, `resolve_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    const allowedExts = /\.(jpeg|jpg|png|gif|pdf|doc|docx|xls|xlsx|ppt|pptx|txt)$/i;
    const allowedMimes = /^(image\/(jpeg|jpg|png|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document|vnd\.ms-excel|vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet|vnd\.ms-powerpoint|vnd\.openxmlformats-officedocument\.presentationml\.presentation))/;
    const extOk = allowedExts.test(path.extname(file.originalname).toLowerCase());
    const mimeOk = allowedMimes.test(file.mimetype) || extOk; // trust extension as fallback
    cb(null, extOk || mimeOk);
  },
  limits: { fileSize: config.MAX_FILE_SIZE },
}).array('resolutionPhoto', 5);

// ── Assigned-work stages (mobile staff app) ────────────────────────────
// Evidence photos are camera-captured and already stamped with GIS + asset
// info on the device. Kept separate from the resolve uploader so the limits
// and filters match the stamped 1080x1080 JPEGs.
const uploadWorkPhotos = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '..', '..', 'uploads', 'complaints');
      try { require('fs').mkdirSync(dir, { recursive: true }); } catch (e) { /* exists */ }
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      cb(null, `work_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`);
    },
  }),
  fileFilter: (req, file, cb) => {
    // Stamped evidence is always a JPEG produced by the app
    const ok = /^image\/(jpeg|jpg|png)$/i.test(file.mimetype || '');
    cb(null, ok);
  },
  limits: { fileSize: config.MAX_FILE_SIZE, files: 3 },
}).array('photos', 3);

router.put('/:id/work', authenticate, authorize('complaint:update', 'complaint:resolve'), uploadWorkPhotos, submitWorkAction);

router.put('/:id/resolve', authenticate, authorize('complaint:resolve'), uploadResolutionFiles, resolveComplaint);

module.exports = router;
