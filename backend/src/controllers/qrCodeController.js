const QRCodeModel = require('../models/QRCode');
const Asset = require('../models/Asset');
const { AuditLog } = require('../models/Masters');
const { syncAssetQRs, getQRHealth, recordQRError } = require('../utils/qrHelper');
const { COMPLAINT_LOCATION_RADIUS_METERS } = require('../../../shared/constants');
const { pointFromGeoJSON, isValidLatLng } = require('../utils/geoUtils');
const { gisTagAsset } = require('./assetController');
const logger = require('../utils/logger');

// GET /api/qr-codes/health — diagnostics + on-demand repair.
// Shows whether every active asset has a live QR, the last sync result and
// the last QR generation error (e.g. a DB index or permission problem), so
// "QR generated but not listed" can be diagnosed instead of guessed at.
exports.getQRCodeHealth = async (req, res) => {
  try {
    let sync = null;
    let syncError = null;
    try {
      sync = await syncAssetQRs(req.user?._id);
    } catch (err) {
      syncError = err.message;
    }
    const health = await getQRHealth();
    res.json({ success: true, data: { ...health, sync, syncError } });
  } catch (error) {
    logger.error('QR health check error:', error);
    res.status(500).json({ success: false, message: 'Failed to check QR health' });
  }
};

// PUT /api/qr-codes/:id
// Update QR code — add GPS, road, sector, zone etc after generation
exports.updateQRCode = async (req, res) => {
  try {
    const { id } = req.params;
    const { poleNumber, latitude, longitude, gpsAccuracy, road, sector, zone, address } = req.body;

    const qrCode = await QRCodeModel.findById(id);
    if (!qrCode || qrCode.isDeleted) {
      return res.status(404).json({ success: false, message: 'QR code not found' });
    }

    // Update pole number if provided
    if (poleNumber) qrCode.poleNumber = poleNumber;

    // Update GPS if provided
    if (latitude && longitude) {
      qrCode.location = {
        type: 'Point',
        coordinates: [parseFloat(longitude), parseFloat(latitude)],
      };
      if (gpsAccuracy) qrCode.gpsAccuracy = parseFloat(gpsAccuracy);
    }

    // Update label fields
    if (poleNumber) qrCode.label.poleNumber = poleNumber;
    if (road !== undefined) qrCode.label.roadName = road;
    if (sector !== undefined) qrCode.label.sectorName = sector;
    if (zone !== undefined) qrCode.label.zoneName = zone;
    if (address !== undefined) qrCode.label.address = address;

    qrCode.updatedBy = req.user._id;
    await qrCode.save();

    res.json({
      success: true,
      message: 'QR code updated',
      data: qrCode,
    });
  } catch (error) {
    logger.error('Update QR code error:', error);
    res.status(500).json({ success: false, message: 'Failed to update QR code' });
  }
};

// PUT /api/qr-codes/:id/install
// Mark QR as installed on pole
exports.markInstalled = async (req, res) => {
  try {
    const { id } = req.params;
    const qrCode = await QRCodeModel.findById(id);
    if (!qrCode || qrCode.isDeleted) {
      return res.status(404).json({ success: false, message: 'QR code not found' });
    }

    qrCode.installationStatus = 'INSTALLED';
    qrCode.installedAt = new Date();
    qrCode.updatedBy = req.user._id;
    await qrCode.save();

    res.json({ success: true, message: 'QR marked as installed', data: qrCode });
  } catch (error) {
    logger.error('Mark installed error:', error);
    res.status(500).json({ success: false, message: 'Failed' });
  }
};

// GET /api/qr-codes
exports.getQRCodes = async (req, res) => {
  try {
    // Self-heal before listing: backfill QRs for assets that lack one (seeded /
    // legacy data, transient generation failures) and clean up orphan QRs, so
    // a QR can never be "generated but not listed". Never breaks the list.
    try {
      await syncAssetQRs(req.user?._id);
    } catch (syncError) {
      recordQRError('sync before QR list', syncError);
    }

    const { event, status, bindingStatus, page = 1, limit = 50, search } = req.query;

    const query = { isDeleted: false };
    if (event) query.event = event;
    if (status) query.status = status;
    if (bindingStatus) query.bindingStatus = bindingStatus;

    if (search) {
      query.$or = [
        { code: { $regex: search, $options: 'i' } },
        { poleNumber: { $regex: search, $options: 'i' } },
        { 'label.poleNumber': { $regex: search, $options: 'i' } },
      ];
    }

    const total = await QRCodeModel.countDocuments(query);
    const qrCodes = await QRCodeModel.find(query)
      .populate('asset', 'name assetId assetNumber assetType poleNumber status gisTag isDeleted')
      .populate('event', 'name code')
      .populate('createdBy', 'name')
      .sort('-createdAt')
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: qrCodes,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('Get QR codes error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch QR codes' });
  }
};

// GET /api/qr-codes/map/:eventId
// Get all QR codes on map (by their GPS location)
exports.getQRCodesForMap = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { bindingStatus } = req.query;

    const query = {
      event: eventId,
      isDeleted: false,
      'location.coordinates': { $exists: true },
    };
    if (bindingStatus) query.bindingStatus = bindingStatus;

    const qrCodes = await QRCodeModel.find(query)
      .select('code poleNumber status bindingStatus location label')
      .populate('asset', 'assetId assetType')
      .limit(2000);

    res.json({
      success: true,
      data: qrCodes.map(qr => ({
        id: qr._id,
        code: qr.code,
        poleNumber: qr.poleNumber,
        status: qr.status,
        bindingStatus: qr.bindingStatus,
        coordinates: qr.location.coordinates,
        assetId: qr.asset?.assetId || null,
        assetType: qr.asset?.assetType || null,
        label: qr.label,
      })),
    });
  } catch (error) {
    logger.error('Get QR codes for map error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch QR codes for map' });
  }
};

// GET /api/qr-codes/scan/:code
// Public endpoint - returns asset info AND GPS location from QR
exports.getAssetByQRCode = async (req, res) => {
  try {
    const { code } = req.params;

    const qrCode = await QRCodeModel.findOne({ code, isDeleted: false, status: 'ACTIVE' })
      .populate('event', 'name code contactInfo')
      .populate({
        path: 'asset',
        populate: [
          { path: 'department', select: 'name' },
          { path: 'road', select: 'name' },
          { path: 'sector', select: 'name code' },
        ],
      });

    if (!qrCode) {
      return res.status(404).json({
        success: false,
        message: 'QR code not found',
      });
    }

    // Update scan count
    qrCode.scanCount += 1;
    qrCode.lastScannedAt = new Date();
    await qrCode.save();

    // Build response with the GIS-tagged GPS (QR is primary, asset fallback —
    // gisTagAsset keeps both in sync). Invalid/empty points are treated as absent.
    const qrPoint = pointFromGeoJSON(qrCode.location);
    const assetPoint = qrCode.asset ? pointFromGeoJSON(qrCode.asset.location) : null;
    const taggedPoint = qrPoint || assetPoint;

    const response = {
      qrCode: {
        code: qrCode.code,
        poleNumber: qrCode.poleNumber,
        url: qrCode.url,
      },
      // GIS-tagged location (null until staff tags the QR on-site)
      location: taggedPoint ? {
        type: 'Point',
        coordinates: [taggedPoint.longitude, taggedPoint.latitude],
        accuracy: qrCode.gpsAccuracy,
      } : null,
      gisTagged: !!taggedPoint,
      // Public complaints must be raised within this radius of the tagged point
      complaintRadiusMeters: COMPLAINT_LOCATION_RADIUS_METERS,
      label: qrCode.label,
      event: qrCode.event,
    };

    // If QR is bound to an asset, include asset details
    if (qrCode.asset) {
      const asset = qrCode.asset;
      response.asset = {
        _id: asset._id,
        assetId: asset.assetId,
        name: asset.name,
        assetNumber: asset.assetNumber,
        assetType: asset.assetType,
        poleNumber: asset.poleNumber || qrCode.poleNumber,
        road: asset.road,
        sector: asset.sector,
        department: asset.department,
        location: asset.location,
        address: asset.address,
        gisTag: asset.gisTag,
        status: asset.status,
        description: asset.description,
      };
    }

    res.json({
      success: true,
      data: response,
    });
  } catch (error) {
    logger.error('Get asset by QR code error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch asset information',
    });
  }
};

// GET /api/qr-codes/:id
/**
 * GIS-tag ANY QR code by its code string (the staff mobile scan flow).
 *   PUT /qr-codes/:code/gis-tag  { latitude, longitude, gpsAccuracy, address:{text} }
 * - QR bound to an asset → delegates to gisTagAsset so the asset, its GPS,
 *   gisTag badge, status and the linked QR all stay in sync.
 * - QR not bound yet (pole-only) → tags the QR itself, so a later public
 *   scan still resolves the tagged location.
 */
exports.gisTagQRCode = async (req, res) => {
  try {
    const { code } = req.params;
    const { gpsAccuracy, address } = req.body;

    let lat = parseFloat(req.body.latitude);
    let lng = parseFloat(req.body.longitude);
    if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && Array.isArray(req.body.location?.coordinates)) {
      lng = parseFloat(req.body.location.coordinates[0]);
      lat = parseFloat(req.body.location.coordinates[1]);
    }
    if (!isValidLatLng(lat, lng)) {
      return res.status(400).json({
        success: false,
        message: 'Valid latitude and longitude are required for GIS tagging',
      });
    }

    const qrCode = await QRCodeModel.findOne({ code, isDeleted: false, status: 'ACTIVE' });
    if (!qrCode) {
      return res.status(404).json({ success: false, message: 'QR code not found' });
    }

    // Bound QR → tag through the asset (single source of truth, keeps sync)
    if (qrCode.asset) {
      req.params.id = qrCode.asset.toString();
      return gisTagAsset(req, res);
    }

    // Unbound (pole-only) QR → tag the QR itself
    const shortAddress = (address?.text || req.body.shortAddress || '').trim();
    qrCode.location = { type: 'Point', coordinates: [lng, lat] };
    if (gpsAccuracy) qrCode.gpsAccuracy = parseFloat(gpsAccuracy);
    if (shortAddress) {
      qrCode.label = { ...(qrCode.label || {}), address: shortAddress };
    }
    qrCode.gisTag = {
      tagged: true,
      taggedBy: req.user._id,
      taggedAt: new Date(),
      address: shortAddress,
    };
    qrCode.updatedBy = req.user._id;
    await qrCode.save();

    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'QR_CODE',
      recordId: qrCode._id,
      recordModel: 'QRCode',
      description: `QR ${code} GIS-tagged at ${lat.toFixed(6)}, ${lng.toFixed(6)} (unbound)`,
      event: qrCode.event,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'GIS tag saved successfully',
      data: {
        qrCode: {
          code: qrCode.code,
          poleNumber: qrCode.poleNumber,
          location: qrCode.location,
          gpsAccuracy: qrCode.gpsAccuracy,
          gisTag: qrCode.gisTag,
        },
        gisTagged: true,
      },
    });
  } catch (error) {
    logger.error('GIS tag QR code error:', error);
    res.status(500).json({ success: false, message: 'Failed to save GIS tag' });
  }
};

exports.getQRCode = async (req, res) => {
  try {
    const qrCode = await QRCodeModel.findById(req.params.id)
      .populate('asset', 'name assetId assetNumber assetType poleNumber status location gisTag')
      .populate('event', 'name code')
      .populate('createdBy', 'name')
      .populate('boundBy', 'name');

    if (!qrCode || qrCode.isDeleted) {
      return res.status(404).json({ success: false, message: 'QR code not found' });
    }

    res.json({ success: true, data: qrCode });
  } catch (error) {
    logger.error('Get QR code error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch QR code' });
  }
};

// DELETE /api/qr-codes/:id
// Delete a QR code from QR Code Management. The bound asset (if any) stays,
// but its QR link is cleared so it no longer points at a deleted code.
exports.deleteQRCode = async (req, res) => {
  try {
    const qrCode = await QRCodeModel.findById(req.params.id);
    if (!qrCode || qrCode.isDeleted) {
      return res.status(404).json({ success: false, message: 'QR code not found' });
    }

    qrCode.isDeleted = true;
    qrCode.updatedBy = req.user._id;
    await qrCode.save();

    // Unbind from asset if bound
    if (qrCode.asset) {
      await Asset.findByIdAndUpdate(qrCode.asset, {
        $unset: { qrCode: 1 },
      });
    }

    await AuditLog.create({
      user: req.user._id,
      action: 'DELETE',
      module: 'QR_CODE',
      recordId: qrCode._id,
      recordModel: 'QRCode',
      description: `QR code ${qrCode.code} deleted`,
      event: qrCode.event,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'QR code deleted' });
  } catch (error) {
    logger.error('Delete QR code error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete QR code' });
  }
};
