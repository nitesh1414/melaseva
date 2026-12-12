const express = require('express');
const router = express.Router();
const { authenticate, optionalAuth } = require('../middleware/auth');
const { authorize } = require('../middleware/authorization');
const { AuditLog, ComplaintCategory, SLARule, SMSTemplate, Notification, SystemSettings } = require('../models/Masters');
const Department = require('../models/Department');
const Event = require('../models/Event');
const { Zone, Sector, Road } = require('../models/ZoneSectorRoad');
const logger = require('../utils/logger');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ==========================================
// PUBLIC ROUTES (no authentication required)
// Used by public complaint registration page after QR scan
// ==========================================

// Public: Get departments for an event
router.get('/public/departments', async (req, res) => {
  try {
    const { event } = req.query;
    if (!event) {
      return res.status(400).json({ success: false, message: 'Event ID is required' });
    }
    const departments = await Department.find({ event, isDeleted: false }).select('name code').sort('name');
    res.json({ success: true, data: departments });
  } catch (error) {
    logger.error('Public get departments error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch departments' });
  }
});

// Public: Get complaint categories
router.get('/public/complaint-categories', async (req, res) => {
  try {
    const { event, department } = req.query;
    if (!event) {
      return res.status(400).json({ success: false, message: 'Event ID is required' });
    }
    const query = { event, isDeleted: false, isActive: true };
    if (department) query.department = department;

    const categories = await ComplaintCategory.find(query)
      .select('name department')
      .populate('department', 'name')
      .sort('name');
    res.json({ success: true, data: categories });
  } catch (error) {
    logger.error('Public get categories error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
});

// Public: Get facilities map data
router.get('/public/facilities-map', async (req, res) => {
  try {
    const { event, type } = req.query;
    const Facility = require('../models/Facility');
    const query = { isDeleted: false, status: 'ACTIVE' };
    if (event) query.event = event;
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
        coordinates: f.location?.coordinates,
        contactNumber: f.contactNumber,
      })),
    });
  } catch (error) {
    logger.error('Public facilities map error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch facilities' });
  }
});

// Public: Get event info
router.get('/public/event/:eventId', async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
      .select('name code description startDate endDate location contactInfo status');
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, data: event });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch event' });
  }
});

// ==========================================
// AUTHENTICATED ROUTES (require login)
// ==========================================

// === DEPARTMENT ROUTES ===
router.post('/departments', authenticate, authorize('department:manage'), async (req, res) => {
  try {
    const dept = new Department({ ...req.body, createdBy: req.user._id });
    await dept.save();
    res.status(201).json({ success: true, data: dept });
  } catch (error) {
    logger.error('Create department error:', error);
    res.status(500).json({ success: false, message: 'Failed to create department' });
  }
});

router.get('/departments', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    else if (req.user.event) query.event = req.user.event._id;
    
    const departments = await Department.find(query).sort('name');
    res.json({ success: true, data: departments });
  } catch (error) {
    logger.error('Get departments error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch departments' });
  }
});

router.put('/departments/:id', authenticate, authorize('department:manage'), async (req, res) => {
  try {
    const allowed = ['name', 'code', 'description', 'contactPerson', 'status', 'defaultSLA', 'escalationOfficer'];
    const update = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });
    const dept = await Department.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!dept) return res.status(404).json({ success: false, message: 'Department not found' });
    res.json({ success: true, data: dept });
  } catch (error) {
    logger.error('Update department error:', error);
    res.status(500).json({ success: false, message: 'Failed to update department' });
  }
});

// Delete (soft) department — blocked while users/categories still reference it
router.delete('/departments/:id', authenticate, authorize('department:manage'), async (req, res) => {
  try {
    const dept = await Department.findById(req.params.id);
    if (!dept || dept.isDeleted) {
      return res.status(404).json({ success: false, message: 'Department not found' });
    }

    const User = require('../models/User');
    const [userCount, catCount] = await Promise.all([
      User.countDocuments({ department: dept._id, isDeleted: false }),
      ComplaintCategory.countDocuments({ department: dept._id, isDeleted: false }),
    ]);
    if (userCount > 0 || catCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: ${userCount} user(s) and ${catCount} category(s) are linked to this department. Remove or reassign them first, or set the department to INACTIVE.`,
      });
    }

    dept.isDeleted = true;
    dept.status = 'INACTIVE';
    dept.updatedBy = req.user._id;
    await dept.save();

    await AuditLog.create({
      user: req.user._id, action: 'DELETE', module: 'DEPARTMENT',
      recordId: dept._id, recordModel: 'Department',
      description: `Department ${dept.name} deleted`,
      event: dept.event, ipAddress: req.ip,
    });

    res.json({ success: true, message: 'Department deleted' });
  } catch (error) {
    logger.error('Delete department error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete department' });
  }
});

// === COMPLAINT CATEGORY ROUTES ===
router.post('/complaint-categories', authenticate, authorize('category:manage'), async (req, res) => {
  try {
    const category = new ComplaintCategory({ ...req.body, createdBy: req.user._id });
    await category.save();
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create category' });
  }
});

router.get('/complaint-categories', authenticate, async (req, res) => {
  try {
    // Admins see all (including inactive); public endpoint filters active only
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    if (req.query.department) query.department = req.query.department;
    // Only filter active for public/non-admin requests
    if (!req.query.includeInactive) query.isActive = true;
    
    const categories = await ComplaintCategory.find(query)
      .populate('department', 'name code')
      .sort('sortOrder name');
    res.json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
});

// Update complaint category
router.put('/complaint-categories/:id', authenticate, authorize('category:manage'), async (req, res) => {
  try {
    const category = await ComplaintCategory.findById(req.params.id);
    if (!category || category.isDeleted) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    const allowedFields = ['name', 'nameHi', 'department', 'defaultPriority', 'description', 'isActive', 'sortOrder'];
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) category[field] = req.body[field];
    });
    await category.save();
    res.json({ success: true, data: category });
  } catch (error) {
    logger.error('Update category error:', error);
    res.status(500).json({ success: false, message: 'Failed to update category' });
  }
});

// Delete (soft) complaint category
router.delete('/complaint-categories/:id', authenticate, authorize('category:manage'), async (req, res) => {
  try {
    const category = await ComplaintCategory.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    category.isDeleted = true;
    await category.save();
    res.json({ success: true, message: 'Category deleted' });
  } catch (error) {
    logger.error('Delete category error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete category' });
  }
});

// === SLA RULE ROUTES ===
router.post('/sla-rules', authenticate, authorize('slarule:manage'), async (req, res) => {
  try {
    const rule = new SLARule({ ...req.body, createdBy: req.user._id });
    await rule.save();
    res.status(201).json({ success: true, data: rule });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create SLA rule' });
  }
});

router.get('/sla-rules', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false, isActive: true };
    if (req.query.event) query.event = req.query.event;
    
    const rules = await SLARule.find(query)
      .populate('department', 'name code')
      .sort('priority');
    res.json({ success: true, data: rules });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch SLA rules' });
  }
});

// === ZONE/SECTOR/ROAD ROUTES ===
router.post('/zones', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const zone = new Zone({ ...req.body, createdBy: req.user._id });
    await zone.save();
    res.status(201).json({ success: true, data: zone });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create zone' });
  }
});

router.get('/zones', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    const zones = await Zone.find(query).sort('name');
    res.json({ success: true, data: zones });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch zones' });
  }
});

router.post('/sectors', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const sector = new Sector({ ...req.body, createdBy: req.user._id });
    await sector.save();
    res.status(201).json({ success: true, data: sector });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create sector' });
  }
});

router.get('/sectors', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    if (req.query.zone) query.zone = req.query.zone;
    const sectors = await Sector.find(query).populate('zone', 'name').sort('name');
    res.json({ success: true, data: sectors });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch sectors' });
  }
});

router.post('/roads', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const road = new Road({ ...req.body, createdBy: req.user._id });
    await road.save();
    res.status(201).json({ success: true, data: road });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create road' });
  }
});

router.get('/roads', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    if (req.query.sector) query.sector = req.query.sector;
    const roads = await Road.find(query).populate('sector', 'name').sort('name');
    res.json({ success: true, data: roads });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch roads' });
  }
});

// === AUDIT LOG ROUTES ===
router.get('/audit-logs', authenticate, async (req, res) => {
  try {
    const { event, module, action, user, page = 1, limit = 50 } = req.query;
    const query = {};
    if (event) query.event = event;
    if (module) query.module = module;
    if (action) query.action = action;
    if (user) query.user = user;

    const total = await AuditLog.countDocuments(query);
    const logs = await AuditLog.find(query)
      .populate('user', 'name role')
      .sort('-createdAt')
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: logs,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch audit logs' });
  }
});

// === NOTIFICATION ROUTES ===
router.get('/notifications', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, unreadOnly } = req.query;
    const query = { recipient: req.user._id };
    if (unreadOnly === 'true') query.read = false;

    const notifications = await Notification.find(query)
      .populate('relatedComplaint', 'complaintNumber status')
      .sort('-createdAt')
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    const unreadCount = await Notification.countDocuments({ recipient: req.user._id, read: false });

    res.json({
      success: true,
      data: notifications,
      unreadCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch notifications' });
  }
});

router.put('/notifications/:id/read', authenticate, async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, {
      read: true,
      readAt: new Date(),
      status: 'READ',
    });
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update notification' });
  }
});

// === SMS TEMPLATE ROUTES ===
router.post('/sms-templates', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const template = new SMSTemplate({ ...req.body, createdBy: req.user._id });
    await template.save();
    res.status(201).json({ success: true, data: template });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create SMS template' });
  }
});

router.get('/sms-templates', authenticate, async (req, res) => {
  try {
    const query = { isDeleted: false };
    if (req.query.event) query.event = req.query.event;
    if (req.query.type) query.type = req.query.type;
    const templates = await SMSTemplate.find(query).sort('type language');
    res.json({ success: true, data: templates });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch SMS templates' });
  }
});

// === BRANDING (project name, logo, colour theme) ===
// Public: the login screen and the mobile app need the branding before anyone
// is authenticated, so this pair of settings is readable without a token.
const BRANDING_DEFAULTS = {
  projectName: 'Mela Seva',
  logoUrl: null,
  theme: 'growly',
};
const BRANDING_KEYS = ['projectName', 'logoUrl', 'theme'];

async function readBranding() {
  const rows = await SystemSettings.find({ isGlobal: true, key: { $in: BRANDING_KEYS } });
  const out = { ...BRANDING_DEFAULTS };
  rows.forEach((r) => { if (r.value !== undefined && r.value !== null) out[r.key] = r.value; });
  return out;
}

router.get('/public/branding', async (req, res) => {
  try {
    res.json({ success: true, data: await readBranding() });
  } catch (error) {
    logger.error('Read branding failed:', error);
    // Never block app start-up on branding
    res.json({ success: true, data: BRANDING_DEFAULTS });
  }
});

// Logo upload — kept on /master so the branding PUT stays JSON-only
const uploadLogo = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = path.join(__dirname, '..', '..', 'uploads', 'branding');
      try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* exists */ }
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      cb(null, `logo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    const ok = /\.(jpeg|jpg|png|gif|svg|webp)$/i.test(path.extname(file.originalname || ''));
    cb(null, ok);
  },
  limits: { fileSize: 2 * 1024 * 1024 }, // a logo has no business being big
}).single('logo');

router.post('/branding/logo', authenticate, authorize('event:manage'), uploadLogo, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Upload a PNG, JPG, SVG or WEBP file under 2 MB' });
    }
    const url = `/uploads/branding/${req.file.filename}`;
    await SystemSettings.findOneAndUpdate(
      { key: 'logoUrl', isGlobal: true },
      { key: 'logoUrl', value: url, isGlobal: true },
      { upsert: true, new: true },
    );
    res.json({ success: true, data: { logoUrl: url } });
  } catch (error) {
    logger.error('Logo upload failed:', error);
    res.status(500).json({ success: false, message: 'Failed to upload the logo' });
  }
});

router.put('/public/branding', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const patch = {};
    BRANDING_KEYS.forEach((k) => {
      if (req.body[k] !== undefined) patch[k] = req.body[k];
    });
    if (!Object.keys(patch).length) {
      return res.status(400).json({ success: false, message: 'Nothing to update' });
    }
    if (patch.projectName !== undefined) {
      const name = String(patch.projectName).trim();
      if (!name) return res.status(400).json({ success: false, message: 'Project name cannot be empty' });
      patch.projectName = name.slice(0, 60);
    }
    for (const [key, value] of Object.entries(patch)) {
      await SystemSettings.findOneAndUpdate(
        { key, isGlobal: true },
        { key, value, isGlobal: true },
        { upsert: true, new: true },
      );
    }
    res.json({ success: true, data: await readBranding() });
  } catch (error) {
    logger.error('Save branding failed:', error);
    res.status(500).json({ success: false, message: 'Failed to save branding' });
  }
});

// === SYSTEM SETTINGS ROUTES ===
router.get('/settings', authenticate, async (req, res) => {
  try {
    const query = req.query.event ? { event: req.query.event } : { isGlobal: true };
    const settings = await SystemSettings.find(query);
    const settingsObj = {};
    settings.forEach(s => { settingsObj[s.key] = s.value; });
    res.json({ success: true, data: settingsObj });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch settings' });
  }
});

router.put('/settings', authenticate, authorize('event:manage'), async (req, res) => {
  try {
    const { settings, event } = req.body;
    for (const [key, value] of Object.entries(settings)) {
      await SystemSettings.findOneAndUpdate(
        { key, event },
        { key, value, event, isGlobal: !event },
        { upsert: true, new: true }
      );
    }
    res.json({ success: true, message: 'Settings updated' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update settings' });
  }
});

// === ZONE / SECTOR / ROAD — UPDATE & DELETE ===
const zoneSectorRoadHandlers = [
  { path: 'zones', Model: Zone, module: 'ZONE', fields: ['name', 'code', 'description', 'isActive', 'status'] },
  { path: 'sectors', Model: Sector, module: 'SECTOR', fields: ['name', 'code', 'zone', 'description', 'isActive', 'status'] },
  { path: 'roads', Model: Road, module: 'ROAD', fields: ['name', 'code', 'sector', 'description', 'isActive', 'status'] },
];

zoneSectorRoadHandlers.forEach(({ path, Model, module, fields }) => {
  router.put(`/${path}/:id`, authenticate, authorize('event:manage'), async (req, res) => {
    try {
      const doc = await Model.findById(req.params.id);
      if (!doc || doc.isDeleted) return res.status(404).json({ success: false, message: `${module} not found` });
      fields.forEach(f => { if (req.body[f] !== undefined) doc[f] = req.body[f]; });
      doc.updatedBy = req.user._id;
      await doc.save();
      res.json({ success: true, data: doc });
    } catch (error) {
      logger.error(`Update ${module} error:`, error);
      res.status(500).json({ success: false, message: `Failed to update ${module.toLowerCase()}` });
    }
  });

  router.delete(`/${path}/:id`, authenticate, authorize('event:manage'), async (req, res) => {
    try {
      const doc = await Model.findById(req.params.id);
      if (!doc || doc.isDeleted) return res.status(404).json({ success: false, message: `${module} not found` });
      doc.isDeleted = true;
      doc.updatedBy = req.user._id;
      await doc.save();
      await AuditLog.create({
        user: req.user._id, action: 'DELETE', module,
        recordId: doc._id, recordModel: module,
        description: `${module} ${doc.name} deleted`,
        event: doc.event, ipAddress: req.ip,
      });
      res.json({ success: true, message: `${module.charAt(0) + module.slice(1).toLowerCase()} deleted` });
    } catch (error) {
      logger.error(`Delete ${module} error:`, error);
      res.status(500).json({ success: false, message: `Failed to delete ${module.toLowerCase()}` });
    }
  });
});

// ==========================================
// GENERIC MASTER ENTRIES (all select options)
// ASSET_TYPE / FACILITY_TYPE / AMENITY / ASSET_CATEGORY
// ==========================================
const MasterEntry = require('../models/MasterEntry');
const { MASTER_TYPES } = require('../models/MasterEntry');
const { ASSET_TYPES, FACILITY_TYPES } = require('../../../shared/constants');

// Seed global defaults on first use so dropdowns are never empty
const GLOBAL_DEFAULTS = {
  ASSET_TYPE: ASSET_TYPES,
  FACILITY_TYPE: FACILITY_TYPES,
  AMENITY: ['Wheelchair Access', 'Drinking Water', 'First Aid', 'CCTV', 'Lighting', 'Security Guard'],
  ASSET_CATEGORY: ['Electrical', 'Water Supply', 'Sanitation', 'Safety & Security', 'Infrastructure', 'Other'],
};

async function seedDefaultsForType(type) {
  const count = await MasterEntry.countDocuments({ type, event: null, isDeleted: false });
  if (count > 0) return;
  const defaults = GLOBAL_DEFAULTS[type] || [];
  if (!defaults.length) return;
  await MasterEntry.insertMany(defaults.map((name, i) => ({
    type,
    name: String(name).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    code: String(name).toUpperCase().replace(/\s+/g, '_'),
    event: null,
    sortOrder: i,
    isActive: true,
  })));
}

// Public: list active master entries (used by mobile app & public forms)
router.get('/public/entries', async (req, res) => {
  try {
    const { type, event } = req.query;
    if (!type || !MASTER_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: `type must be one of: ${MASTER_TYPES.join(', ')}` });
    }
    await seedDefaultsForType(type);
    const scope = event ? [{ event: null }, { event }] : [{ event: null }];
    const entries = await MasterEntry.find({ type, isDeleted: false, isActive: true, $or: scope })
      .select('name nameHi code type event sortOrder')
      .sort('sortOrder name');
    res.json({ success: true, data: entries });
  } catch (error) {
    logger.error('Public master entries error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch master entries' });
  }
});

// Admin: list entries (includes inactive)
router.get('/entries', authenticate, async (req, res) => {
  try {
    const { type, event, includeInactive } = req.query;
    if (!type || !MASTER_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: `type must be one of: ${MASTER_TYPES.join(', ')}` });
    }
    await seedDefaultsForType(type);
    const query = { type, isDeleted: false };
    const scope = event ? [{ event: null }, { event }] : [{ event: null }];
    query.$or = scope;
    if (!includeInactive) query.isActive = true;
    const entries = await MasterEntry.find(query).sort('sortOrder name');
    res.json({ success: true, data: entries, types: MASTER_TYPES });
  } catch (error) {
    logger.error('List master entries error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch master entries' });
  }
});

router.post('/entries', authenticate, authorize('master:manage'), async (req, res) => {
  try {
    const { type, name, nameHi, code, event, description, sortOrder, isActive } = req.body;
    if (!type || !MASTER_TYPES.includes(type) || !name?.trim()) {
      return res.status(400).json({ success: false, message: 'Valid type and name are required' });
    }
    const scopeEvent = event || null;
    const dup = await MasterEntry.findOne({
      type, event: scopeEvent, isDeleted: false,
      name: { $regex: `^${name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (dup) {
      return res.status(400).json({ success: false, message: `"${name}" already exists in this master list` });
    }
    const entry = await MasterEntry.create({
      type, name: name.trim(), nameHi, code: code || name.trim().toUpperCase().replace(/\s+/g, '_'),
      event: scopeEvent, description, sortOrder: sortOrder || 0,
      isActive: isActive !== false, createdBy: req.user._id,
    });
    await AuditLog.create({
      user: req.user._id, action: 'CREATE', module: 'MASTER',
      recordId: entry._id, recordModel: 'MasterEntry',
      description: `Master ${type} entry "${entry.name}" created`,
      event: scopeEvent || undefined, ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: entry });
  } catch (error) {
    logger.error('Create master entry error:', error);
    res.status(500).json({ success: false, message: 'Failed to create master entry' });
  }
});

router.put('/entries/:id', authenticate, authorize('master:manage'), async (req, res) => {
  try {
    const entry = await MasterEntry.findById(req.params.id);
    if (!entry || entry.isDeleted) {
      return res.status(404).json({ success: false, message: 'Master entry not found' });
    }
    ['name', 'nameHi', 'code', 'description', 'sortOrder', 'isActive'].forEach(f => {
      if (req.body[f] !== undefined) entry[f] = req.body[f];
    });
    entry.updatedBy = req.user._id;
    await entry.save();
    res.json({ success: true, data: entry });
  } catch (error) {
    logger.error('Update master entry error:', error);
    res.status(500).json({ success: false, message: 'Failed to update master entry' });
  }
});

router.delete('/entries/:id', authenticate, authorize('master:manage'), async (req, res) => {
  try {
    const entry = await MasterEntry.findById(req.params.id);
    if (!entry || entry.isDeleted) {
      return res.status(404).json({ success: false, message: 'Master entry not found' });
    }
    entry.isDeleted = true;
    entry.updatedBy = req.user._id;
    await entry.save();
    await AuditLog.create({
      user: req.user._id, action: 'DELETE', module: 'MASTER',
      recordId: entry._id, recordModel: 'MasterEntry',
      description: `Master ${entry.type} entry "${entry.name}" deleted`,
      event: entry.event || undefined, ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Master entry deleted' });
  } catch (error) {
    logger.error('Delete master entry error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete master entry' });
  }
});

module.exports = router;
