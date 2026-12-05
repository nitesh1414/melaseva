const Facility = require('../models/Facility');
const { AuditLog } = require('../models/Masters');
const logger = require('../utils/logger');

// Accept coordinates as { latitude, longitude } OR GeoJSON location object
function facilityCoords(body) {
  let lat = body.latitude;
  let lng = body.longitude;
  if ((lat === undefined || lng === undefined) && body.location?.coordinates?.length === 2) {
    [lng, lat] = body.location.coordinates;
  }
  lat = parseFloat(lat);
  lng = parseFloat(lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return [lng, lat];
  }
  return null;
}

// POST /api/facilities
exports.createFacility = async (req, res) => {
  try {
    const {
      name, type, description, department,
      address, contactNumber, operatingHours, capacity,
      status, amenities, managedBy, metadata,
    } = req.body;
    const event = req.body.event || req.user?.event?._id || req.user?.event;

    if (!name || !type || !event) {
      return res.status(400).json({
        success: false,
        message: 'Facility name, type and event are required',
      });
    }

    const coords = facilityCoords(req.body);
    if (!coords) {
      return res.status(400).json({
        success: false,
        message: 'Valid location (latitude & longitude) is required. Pin it on the map.',
      });
    }

    const facility = new Facility({
      name, type, event, description,
      department: department || undefined, // optional managing department
      location: { type: 'Point', coordinates: coords },
      address: address || {},
      contactNumber, operatingHours, capacity,
      status: status || 'ACTIVE',
      amenities, managedBy, metadata,
      createdBy: req.user._id,
    });

    if (req.file) {
      facility.photograph = `/uploads/assets/${req.file.filename}`;
    }

    await facility.save();
    await facility.populate(['event', 'department', 'address.sector', 'address.zone', 'managedBy.department']);

    await AuditLog.create({
      user: req.user._id,
      action: 'CREATE',
      module: 'FACILITY',
      recordId: facility._id,
      recordModel: 'Facility',
      description: `Facility ${name} created`,
      event: facility.event,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Facility created successfully',
      data: facility,
    });
  } catch (error) {
    logger.error('Create facility error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors).map(e => e.message).join(', '),
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to create facility',
    });
  }
};

// GET /api/facilities
exports.getFacilities = async (req, res) => {
  try {
    const {
      page = 1, limit = 20, event, type, status,
      sector, search, sort = 'name',
    } = req.query;

    const query = { isDeleted: false };

    if (event) query.event = event;
    else if (req.user.event) query.event = req.user.event._id;
    if (type) query.type = type;
    if (status) query.status = status;
    if (sector) query['address.sector'] = sector;
    if (req.query.department) query.department = req.query.department;

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { type: { $regex: search, $options: 'i' } },
        { 'address.text': { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Facility.countDocuments(query);
    const facilities = await Facility.find(query)
      .populate('event', 'name code')
      .populate('department', 'name code')
      .populate('address.sector', 'name code')
      .populate('address.zone', 'name')
      .populate('managedBy.department', 'name')
      .sort(sort)
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: facilities,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('Get facilities error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch facilities',
    });
  }
};

// GET /api/facilities/:id
exports.getFacility = async (req, res) => {
  try {
    const facility = await Facility.findById(req.params.id)
      .populate('event', 'name code')
      .populate('address.sector', 'name code')
      .populate('address.zone', 'name')
      .populate('managedBy.department', 'name');

    if (!facility || facility.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Facility not found',
      });
    }

    res.json({
      success: true,
      data: facility,
    });
  } catch (error) {
    logger.error('Get facility error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch facility',
    });
  }
};

// GET /api/facilities/nearby
exports.getNearbyFacilities = async (req, res) => {
  try {
    const { latitude, longitude, radius = 1000, event, type } = req.query;

    const query = {
      isDeleted: false,
      status: 'ACTIVE',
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
    if (type) query.type = type;

    const facilities = await Facility.find(query)
      .populate('managedBy.department', 'name')
      .limit(50);

    // Calculate distance for each facility
    const result = facilities.map(f => {
      const distance = calculateDistance(
        parseFloat(latitude), parseFloat(longitude),
        f.location.coordinates[1], f.location.coordinates[0]
      );
      return { ...f.toObject(), distance: Math.round(distance) };
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    logger.error('Get nearby facilities error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch nearby facilities',
    });
  }
};

// GET /api/facilities/map/:eventId
exports.getFacilitiesForMap = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { type } = req.query;

    const query = {
      isDeleted: false,
      status: 'ACTIVE',
    };

    // Only filter by event if it's a valid ObjectId (not 'all')
    if (eventId && eventId !== 'all') {
      query.event = eventId;
    }

    if (type) query.type = type;

    const facilities = await Facility.find(query)
      .select('name type location contactNumber operatingHours')
      .limit(500);

    res.json({
      success: true,
      data: facilities.map(f => ({
        id: f._id,
        name: f.name,
        type: f.type,
        coordinates: f.location.coordinates,
        contactNumber: f.contactNumber,
        operatingHours: f.operatingHours,
      })),
    });
  } catch (error) {
    logger.error('Get facilities for map error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch facilities for map',
    });
  }
};

// Haversine distance calculation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3; // meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) *
    Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// PUT /api/facilities/:id
exports.updateFacility = async (req, res) => {
  try {
    const facility = await Facility.findById(req.params.id);
    if (!facility || facility.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'Facility not found',
      });
    }

    const fields = ['name', 'type', 'description', 'contactNumber',
      'operatingHours', 'capacity', 'status', 'amenities', 'managedBy', 'metadata', 'address'];

    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        facility[field] = req.body[field];
      }
    });

    // Optional managing department (empty string clears it)
    if (req.body.department !== undefined) {
      facility.department = req.body.department || undefined;
    }

    const coords = facilityCoords(req.body);
    if (coords) {
      facility.location = { type: 'Point', coordinates: coords };
    }

    facility.updatedBy = req.user._id;
    await facility.save();
    await facility.populate(['event', 'department']);

    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'FACILITY',
      recordId: facility._id,
      recordModel: 'Facility',
      description: `Facility ${facility.name} updated`,
      event: facility.event?._id || facility.event,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      message: 'Facility updated successfully',
      data: facility,
    });
  } catch (error) {
    logger.error('Update facility error:', error);
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: Object.values(error.errors).map(e => e.message).join(', '),
      });
    }
    res.status(500).json({
      success: false,
      message: 'Failed to update facility',
    });
  }
};

// DELETE /api/facilities/:id (soft delete)
exports.deleteFacility = async (req, res) => {
  try {
    const facility = await Facility.findById(req.params.id);
    if (!facility || facility.isDeleted) {
      return res.status(404).json({ success: false, message: 'Facility not found' });
    }

    facility.isDeleted = true;
    facility.updatedBy = req.user._id;
    await facility.save();

    await AuditLog.create({
      user: req.user._id,
      action: 'DELETE',
      module: 'FACILITY',
      recordId: facility._id,
      recordModel: 'Facility',
      description: `Facility ${facility.name} deleted`,
      event: facility.event,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Facility deleted successfully' });
  } catch (error) {
    logger.error('Delete facility error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete facility' });
  }
};
