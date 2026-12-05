const Asset = require('../models/Asset');
const QRCode = require('../models/QRCode');
const { AuditLog } = require('../models/Masters');
const logger = require('../utils/logger');
const { ensureAssetQR, syncAssetQRs, recordQRError } = require('../utils/qrHelper');

// Extract coordinates from either { latitude, longitude } or a GeoJSON
// location object { type: 'Point', coordinates: [lng, lat] }
function extractCoordinates(body) {
  let lat = body.latitude;
  let lng = body.longitude;
  if ((lat === undefined || lng === undefined) && body.location?.coordinates?.length === 2) {
    [lng, lat] = body.location.coordinates;
  }
  lat = parseFloat(lat);
  lng = parseFloat(lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { lat, lng };
  }
  return null;
}

// POST /api/assets - Create asset
// Flow: register asset (name/type/details, GPS optional) → QR auto-generated →
// print & paste QR → field user scans QR in mobile app → GIS tag + short address.
exports.createAsset = async (req, res) => {
  try {
    const {
      name, assetType, poleNumber, road, sector, zone,
      department, gpsAccuracy, address, description,
      installationDate, status, metadata,
    } = req.body;
    let { assetNumber, event } = req.body;

    // Event falls back to the creator's event
    event = event || req.user?.event?._id || req.user?.event;

    // Validate required fields
    if (!assetType || !event) {
      return res.status(400).json({
        success: false,
        message: 'Asset type and event are required',
      });
    }

    const eventObj = await require('../models/Event').findById(event);
    if (!eventObj) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID',
      });
    }

    // Auto-generate asset number when not supplied
    if (!assetNumber || !String(assetNumber).trim()) {
      const count = await Asset.countDocuments({ event, isDeleted: false });
      assetNumber = `A-${String(count + 1).padStart(5, '0')}`;
    }
    assetNumber = String(assetNumber).trim();

    // Check duplicate asset number
    const existing = await Asset.findOne({ assetNumber, event, isDeleted: false });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Asset number already exists for this event',
      });
    }

    // Generate unique asset ID
    const typePrefix = String(assetType).replace(/[^A-Za-z]/g, '').substring(0, 3).toUpperCase() || 'AST';
    const assetId = `${eventObj.code}-${typePrefix}-${String(Date.now()).slice(-6)}${Math.floor(Math.random() * 10)}`;

    const coords = extractCoordinates(req.body);

    const asset = new Asset({
      assetId,
      name: name || undefined,
      assetType,
      assetNumber,
      poleNumber,
      road: road || undefined,
      sector: sector || undefined,
      zone: zone || undefined,
      department: department || undefined,
      event,
      gpsAccuracy: gpsAccuracy ? parseFloat(gpsAccuracy) : undefined,
      address: address || {},
      description,
      installationDate: installationDate || undefined,
      status: status || 'UNVERIFIED',
      metadata: metadata || {},
      createdBy: req.user._id,
    });

    // Location is optional — GIS tag can be added later via mobile scan
    if (coords) {
      asset.location = { type: 'Point', coordinates: [coords.lng, coords.lat] };
      asset.gisTag = {
        tagged: true,
        taggedBy: req.user._id,
        taggedAt: new Date(),
        address: address?.text || '',
      };
    }

    // Handle photo upload
    if (req.file) {
      asset.photographs.push({
        url: `/uploads/assets/${req.file.filename}`,
        type: 'asset',
        uploadedAt: new Date(),
        uploadedBy: req.user._id,
        gps: coords ? { latitude: coords.lat, longitude: coords.lng } : null,
      });
    }

    await asset.save();

    // Auto-generate QR code (image + document) right after save.
    // Retry once on transient failure; if it still fails, say so honestly —
    // the QR is backfilled automatically by syncAssetQRs on the next list read.
    let qrDoc = null;
    let qrError = null;
    try {
      qrDoc = await ensureAssetQR(asset, eventObj, req.user._id);
    } catch (firstError) {
      recordQRError(`create ${asset.assetId}`, firstError);
      try {
        qrDoc = await ensureAssetQR(asset, eventObj, req.user._id);
      } catch (retryError) {
        recordQRError(`create retry ${asset.assetId}`, retryError);
        qrError = retryError.message;
      }
    }
    if (!qrDoc && !qrError) qrError = 'QR generation returned no document';

    await asset.populate(['event', 'department', 'road', 'sector', 'zone']);

    await AuditLog.create({
      user: req.user._id,
      action: 'CREATE',
      module: 'ASSET',
      recordId: asset._id,
      recordModel: 'Asset',
      description: `Asset ${assetId} created${qrDoc ? ` with QR ${qrDoc.code}` : ''}`,
      event: asset.event?._id || asset.event,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: qrDoc
        ? 'Asset created successfully. QR code generated — print and paste it on the asset, then scan it in the mobile app to add the GIS tag.'
        : 'Asset created, but its QR code could not be generated yet. It will be created automatically — open QR Code Management (or save the asset again) and it will appear there.',
      data: asset,
      qrCode: qrDoc,
      qrError: qrError || undefined,
    });
  } catch (error) {
    logger.error('Create asset error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors).map(e => e.message).join(', '),
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to create asset',
    });
  }
};

// GET /api/assets - List assets
exports.getAssets = async (req, res) => {
  try {
    // Self-heal QR links so every listed asset shows its QR (see qrHelper.syncAssetQRs)
    try {
      await syncAssetQRs(req.user?._id);
    } catch (syncError) {
      recordQRError('sync before asset list', syncError);
    }

    const {
      page = 1, limit = 20, event, assetType, status,
      department, sector, road, search, sort = '-createdAt',
    } = req.query;

    const query = { isDeleted: false };

    if (event) query.event = event;
    else if (req.user.event) query.event = req.user.event._id;
    if (assetType) query.assetType = assetType;
    if (status) query.status = status;
    if (department) query.department = department;
    if (sector) query.sector = sector;
    if (road) query.road = road;

    if (req.query.gisTagged === 'true') query['gisTag.tagged'] = true;
    if (req.query.gisTagged === 'false') query['gisTag.tagged'] = { $ne: true };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { assetId: { $regex: search, $options: 'i' } },
        { assetNumber: { $regex: search, $options: 'i' } },
        { poleNumber: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Asset.countDocuments(query);
    const assets = await Asset.find(query)
      .populate('event', 'name code')
      .populate('department', 'name code')
      .populate('road', 'name')
      .populate('sector', 'name code')
      .populate('zone', 'name')
      .populate('qrCode.id', 'code')
      .sort(sort)
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: assets,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('Get assets error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch assets',
    });
  }
};

// GET /api/assets/:id
exports.getAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id)
      .populate('event', 'name code')
      .populate('department', 'name code')
      .populate('road', 'name')
      .populate('sector', 'name code')
      .populate('zone', 'name')
      .populate('qrCode.id')
      .populate('createdBy', 'name')
      .populate('updatedBy', 'name');

    if (!asset) {
      return res.status(404).json({
        success: false,
        message: 'Asset not found',
      });
    }

    res.json({
      success: true,
      data: asset,
    });
  } catch (error) {
    logger.error('Get asset error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch asset',
    });
  }
};

// PUT /api/assets/:id
exports.updateAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) {
      return res.status(404).json({
        success: false,
        message: 'Asset not found',
      });
    }

    const previousValue = { ...asset.toObject() };

    // Update fields (empty strings clear optional refs)
    const fields = ['name', 'assetType', 'assetNumber', 'poleNumber', 'road', 'sector',
      'zone', 'department', 'description', 'status', 'metadata', 'address', 'installationDate'];
    const optionalRefs = ['road', 'sector', 'zone', 'department'];

    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        if (optionalRefs.includes(field) && (req.body[field] === '' || req.body[field] === null)) {
          asset[field] = undefined;
        } else {
          asset[field] = req.body[field];
        }
      }
    });

    // Update location (accepts lat/lng or GeoJSON location object)
    const coords = extractCoordinates(req.body);
    if (coords) {
      asset.location = { type: 'Point', coordinates: [coords.lng, coords.lat] };
      if (req.body.gpsAccuracy) asset.gpsAccuracy = parseFloat(req.body.gpsAccuracy);
      asset.gisTag = {
        tagged: true,
        taggedBy: req.user._id,
        taggedAt: new Date(),
        address: req.body.address?.text || asset.gisTag?.address || '',
      };
    }

    // Handle photo upload
    if (req.file) {
      asset.photographs.push({
        url: `/uploads/assets/${req.file.filename}`,
        type: 'survey',
        uploadedAt: new Date(),
        uploadedBy: req.user._id,
      });
    }

    asset.updatedBy = req.user._id;
    await asset.save();

    // Ensure QR exists — never duplicate an existing QR on update.
    // Retry once on transient failure; syncAssetQRs backfills it if still missing.
    let updateQRFailed = false;
    let updateQRError = null;
    if (!asset.qrCode?.id) {
      const eventObj = await require('../models/Event').findById(asset.event?._id || asset.event);
      try {
        await ensureAssetQR(asset, eventObj, req.user._id);
      } catch (firstError) {
        recordQRError(`update ${asset.assetId}`, firstError);
        try {
          await ensureAssetQR(asset, eventObj, req.user._id);
        } catch (retryError) {
          recordQRError(`update retry ${asset.assetId}`, retryError);
          updateQRFailed = true;
          updateQRError = retryError.message;
        }
      }
    }

    await asset.populate(['event', 'department', 'road', 'sector', 'zone']);

    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'ASSET',
      recordId: asset._id,
      recordModel: 'Asset',
      previousValue: { status: previousValue.status, description: previousValue.description },
      newValue: { status: asset.status, description: asset.description },
      description: `Asset ${asset.assetId} updated`,
      event: asset.event,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: updateQRFailed
        ? 'Asset updated, but its QR code could not be generated yet — it will be created automatically when you open QR Code Management.'
        : 'Asset updated successfully',
      qrWarning: updateQRFailed || undefined,
      qrError: updateQRError || undefined,
      data: asset,
    });
  } catch (error) {
    logger.error('Update asset error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update asset',
    });
  }
};

// GET /api/assets/map/:eventId
exports.getAssetsForMap = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { assetType, status } = req.query;

    const query = {
      event: eventId,
      isDeleted: false,
      'location.coordinates': { $exists: true },
    };

    if (assetType) query.assetType = assetType;
    if (status) query.status = status;

    const assets = await Asset.find(query)
      .select('assetId assetNumber assetType poleNumber status location')
      .limit(2000);

    res.json({
      success: true,
      data: assets.map(a => ({
        id: a._id,
        assetId: a.assetId,
        assetNumber: a.assetNumber,
        assetType: a.assetType,
        poleNumber: a.poleNumber,
        status: a.status,
        coordinates: a.location.coordinates,
      })),
    });
  } catch (error) {
    logger.error('Get assets for map error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch assets for map',
    });
  }
};

// GET /api/assets/nearby
exports.getNearbyAssets = async (req, res) => {
  try {
    const { latitude, longitude, radius = 500, event, assetType } = req.query;

    const query = {
      isDeleted: false,
      location: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parseFloat(longitude), parseFloat(latitude)],
          },
          $maxDistance: parseInt(radius),
        },
      },
    };

    if (event) query.event = event;
    if (assetType) query.assetType = assetType;

    const assets = await Asset.find(query)
      .populate('department', 'name')
      .populate('road', 'name')
      .populate('sector', 'name')
      .limit(50);

    res.json({
      success: true,
      data: assets,
    });
  } catch (error) {
    logger.error('Get nearby assets error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch nearby assets',
    });
  }
};

// DELETE /api/assets/:id
exports.deleteAsset = async (req, res) => {
  try {
    const asset = await Asset.findById(req.params.id);
    if (!asset) {
      return res.status(404).json({
        success: false,
        message: 'Asset not found',
      });
    }

    asset.isDeleted = true;
    asset.updatedBy = req.user._id;
    await asset.save();

    // Auto-delete the QR code(s) bound to this asset — a QR without its
    // asset is meaningless, so it is removed together with the asset.
    const qrResult = await QRCode.updateMany(
      { asset: asset._id, isDeleted: false },
      { $set: { isDeleted: true, updatedBy: req.user._id } }
    );
    const qrDeletedCount = qrResult?.modifiedCount ?? qrResult?.nModified ?? 0;

    await AuditLog.create({
      user: req.user._id,
      action: 'DELETE',
      module: 'ASSET',
      recordId: asset._id,
      recordModel: 'Asset',
      description: `Asset ${asset.assetId} deleted${qrDeletedCount ? ` (bound QR code auto-deleted)` : ''}`,
      event: asset.event,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Asset deleted successfully',
    });
  } catch (error) {
    logger.error('Delete asset error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete asset',
    });
  }
};

// PUT /api/assets/:id/gis-tag
// Mobile flow: user scans the printed QR → app fetches asset → captures GPS →
// user types a short address → this endpoint stores the GIS tag.
exports.gisTagAsset = async (req, res) => {
  try {
    const { gpsAccuracy, address } = req.body;
    const coords = extractCoordinates(req.body);

    if (!coords) {
      return res.status(400).json({
        success: false,
        message: 'Valid latitude and longitude are required for GIS tagging',
      });
    }

    const asset = await Asset.findById(req.params.id);
    if (!asset || asset.isDeleted) {
      return res.status(404).json({ success: false, message: 'Asset not found' });
    }

    const shortAddress = (address?.text || req.body.shortAddress || '').trim();

    asset.location = { type: 'Point', coordinates: [coords.lng, coords.lat] };
    if (gpsAccuracy) asset.gpsAccuracy = parseFloat(gpsAccuracy);
    if (shortAddress) {
      asset.address = { ...(asset.address?.toObject?.() || asset.address || {}), text: shortAddress };
    }
    asset.gisTag = {
      tagged: true,
      taggedBy: req.user._id,
      taggedAt: new Date(),
      address: shortAddress,
    };
    // First-time tagging moves an unverified asset to VERIFIED
    if (asset.status === 'UNVERIFIED') asset.status = 'VERIFIED';
    asset.updatedBy = req.user._id;
    await asset.save();

    // Keep the linked QR's GPS + tag badge in sync so public scans show it
    if (asset.qrCode?.id) {
      await QRCode.findByIdAndUpdate(asset.qrCode.id, {
        location: { type: 'Point', coordinates: [coords.lng, coords.lat] },
        gpsAccuracy: gpsAccuracy ? parseFloat(gpsAccuracy) : undefined,
        'label.address': shortAddress,
        gisTag: {
          tagged: true,
          taggedBy: req.user._id,
          taggedAt: new Date(),
          address: shortAddress,
        },
        updatedBy: req.user._id,
      });
    }

    await asset.populate(['event', 'department', 'road', 'sector', 'zone']);

    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'ASSET',
      recordId: asset._id,
      recordModel: 'Asset',
      description: `Asset ${asset.assetId} GIS-tagged at ${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
      event: asset.event?._id || asset.event,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'GIS tag saved successfully',
      data: asset,
    });
  } catch (error) {
    logger.error('GIS tag asset error:', error);
    res.status(500).json({ success: false, message: 'Failed to save GIS tag' });
  }
};
