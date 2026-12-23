const Complaint = require('../models/Complaint');
const Asset = require('../models/Asset');
const Event = require('../models/Event');
const { SLARule, AuditLog, Notification } = require('../models/Masters');
const { COMPLAINT_STATUS, COMPLAINT_PRIORITY } = require('../../../shared/constants');
const logger = require('../utils/logger');

const { sendNotification, notifyComplainantOfResolution } = require('../services/notificationService');
const pushService = require('../services/pushService');

/**
 * Socket room for an event. `complaint.event` is a populated document after
 * `.populate('event')`, and clients send plain ids — both must resolve to the
 * same room name or broadcasts land in `event_[object Object]` where nobody is
 * listening (this silently broke realtime toasts for staff-created complaints).
 */
const eventRoom = (e) => `event_${e && e._id ? e._id : e}`;
const { verifyComplaintLocation } = require('../services/locationVerificationService');

/**
 * May this user finish (or hand on) the work?
 *
 * A complaint is done by whoever holds it. Unassigned work stays actionable —
 * supervisors assign work to people, not the other way round.
 *
 * Returns null when allowed, or { status, body } describing the refusal.
 */
async function assignmentRefusal(complaint, user, { completion = false } = {}) {
  if (!complaint.assignedTo) return null;
  if (String(complaint.assignedTo) === String(user._id)) return null;
  const User = require('../models/User');
  const holder = await User.findById(complaint.assignedTo).select('name').lean();
  return {
    status: 403,
    body: {
      success: false,
      code: 'NOT_ASSIGNED',
      message: holder?.name
        ? `This work is assigned to ${holder.name} — only they can ${completion ? 'complete it' : 'record this stage'}`
        : `This work is assigned to another officer — only they can ${completion ? 'complete it' : 'record this stage'}`,
      data: {
        assignedTo: complaint.assignedTo,
        assignedToName: holder?.name || null,
        currentUserId: user._id,
      },
    },
  };
}
// Generate complaint number
const generateComplaintNumber = async (eventId) => {
  const event = await Event.findById(eventId);
  if (!event) throw new Error('Event not found');
  
  const year = new Date().getFullYear();
  const prefix = `${event.code}-${year}`;
  
  const lastComplaint = await Complaint.findOne({
    complaintNumber: { $regex: `^${prefix}` }
  }).sort({ createdAt: -1 });

  let seq = 1;
  if (lastComplaint) {
    const lastSeq = parseInt(lastComplaint.complaintNumber.split('-').pop());
    seq = lastSeq + 1;
  }

  return `${prefix}-${String(seq).padStart(6, '0')}`;
};

// Get SLA deadline
const getSLADeadline = async (eventId, departmentId, priority) => {
  const slaRule = await SLARule.findOne({
    event: eventId,
    $or: [
      { department: departmentId, priority },
      { department: null, priority },
    ],
    isActive: true,
  }).sort({ department: -1 });

  const hours = slaRule ? slaRule.slaHours : 
    (priority === COMPLAINT_PRIORITY.CRITICAL ? 0.5 :
     priority === COMPLAINT_PRIORITY.HIGH ? 1 :
     priority === COMPLAINT_PRIORITY.MEDIUM ? 4 : 24);

  return {
    deadline: new Date(Date.now() + hours * 60 * 60 * 1000),
    hours,
  };
};

// POST /api/complaints - Create complaint (public or authenticated)
exports.createComplaint = async (req, res) => {
  try {
    const {
      event, asset, department, category, subCategory,
      description, complainant, priority, source,
    } = req.body;

    // Check for duplicate complaints
    if (asset) {
      const recentDuplicate = await Complaint.findOne({
        asset,
        category,
        status: { $nin: [COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.REJECTED] },
        createdAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) }, // last 30 min
      });

      if (recentDuplicate) {
        return res.status(200).json({
          success: true,
          message: 'A similar complaint already exists for this asset',
          data: {
            isPossibleDuplicate: true,
            existingComplaint: recentDuplicate.complaintNumber,
            complaint: recentDuplicate,
          },
        });
      }
    }

    const complaintNumber = await generateComplaintNumber(event);
    
    // Verify the reporter's GPS against the GIS-tagged QR/asset location (50 m rule)
    let userLocation = req.body.userLocation || null;
    if (typeof userLocation === 'string') {
      try { userLocation = JSON.parse(userLocation); } catch (e) { userLocation = null; }
    }
    const verification = await verifyComplaintLocation({ assetId: asset, userLocation });
    if (!verification.ok && !req.user) {
      // Public (unauthenticated) callers must register on-site; staff may
      // register remotely on a citizen's behalf (verification is recorded only).
      return res.status(400).json({
        success: false,
        code: verification.code,
        message: verification.message,
        data: verification.data,
      });
    }

    // Public complaints store the reporter's verified GPS; staff complaints
    // keep the asset location as primary (they may be filed remotely).
    const location = req.user
      ? (verification.assetDoc?.location || verification.location)
      : (verification.location || verification.assetDoc?.location || null);

    // Get SLA
    const sla = await getSLADeadline(event, department, priority || COMPLAINT_PRIORITY.MEDIUM);

    const complaint = new Complaint({
      complaintNumber,
      event,
      asset,
      complainant,
      department,
      category,
      subCategory,
      description,
      priority: priority || COMPLAINT_PRIORITY.MEDIUM,
      status: COMPLAINT_STATUS.NEW,
      location,
      locationVerified: verification.locationVerified,
      locationVerification: verification.locationVerification,
      source: source || (req.user ? 'MOBILE' : 'WEB'),
      sla,
      statusHistory: [{
        status: COMPLAINT_STATUS.NEW,
        changedBy: req.user ? req.user._id : null,
        remarks: 'Complaint registered',
      }],
      createdBy: req.user ? req.user._id : null,
      metadata: {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
        language: req.body.language || 'en',
      },
    });

    // Handle file uploads
    if (req.files && req.files.length > 0) {
      complaint.attachments = req.files.map(file => ({
        url: `/uploads/complaints/${file.filename}`,
        type: 'complaint',
        uploadedAt: new Date(),
      }));
    }

    await complaint.save();
    await complaint.populate(['event', 'department', 'asset', 'address.sector', 'address.road']);

    // Audit log
    await AuditLog.create({
      user: req.user ? req.user._id : null,
      action: 'CREATE',
      module: 'COMPLAINT',
      recordId: complaint._id,
      recordModel: 'Complaint',
      description: `Complaint ${complaintNumber} created`,
      event: complaint.event,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });

    // Send notification to control room operators
    await sendNotification({
      event: complaint.event,
      type: 'COMPLAINT_REGISTERED',
      title: 'New Complaint Received',
      message: `Complaint ${complaintNumber} - ${category}`,
      relatedComplaint: complaint._id,
    });

    // Emit socket event for real-time updates
    if (global.io) {
      global.io.to(eventRoom(complaint.event)).emit('complaintUpdated', {
        type: 'COMPLAINT_CREATED',
        complaint: {
          _id: complaint._id,
          complaintNumber: complaint.complaintNumber,
          category: complaint.category,
          status: complaint.status,
          priority: complaint.priority,
        },
      });
      global.io.to(eventRoom(complaint.event)).emit('notification', {
        type: 'NEW_COMPLAINT',
        title: 'New Complaint Raised',
        message: `Complaint ${complaintNumber} has been raised - ${category}`,
        complaintId: complaint._id,
      });
    }

    res.status(201).json({
      success: true,
      message: 'Complaint registered successfully',
      data: complaint,
    });
  } catch (error) {
    logger.error('Create complaint error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register complaint',
    });
  }
};

// GET /api/complaints - List complaints (with filters)
exports.getComplaints = async (req, res) => {
  try {
    const {
      page = 1, limit = 20, status, department, priority,
      assignedTo, assignedToMe, sector, road, event, search,
      startDate, endDate, sort = '-createdAt',
    } = req.query;

    const query = { isDeleted: false };

    // Event filter
    if (event) query.event = event;
    else if (req.user && req.user.event) query.event = req.user.event._id;

    // Role-based filtering
    if (req.user) {
      const perms = require('../../../shared/constants/roles').ROLE_PERMISSIONS[req.user.role] || [];
      if (perms.includes('complaint:view_assigned')) {
        // Officers see what is assigned to them, plus the work they handed on
        // (so a reassigned complaint stays in their history instead of
        // vanishing). A reassignment clears assignedTo, so without this the
        // previous holder would lose all trace of it.
        query.$and = [{
          $or: [
            { assignedTo: req.user._id },
            { 'reassignedFrom.assignedTo': req.user._id },
          ],
        }];
      } else if (perms.includes('complaint:view_department')) {
        query.department = req.user.department ? req.user.department._id : undefined;
      }
    }

    // status accepts a comma separated list so a single "still with me" tab
    // can cover everything from assigned through in progress.
    if (status) {
      const list = String(status).split(',').map((x) => x.trim()).filter(Boolean);
      query.status = list.length > 1 ? { $in: list } : list[0];
    }
    if (department) query.department = department;
    if (priority) query.priority = priority;
    if (assignedTo) query.assignedTo = assignedTo;
    // Convenience for the staff dashboard: "everything assigned to me".
    if (assignedToMe === 'true' || assignedToMe === '1') query.assignedTo = req.user._id;
    if (sector) query['address.sector'] = sector;
    if (road) query['address.road'] = road;

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    if (search) {
      query.$or = [
        { complaintNumber: { $regex: search, $options: 'i' } },
        { 'complainant.name': { $regex: search, $options: 'i' } },
        { 'complainant.mobile': { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Complaint.countDocuments(query);
    const complaints = await Complaint.find(query)
      .populate('event', 'name code')
      .populate('department', 'name code')
      .populate('assignedTo', 'name mobile')
      .populate('asset', 'assetId assetNumber poleNumber')
      .populate('address.sector', 'name code')
      .populate('address.road', 'name')
      .sort(sort)
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));

    res.json({
      success: true,
      data: complaints,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    logger.error('Get complaints error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch complaints',
    });
  }
};

// GET /api/complaints/:id
exports.getComplaint = async (req, res) => {
  try {
    let complaint = await Complaint.findById(req.params.id)
      .populate('event', 'name code')
      .populate('department', 'name code')
      .populate('assignedTo', 'name mobile email')
      .populate('assignedBy', 'name')
      .populate('asset')
      .populate('facility')
      .populate('address.sector', 'name code')
      .populate('address.road', 'name')
      .populate('address.zone', 'name')
      .populate('statusHistory.changedBy', 'name role')
      .populate('resolution.resolvedBy', 'name')
      .populate('closure.approvedBy', 'name');

    // Populate the QR code details from the bound asset
    if (complaint?.asset?.qrCode?.id) {
      await complaint.populate('asset.qrCode.id');
    }
    // Populate asset department for display
    if (complaint?.asset?.department) {
      await complaint.populate('asset.department', 'name code');
    }

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    res.json({
      success: true,
      data: complaint,
    });
  } catch (error) {
    logger.error('Get complaint error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch complaint',
    });
  }
};

// PUT /api/complaints/:id/assign
exports.assignComplaint = async (req, res) => {
  try {
    const { assignedTo, priority, assignedRemarks } = req.body;

    if (!assignedTo) {
      return res.status(400).json({
        success: false,
        message: 'Please select an officer to assign the complaint to',
      });
    }

    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(assignedTo)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid officer ID',
      });
    }

    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    const previousStatus = complaint.status;
    const previousAssigned = complaint.assignedTo;

    complaint.assignedTo = assignedTo;
    complaint.assignedBy = req.user._id;
    complaint.assignedAt = new Date();
    complaint.assignedRemarks = assignedRemarks;
    complaint.status = COMPLAINT_STATUS.ASSIGNED;
    if (priority) complaint.priority = priority;

    complaint.statusHistory.push({
      status: COMPLAINT_STATUS.ASSIGNED,
      changedBy: req.user._id,
      remarks: assignedRemarks || `Assigned to officer`,
      fromStatus: previousStatus,
    });

    await complaint.save();
    await complaint.populate(['assignedTo', 'department', 'event']);

    // Audit log
    await AuditLog.create({
      user: req.user._id,
      action: 'ASSIGN',
      module: 'COMPLAINT',
      recordId: complaint._id,
      recordModel: 'Complaint',
      previousValue: { assignedTo: previousAssigned, status: previousStatus },
      newValue: { assignedTo, status: COMPLAINT_STATUS.ASSIGNED },
      description: `Complaint ${complaint.complaintNumber} assigned`,
      event: complaint.event,
      ipAddress: req.ip,
    });

    // Send notification to assigned officer
    await sendNotification({
      event: complaint.event,
      type: 'COMPLAINT_ASSIGNED',
      title: 'New Complaint Assigned',
      message: `Complaint ${complaint.complaintNumber} has been assigned to you`,
      recipient: assignedTo,
      relatedComplaint: complaint._id,
    });

    res.json({
      success: true,
      message: 'Complaint assigned successfully',
      data: complaint,
    });
  } catch (error) {
    logger.error('Assign complaint error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to assign complaint',
    });
  }
};

// PUT /api/complaints/:id/reassign-department - Reassign complaint to different department
exports.reassignDepartment = async (req, res) => {
  try {
    const { departmentId, remarks } = req.body;
    
    const complaint = await Complaint.findById(req.params.id).populate('department', 'name');
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department ID',
      });
    }

    // Validate new department exists
    const Department = require('../models/Department');
    const newDepartment = await Department.findById(departmentId);
    if (!newDepartment) {
      return res.status(404).json({
        success: false,
        message: 'Department not found',
      });
    }

    // Check if actually changing department
    if (complaint.department._id.toString() === departmentId) {
      return res.status(400).json({
        success: false,
        message: 'Complaint is already in this department',
      });
    }

    const oldDepartment = complaint.department.name;
    const previousStatus = complaint.status;

    // Update department
    complaint.department = departmentId;
    
    // Clear assignment since department changed
    if (complaint.assignedTo) {
      complaint.assignedTo = null;
      complaint.assignedBy = null;
      complaint.assignedAt = null;
      complaint.assignedRemarks = null;
    }

    // Reset status to NEW
    complaint.status = COMPLAINT_STATUS.NEW;

    // Add to status history
    complaint.statusHistory.push({
      status: COMPLAINT_STATUS.NEW,
      changedBy: req.user._id,
      remarks: remarks || `Department changed from ${oldDepartment} to ${newDepartment.name}`,
      fromStatus: previousStatus,
    });

    await complaint.save();
    await complaint.populate(['department', 'event']);

    // Audit log
    await AuditLog.create({
      user: req.user._id,
      action: 'REASSIGN_DEPARTMENT',
      module: 'COMPLAINT',
      recordId: complaint._id,
      recordModel: 'Complaint',
      previousValue: { department: oldDepartment, status: previousStatus },
      newValue: { department: newDepartment.name, status: COMPLAINT_STATUS.NEW },
      description: `Complaint ${complaint.complaintNumber} reassigned from ${oldDepartment} to ${newDepartment.name}`,
      event: complaint.event,
      ipAddress: req.ip,
    });

    // Emit socket event
    if (global.io) {
      global.io.to(eventRoom(complaint.event)).emit('complaintUpdated', {
        type: 'DEPARTMENT_REASSIGNED',
        complaintId: complaint._id,
        fromDepartment: oldDepartment,
        toDepartment: newDepartment.name,
      });
    }

    res.json({
      success: true,
      message: `Complaint reassigned from ${oldDepartment} to ${newDepartment.name}`,
      data: complaint,
    });
  } catch (error) {
    logger.error('Reassign department error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to reassign department',
    });
  }
};

// PUT /api/complaints/:id/status
exports.updateComplaintStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;
    
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    const previousStatus = complaint.status;

    // Moving a complaint into a completion status is the same act as pressing
    // "Completed" — gate it on assignment too. Super admin keeps an override
    // for fixing records, which this check deliberately respects.
    {
      const { COMPLETION_STATUSES } = require('../../../shared/constants');
      const { ROLE_PERMISSIONS: ROLE_PERMS } = require('../../../shared/constants/roles');
      const isSuperAdmin = ((ROLE_PERMS[req.user.role] || []).includes('*'));
      if (COMPLETION_STATUSES.includes(status) && !isSuperAdmin && previousStatus !== status) {
        const refusal = await assignmentRefusal(complaint, req.user, { completion: true });
        if (refusal) return res.status(refusal.status).json(refusal.body);
      }
    }

    // Validate status transition
    const validTransitions = {
      [COMPLAINT_STATUS.NEW]: [COMPLAINT_STATUS.RECEIVED, COMPLAINT_STATUS.REJECTED, COMPLAINT_STATUS.DUPLICATE],
      [COMPLAINT_STATUS.RECEIVED]: [COMPLAINT_STATUS.VERIFICATION, COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.REJECTED],
      [COMPLAINT_STATUS.VERIFICATION]: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.INVALID],
      [COMPLAINT_STATUS.ASSIGNED]: [COMPLAINT_STATUS.IN_PROGRESS, COMPLAINT_STATUS.ESCALATED],
      [COMPLAINT_STATUS.IN_PROGRESS]: [COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.ESCALATED],
      [COMPLAINT_STATUS.RESOLVED]: [COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.REOPENED],
      [COMPLAINT_STATUS.CLOSED]: [COMPLAINT_STATUS.REOPENED],
      [COMPLAINT_STATUS.ESCALATED]: [COMPLAINT_STATUS.IN_PROGRESS, COMPLAINT_STATUS.ASSIGNED],
      [COMPLAINT_STATUS.REOPENED]: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS],
      [COMPLAINT_STATUS.REJECTED]: [COMPLAINT_STATUS.REOPENED],
    };

    // Allow super admin to override
    const { ROLE_PERMISSIONS } = require('../../../shared/constants/roles');
    const isSuperAdmin = (ROLE_PERMISSIONS[req.user.role] || []).includes('*');
    
    if (!isSuperAdmin && validTransitions[previousStatus] && 
        !validTransitions[previousStatus].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from ${previousStatus} to ${status}`,
      });
    }

    complaint.status = status;
    complaint.statusHistory.push({
      status,
      changedBy: req.user._id,
      remarks: remarks || `Status changed to ${status}`,
      fromStatus: previousStatus,
    });

    // Handle resolution
    if (status === COMPLAINT_STATUS.RESOLVED) {
      complaint.resolution = {
        remarks: req.body.resolutionRemarks,
        actionTaken: req.body.actionTaken,
        resolvedBy: req.user._id,
        resolvedAt: new Date(),
      };
      // Only set GPS if valid coordinates provided
      if (req.body.resolutionGps?.latitude && req.body.resolutionGps?.longitude) {
        complaint.resolution.gps = {
          type: 'Point',
          coordinates: [parseFloat(req.body.resolutionGps.longitude), parseFloat(req.body.resolutionGps.latitude)],
        };
      }
    }

    // Handle closure
    if (status === COMPLAINT_STATUS.CLOSED) {
      complaint.closure = {
        approvedBy: req.user._id,
        approvedAt: new Date(),
        remarks: remarks,
      };
    }

    // Handle reopening
    if (status === COMPLAINT_STATUS.REOPENED) {
      complaint.closure = {
        ...complaint.closure,
        rejected: true,
        rejectionReason: remarks,
      };
    }

    await complaint.save();

    // Audit log
    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'COMPLAINT',
      recordId: complaint._id,
      recordModel: 'Complaint',
      previousValue: { status: previousStatus },
      newValue: { status },
      description: `Complaint ${complaint.complaintNumber} status changed to ${status}`,
      event: complaint.event,
      ipAddress: req.ip,
    });

    // Send notification
    const notificationType = status === COMPLAINT_STATUS.RESOLVED ? 'COMPLAINT_RESOLVED' :
      status === COMPLAINT_STATUS.CLOSED ? 'COMPLAINT_CLOSED' :
      status === COMPLAINT_STATUS.REOPENED ? 'COMPLAINT_REOPENED' : 'COMPLAINT_STATUS_CHANGE';

    await sendNotification({
      event: complaint.event,
      type: notificationType,
      title: `Complaint ${status}`,
      message: `Complaint ${complaint.complaintNumber} is now ${status}`,
      relatedComplaint: complaint._id,
    });

    // The person who raised it hears about it on every channel (in-app,
    // push, SMS) — only when the complaint actually reached RESOLVED.
    if (status === COMPLAINT_STATUS.RESOLVED && previousStatus !== COMPLAINT_STATUS.RESOLVED) {
      await notifyComplainantOfResolution(complaint);
    }

    res.json({
      success: true,
      message: `Complaint status updated to ${status}`,
      data: complaint,
    });
  } catch (error) {
    logger.error('Update complaint status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update complaint status',
    });
  }
};

// PUT /api/complaints/:id/resolve
exports.resolveComplaint = async (req, res) => {
  try {
    const { remarks, actionTaken, gps } = req.body;
    
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    // Completing the work is the assignee's job, whichever endpoint is used
    const refusal = await assignmentRefusal(complaint, req.user, { completion: true });
    if (refusal) return res.status(refusal.status).json(refusal.body);

    const previousStatus = complaint.status;
    complaint.status = COMPLAINT_STATUS.RESOLVED;
    complaint.resolution = {
      remarks,
      actionTaken,
      resolvedBy: req.user._id,
      resolvedAt: new Date(),
    };
    // Only set GPS if valid coordinates provided
    if (gps?.latitude && gps?.longitude) {
      complaint.resolution.gps = {
        type: 'Point',
        coordinates: [parseFloat(gps.longitude), parseFloat(gps.latitude)],
      };
    }

    // Handle resolution proof uploads (supports multiple files)
    const uploadedFiles = req.files || (req.file ? [req.file] : []);
    if (uploadedFiles.length > 0) {
      // Use first image as the main resolution photograph
      complaint.resolution.photograph = `/uploads/complaints/${uploadedFiles[0].filename}`;
      // Add all files as attachments
      for (const file of uploadedFiles) {
        complaint.attachments.push({
          url: `/uploads/complaints/${file.filename}`,
          type: 'resolution',
          uploadedBy: req.user._id,
        });
        if (gps?.latitude && gps?.longitude) {
          complaint.attachments[complaint.attachments.length - 1].gps = {
            latitude: parseFloat(gps.latitude),
            longitude: parseFloat(gps.longitude),
          };
        }
      }
    }

    complaint.statusHistory.push({
      status: COMPLAINT_STATUS.RESOLVED,
      changedBy: req.user._id,
      remarks: remarks || 'Complaint resolved',
      fromStatus: previousStatus,
    });

    await complaint.save();

    await AuditLog.create({
      user: req.user._id,
      action: 'UPDATE',
      module: 'COMPLAINT',
      recordId: complaint._id,
      recordModel: 'Complaint',
      previousValue: { status: previousStatus },
      newValue: { status: COMPLAINT_STATUS.RESOLVED },
      description: `Complaint ${complaint.complaintNumber} resolved`,
      event: complaint.event,
      ipAddress: req.ip,
    });

    await sendNotification({
      event: complaint.event,
      type: 'COMPLAINT_RESOLVED',
      title: 'Complaint Resolved',
      message: `Complaint ${complaint.complaintNumber} has been resolved`,
      relatedComplaint: complaint._id,
    });

    // Message the complainant: in-app bell + device push + SMS.
    await notifyComplainantOfResolution(complaint);

    res.json({
      success: true,
      message: 'Complaint resolved successfully',
      data: complaint,
    });
  } catch (error) {
    logger.error('Resolve complaint error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to resolve complaint',
    });
  }
};

// POST /api/complaints/public - Create complaint from public (no auth)
// Supports both JSON and multipart/form-data (with photo uploads)
exports.createPublicComplaint = async (req, res) => {
  try {
    // Handle both JSON and multipart body
    let {
      complainantName, complainantMobile, complainantEmail,
      department, category, description, priority, source,
      event, asset, userLocation, photoLocations,
    } = req.body;

    if (!complainantName || !complainantMobile) {
      return res.status(400).json({ success: false, message: 'Name and mobile are required' });
    }
    if (!description) {
      return res.status(400).json({ success: false, message: 'Description is required' });
    }

    // Parse userLocation if it's a JSON string
    if (typeof userLocation === 'string') {
      try { userLocation = JSON.parse(userLocation); } catch (e) { userLocation = null; }
    }

    // Parse photoLocations if present
    let photoLocMap = {};
    if (photoLocations) {
      const locations = Array.isArray(photoLocations) ? photoLocations : [photoLocations];
      locations.forEach(loc => {
        try {
          const parsed = typeof loc === 'string' ? JSON.parse(loc) : loc;
          photoLocMap[parsed.index] = { latitude: parsed.latitude, longitude: parsed.longitude };
        } catch (e) { /* skip invalid */ }
      });
    }

    // Determine event — from QR scan or find active event
    let eventId = event;
    if (!eventId) {
      const Event = require('../models/Event');
      const activeEvent = await Event.findOne({ status: 'ACTIVE' }).sort({ startDate: -1 });
      if (activeEvent) eventId = activeEvent._id;
    }
    if (!eventId) {
      return res.status(400).json({ success: false, message: 'No active event found' });
    }

    const complaintNumber = await generateComplaintNumber(eventId);

    // Build complaint
    const complaintData = {
      complaintNumber,
      event: eventId,
      department,
      category: category || description.substring(0, 30),
      description,
      priority: priority || 'MEDIUM',
      source: source || 'WEB',
      complainant: {
        name: complainantName,
        mobile: complainantMobile,
        email: complainantEmail || '',
      },
      status: COMPLAINT_STATUS.NEW,
    };

    if (asset) complaintData.asset = asset;

    // 50 m proximity check: the reporter's device GPS must match the
    // GIS-tagged QR/asset coordinates (tagged on-site by staff).
    const verification = await verifyComplaintLocation({ assetId: asset, userLocation });
    if (!verification.ok) {
      return res.status(400).json({
        success: false,
        code: verification.code,
        message: verification.message,
        data: verification.data,
      });
    }

    // Store the reporter's actual GPS (verified against the tag when present)
    if (verification.location) complaintData.location = verification.location;
    complaintData.locationVerified = verification.locationVerified;
    complaintData.locationVerification = verification.locationVerification;

    const complaint = new Complaint(complaintData);

    // Handle file uploads (photos)
    if (req.files && req.files.length > 0) {
      for (let i = 0; i < req.files.length; i++) {
        const file = req.files[i];
        complaint.attachments.push({
          url: `/uploads/complaints/${file.filename}`,
          type: 'evidence',
          uploadedBy: null, // public user
        });
        // Add GPS from photo location map
        if (photoLocMap[i]) {
          complaint.attachments[complaint.attachments.length - 1].gps = photoLocMap[i];
        }
      }
    }

    await complaint.save();

    // Emit socket event for real-time admin update
    if (global.io) {
      global.io.to(eventRoom(eventId)).emit('notification', {
        type: 'NEW_COMPLAINT',
        complaintNumber: complaint.complaintNumber,
      });
      global.io.emit('notification', {
        type: 'NEW_COMPLAINT',
        complaintNumber: complaint.complaintNumber,
      });
    }

    // Device push so staff see it even with the tab in the background.
    // Best-effort: never blocks the complaint that was just registered.
    pushService.pushToEvent(eventId, {
      title: 'New complaint raised',
      body: `${complaint.complaintNumber} · ${complaint.category || 'Complaint'} · ${complaint.priority || 'MEDIUM'} priority`,
      url: `/complaints/${complaint._id}`,
      tag: `new-${complaint._id}`,
      data: { type: 'NEW_COMPLAINT', relatedComplaint: complaint._id },
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: 'Complaint registered successfully',
      data: {
        complaintNumber: complaint.complaintNumber,
        _id: complaint._id,
      },
    });
  } catch (error) {
    logger.error('Public complaint creation error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to register complaint',
    });
  }
};

// GET /api/complaints/dashboard/:eventId
exports.getDashboardStats = async (req, res) => {
  try {
    let { eventId } = req.params;
    const { startDate, endDate, department } = req.query;

    // Fallback to user's event if not in params
    if (!eventId && req.user && req.user.event) {
      eventId = req.user.event._id || req.user.event;
    }

    if (!eventId) {
      return res.status(400).json({ success: false, message: 'Event ID is required' });
    }

    const baseQuery = { event: eventId, isDeleted: false };
    
    if (startDate || endDate) {
      baseQuery.createdAt = {};
      if (startDate) baseQuery.createdAt.$gte = new Date(startDate);
      if (endDate) {
        // Set end date to end of day (23:59:59.999)
        const endDateObj = new Date(endDate);
        endDateObj.setHours(23, 59, 59, 999);
        baseQuery.createdAt.$lte = endDateObj;
      }
    }
    if (department) baseQuery.department = department;

    const [
      total,
      newCount,
      assignedCount,
      inProgressCount,
      resolvedCount,
      closedCount,
      escalatedCount,
      overdueCount,
      unassignedCount,
    ] = await Promise.all([
      Complaint.countDocuments(baseQuery),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.NEW }),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.ASSIGNED }),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.IN_PROGRESS }),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.RESOLVED }),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.CLOSED }),
      Complaint.countDocuments({ ...baseQuery, status: COMPLAINT_STATUS.ESCALATED }),
      Complaint.countDocuments({
        ...baseQuery,
        status: { $not: { $in: [COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.REJECTED] } },
        'sla.deadline': { $lt: new Date() },
      }),
      Complaint.countDocuments({
        ...baseQuery,
        assignedTo: null,
        status: { $not: { $in: [COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.REJECTED] } },
      }),
    ]);

    // Department-wise stats
    const departmentStats = await Complaint.aggregate([
      { $match: baseQuery },
      {
        $group: {
          _id: '$department',
          total: { $sum: 1 },
          resolved: {
            $sum: { $cond: [{ $in: ['$status', [COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.CLOSED]] }, 1, 0] },
          },
          overdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ['$sla.deadline', new Date()] },
                    { $not: { $in: ['$status', [COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.REJECTED]] } },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: 'departments',
          localField: '_id',
          foreignField: '_id',
          as: 'department',
        },
      },
      { $unwind: { path: '$department', preserveNullAndEmptyArrays: true } },
    ]);

    // Hourly trend (last 24 hours)
    const hourlyTrend = await Complaint.aggregate([
      {
        $match: {
          ...baseQuery,
          createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      },
      {
        $group: {
          _id: { $hour: '$createdAt' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Average resolution time
    const avgResolution = await Complaint.aggregate([
      {
        $match: {
          ...baseQuery,
          status: { $in: [COMPLAINT_STATUS.RESOLVED, COMPLAINT_STATUS.CLOSED] },
          'resolution.resolvedAt': { $exists: true },
        },
      },
      {
        $project: {
          resolutionTime: {
            $divide: [
              { $subtract: ['$resolution.resolvedAt', '$createdAt'] },
              1000 * 60 * 60, // convert to hours
            ],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgHours: { $avg: '$resolutionTime' },
          minHours: { $min: '$resolutionTime' },
          maxHours: { $max: '$resolutionTime' },
        },
      },
    ]);

    res.json({
      success: true,
      data: {
        summary: {
          total,
          new: newCount,
          assigned: assignedCount,
          inProgress: inProgressCount,
          resolved: resolvedCount,
          closed: closedCount,
          escalated: escalatedCount,
          overdue: overdueCount,
          unassigned: unassignedCount,
        },
        departmentStats,
        hourlyTrend,
        resolutionTime: avgResolution[0] || { avgHours: 0, minHours: 0, maxHours: 0 },
        resolutionPercentage: total > 0 ? ((resolvedCount + closedCount) / total * 100).toFixed(1) : 0,
      },
    });
  } catch (error) {
    logger.error('Dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard stats',
    });
  }
};

// GET /api/complaints/track
exports.trackComplaint = async (req, res) => {
  try {
    const { complaintNumber, mobile } = req.query;

    if (!complaintNumber) {
      return res.status(400).json({
        success: false,
        message: 'Complaint number is required',
      });
    }

    const query = { complaintNumber: complaintNumber.toUpperCase() };
    if (mobile) query['complainant.mobile'] = mobile;

    const complaint = await Complaint.findOne(query)
      .select('-metadata')
      .populate('department', 'name')
      .populate('statusHistory.changedBy', 'name role')
      .populate('assignedTo', 'name mobile');

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: 'Complaint not found',
      });
    }

    res.json({
      success: true,
      data: {
        complaintNumber: complaint.complaintNumber,
        status: complaint.status,
        category: complaint.category,
        subCategory: complaint.subCategory,
        description: complaint.description,
        priority: complaint.priority,
        department: complaint.department,
        complainant: complaint.complainant,
        location: complaint.location,
        assignedTo: complaint.assignedTo,
        createdAt: complaint.createdAt,
        updatedAt: complaint.updatedAt,
        statusHistory: complaint.statusHistory,
        attachments: complaint.attachments || [],
        resolution: complaint.status === COMPLAINT_STATUS.RESOLVED || complaint.status === COMPLAINT_STATUS.CLOSED
          ? {
              remarks: complaint.resolution?.remarks,
              actionTaken: complaint.resolution?.actionTaken,
              resolvedAt: complaint.resolution?.resolvedAt,
              resolvedBy: complaint.resolution?.resolvedBy,
              photograph: complaint.resolution?.photograph,
            }
          : null,
      },
    });
  } catch (error) {
    logger.error('Track complaint error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to track complaint',
    });
  }
};

// GET /api/complaints/map/:eventId
exports.getComplaintsForMap = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { status, department } = req.query;

    const query = {
      event: eventId,
      isDeleted: false,
      'location.coordinates': { $exists: true },
    };

    if (status) query.status = status;
    if (department) query.department = department;

    const complaints = await Complaint.find(query)
      .select('complaintNumber category status priority location createdAt assignedTo')
      .populate('assignedTo', 'name')
      .limit(500);

    res.json({
      success: true,
      data: complaints.map(c => ({
        id: c._id,
        complaintNumber: c.complaintNumber,
        category: c.category,
        status: c.status,
        priority: c.priority,
        coordinates: c.location.coordinates,
        createdAt: c.createdAt,
        assignedTo: c.assignedTo?.name || 'Unassigned',
      })),
    });
  } catch (error) {
    logger.error('Get complaints for map error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch complaints for map',
    });
  }
};

// ─────────────────────────────────────────────────────────────────────────
// Assigned-work lifecycle (mobile staff app)
//   PUT /api/complaints/:id/work   (multipart: action, reason, photos[])
//
// Stages: START_WORK, COMPLETE, REASSIGN, REJECT. Every stage requires a
// reason and at least one photo captured live from the camera — the image
// arrives already stamped with GIS coordinates + asset info, and the device
// GPS is stored alongside it. Gallery uploads are rejected by the client;
// the server records `source` and refuses anything flagged as non-camera.
// ─────────────────────────────────────────────────────────────────────────
exports.submitWorkAction = async (req, res) => {
  try {
    const {
      WORK_ACTIONS, WORK_ACTION_TRANSITIONS, WORK_PHOTO_OPTIONS, ASSIGNEE_ONLY_ACTIONS,
    } = require('../../../shared/constants');

    const { action, reason, remarks, toDepartment, latitude, longitude, gpsAccuracy, photoMeta } = req.body;

    if (!action || !WORK_ACTIONS[action]) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_ACTION',
        message: `action must be one of ${Object.keys(WORK_ACTIONS).join(', ')}`,
      });
    }

    // Every stage must be justified
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        code: 'REASON_REQUIRED',
        message: 'A reason is required for every work stage',
      });
    }

    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Complaint not found' });
    }

    // Only the officer the work is assigned to may close it out or hand it on.
    // An unassigned complaint is still actionable — the first person to start
    // it takes ownership.
    if (ASSIGNEE_ONLY_ACTIONS.includes(action)) {
      const refusal = await assignmentRefusal(complaint, req.user);
      if (refusal) return res.status(refusal.status).json(refusal.body);
    }

    // Stage must be valid for the current status
    const transition = WORK_ACTION_TRANSITIONS[action];
    if (!transition.from.includes(complaint.status)) {
      return res.status(409).json({
        success: false,
        code: 'INVALID_STAGE',
        message: `Cannot ${action.replace(/_/g, ' ').toLowerCase()} a complaint that is ${complaint.status}`,
        data: { currentStatus: complaint.status, allowedFrom: transition.from },
      });
    }

    // Reassignment must name a different, existing department
    let targetDept = null;
    if (action === WORK_ACTIONS.REASSIGN) {
      if (!toDepartment) {
        return res.status(400).json({
          success: false, code: 'DEPARTMENT_REQUIRED',
          message: 'Select the department to reassign this work to',
        });
      }
      const Department = require('../models/Department');
      targetDept = await Department.findOne({ _id: toDepartment, isDeleted: false });
      if (!targetDept) {
        return res.status(400).json({
          success: false, code: 'INVALID_DEPARTMENT', message: 'Target department not found',
        });
      }
      if (String(targetDept._id) === String(complaint.department)) {
        return res.status(400).json({
          success: false, code: 'SAME_DEPARTMENT',
          message: 'This work is already with that department — choose another',
        });
      }
    }

    // Evidence photos: CAMERA ONLY, at least one, each with its own GPS stamp
    const files = req.files || [];
    const meta = (() => {
      if (!photoMeta) return [];
      try {
        const parsed = typeof photoMeta === 'string' ? JSON.parse(photoMeta) : photoMeta;
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) { return []; }
    })();

    if (files.length < WORK_PHOTO_OPTIONS.MIN_PHOTOS) {
      return res.status(400).json({
        success: false,
        code: 'PHOTO_REQUIRED',
        message: 'At least one photo must be captured from the camera as evidence',
      });
    }
    if (files.length > WORK_PHOTO_OPTIONS.MAX_PHOTOS) {
      return res.status(400).json({
        success: false,
        code: 'TOO_MANY_PHOTOS',
        message: `Maximum ${WORK_PHOTO_OPTIONS.MAX_PHOTOS} photos per stage`,
      });
    }
    const galleryUpload = meta.find((m) => m && m.source && m.source !== 'CAMERA');
    if (galleryUpload) {
      return res.status(400).json({
        success: false,
        code: 'CAMERA_ONLY',
        message: 'Evidence must be captured live from the camera — gallery uploads are not accepted',
      });
    }

    // Device position at the time of the action (drives the GIS badge on the map)
    const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
    const lat = num(latitude);
    const lng = num(longitude);
    const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) &&
      Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

    // Distance to the QR/asset GIS tag (informational — staff may act remotely
    // on a reassignment, but on-site completion is the expected workflow).
    let distanceToTagMeters = null;
    if (hasGeo) {
      try {
        const Asset = require('../models/Asset');
        const QRCode = require('../models/QRCode');
        const { haversineMeters } = require('../utils/geoUtils');
        let tagged = null;
        if (complaint.asset) {
          const asset = await Asset.findById(complaint.asset).select('location');
          if (asset?.location?.coordinates?.length === 2) tagged = asset.location.coordinates;
        }
        if (!tagged) {
          const qr = await QRCode.findOne({ asset: complaint.asset, isDeleted: false }).select('location');
          if (qr?.location?.coordinates?.length === 2) tagged = qr.location.coordinates;
        }
        if (tagged) {
          distanceToTagMeters = Math.round(haversineMeters(tagged[1], tagged[0], lat, lng) * 10) / 10;
        }
      } catch (e) {
        logger.warn(`work action: distance calc failed (${e.message})`);
      }
    }

    const fromStatus = complaint.status;
    const toStatus = transition.to;
    const fromDepartmentId = complaint.department;
    const fromAssigneeId = complaint.assignedTo;

    // Persist photos (already stamped on-device with GIS + asset info)
    const photos = files.map((file, i) => {
      const m = meta[i] || {};
      return {
        url: `/uploads/complaints/${file.filename}`,
        capturedAt: new Date(),
        latitude: Number.isFinite(Number(m.latitude)) ? Number(m.latitude) : (hasGeo ? lat : undefined),
        longitude: Number.isFinite(Number(m.longitude)) ? Number(m.longitude) : (hasGeo ? lng : undefined),
        accuracy: Number.isFinite(Number(m.accuracy)) ? Number(m.accuracy) : undefined,
        address: m.address ? String(m.address).slice(0, 300) : undefined,
        source: 'CAMERA',
      };
    });

    complaint.workLog.push({
      action,
      reason: String(reason).trim(),
      remarks: remarks ? String(remarks).trim() : undefined,
      fromStatus,
      toStatus,
      toDepartment: targetDept ? targetDept._id : undefined,
      geo: hasGeo ? { latitude: lat, longitude: lng, accuracy: Number.isFinite(Number(gpsAccuracy)) ? Number(gpsAccuracy) : undefined } : undefined,
      distanceToTagMeters: distanceToTagMeters ?? undefined,
      photos,
      actedBy: req.user._id,
      actedAt: new Date(),
    });

    // Apply the stage's effect
    complaint.status = toStatus;
    // A reassignment ends up as REASSIGNED for the officer who handed it on,
    // which its own branch records below — pushing ASSIGNED here first would
    // log a status the complaint never really sat in.
    if (action !== WORK_ACTIONS.REASSIGN) {
      complaint.statusHistory.push({
        status: toStatus,
        changedAt: new Date(),
        changedBy: req.user._id,
        remarks: `${action.replace(/_/g, ' ')} — ${String(reason).trim()}`,
        fromStatus,
      });
    }

    if (action === WORK_ACTIONS.START_WORK) {
      complaint.assignedTo = complaint.assignedTo || req.user._id;
      complaint.startedAt = complaint.startedAt || new Date();
    }

    if (action === WORK_ACTIONS.COMPLETE) {
      complaint.resolution = {
        remarks: String(reason).trim(),
        actionTaken: remarks ? String(remarks).trim() : 'Completed on site',
        resolvedBy: req.user._id,
        resolvedAt: new Date(),
        gps: hasGeo ? { type: 'Point', coordinates: [lng, lat] } : undefined,
        photograph: photos[0]?.url,
      };
      complaint.resolvedAt = new Date();
      // Attach the stamped evidence to the complaint for the web timeline
      photos.forEach((p) => {
        complaint.attachments.push({
          url: p.url,
          type: 'resolution',
          uploadedBy: req.user._id,
          gps: p.latitude != null ? { latitude: p.latitude, longitude: p.longitude } : undefined,
        });
      });
    }

    if (action === WORK_ACTIONS.REASSIGN) {
      // The officer who passed this on is done with it: record the hand-off on
      // their view of the complaint so it leaves their "My Work" queue and
      // shows in their Resolved tab, then move the work to the new department.
      //
      // The department target is the reassignment; the status records where the
      // complaint sits for the person who forwarded it.
      complaint.department = targetDept._id;
      complaint.assignedTo = undefined;
      complaint.reassignedAt = new Date();
      complaint.reassignedFrom = { department: fromDepartmentId, assignedTo: fromAssigneeId };
      // For the officer who handed it on this work is finished — it moves to
      // their Resolved list and stops counting as theirs to act on.
      complaint.status = COMPLAINT_STATUS.REASSIGNED;
      complaint.statusHistory.push({
        status: COMPLAINT_STATUS.REASSIGNED,
        changedAt: new Date(),
        changedBy: req.user._id,
        remarks: `Reassigned to ${targetDept.name} — ${String(reason).trim()}`,
        fromStatus: fromStatus,
      });
      const counts = complaint.reassignmentCount || 0;
      complaint.reassignmentCount = counts + 1;
    }

    if (action === WORK_ACTIONS.REJECT) {
      // rejectionReason lives on the closure sub-document — set paths
      // individually so mongoose marks them dirty
      if (!complaint.closure) complaint.closure = {};
      complaint.closure.rejected = true;
      complaint.closure.rejectionReason = String(reason).trim();
      if (remarks) complaint.closure.remarks = String(remarks).trim();
      complaint.markModified('closure');
      complaint.rejectedAt = new Date();
    }

    await complaint.save();

    // Audit trail (best-effort — never fail the action for it)
    try {
      await AuditLog.create({
        user: req.user._id,
        action: 'UPDATE',
        module: 'COMPLAINT',
        recordId: complaint._id,
        recordModel: 'Complaint',
        description: `${action} on ${complaint.complaintNumber}: ${String(reason).trim()}`,
        newValue: { action, fromStatus, toStatus, department: targetDept?._id },
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
      });
    } catch (e) {
      logger.warn(`work action audit failed: ${e.message}`);
    }

    // Live update for the control room
    if (global.io) {
      global.io.to(eventRoom(complaint.event)).emit('complaintUpdated', {
        complaintNumber: complaint.complaintNumber,
        status: complaint.status,
        action,
      });
    }

    // "Complete Work" resolves the complaint on the spot — tell the
    // complainant through every channel we have.
    if (action === WORK_ACTIONS.COMPLETE) {
      await notifyComplainantOfResolution(complaint);
    }

    return res.status(200).json({
      success: true,
      message: 'Work stage recorded',
      data: {
        complaint: {
          _id: complaint._id,
          complaintNumber: complaint.complaintNumber,
          status: complaint.status,
        },
        stage: complaint.workLog[complaint.workLog.length - 1],
      },
    });
  } catch (error) {
    logger.error('submitWorkAction failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record the work stage',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
};

// ─────────────────────────────────────────────────────────────────────────
// GIS-tagged asset pins for the live map
//   GET /api/complaints/map-assets/:eventId
//
// Returns every asset whose QR has been GIS-tagged on site (and asset-tagged
// ones too), so the mobile/web map can drop a pin exactly where the staff
// member stood. Also reports how many assets are still untagged, so the map
// legend can show coverage.
// ─────────────────────────────────────────────────────────────────────────
exports.getGisTaggedAssetsForMap = async (req, res) => {
  try {
    const { eventId } = req.params;
    const { department, assetType, q, status } = req.query;
    const Asset = require('../models/Asset');
    const QRCode = require('../models/QRCode');

    const baseQuery = { event: eventId, isDeleted: false };
    if (department) baseQuery.department = department;
    if (assetType) baseQuery.assetType = assetType;
    if (status) baseQuery.status = status;
    if (q) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      baseQuery.$or = [{ name: rx }, { assetId: rx }, { assetNumber: rx }];
    }

    const assets = await Asset.find(baseQuery)
      .select('assetId assetNumber name assetType status location gpsAccuracy gisTag address poleNumber department qrCode photographs')
      .populate('department', 'name code')
      .limit(1000)
      .lean();

    // QRs tagged in the field (may be pole-only / not yet bound to an asset)
    // QRCode has no department field — scope by event (and by asset later)
    const qrQuery = { event: eventId, isDeleted: false, status: 'ACTIVE', 'gisTag.tagged': true };
    const qrCodes = await QRCode.find(qrQuery)
      .select('code poleNumber location gpsAccuracy gisTag label asset')
      .limit(1000)
      .lean();

    const qrByAsset = new Map();
    qrCodes.forEach((qr) => {
      if (qr.asset) qrByAsset.set(String(qr.asset), qr);
    });

    const pins = [];
    const seenQr = new Set();

    assets.forEach((a) => {
      const qr = a.qrCode ? qrByAsset.get(String(a._id)) : null;
      const point = a.location?.coordinates?.length === 2 ? a.location.coordinates
        : (qr?.location?.coordinates?.length === 2 ? qr.location.coordinates : null);
      const tagged = !!(a.gisTag?.tagged || qr?.gisTag?.tagged);
      if (!point || !tagged) return;
      if (qr) seenQr.add(String(qr._id));
      pins.push({
        id: a._id,
        kind: 'ASSET',
        assetId: a.assetId,
        assetNumber: a.assetNumber,
        name: a.name,
        assetType: a.assetType,
        status: a.status,
        poleNumber: a.poleNumber || qr?.poleNumber,
        qrCode: qr?.code || (typeof a.qrCode === 'string' ? a.qrCode : undefined),
        department: a.department?.name || null,
        coordinates: point, // [lng, lat]
        gpsAccuracy: a.gpsAccuracy ?? qr?.gpsAccuracy,
        address: a.gisTag?.address || a.address?.text || qr?.gisTag?.address || qr?.label?.address || null,
        taggedAt: a.gisTag?.taggedAt || qr?.gisTag?.taggedAt || null,
        photograph: a.photographs?.[0]?.url || null,
      });
    });

    // Pole-only QRs that are tagged but not bound to an asset still get a pin
    qrCodes.forEach((qr) => {
      if (!qr.location?.coordinates || qr.location.coordinates.length !== 2) return;
      if (qr.asset && seenQr.has(String(qr._id))) return;
      if (qr.asset) return; // bound asset handled above
      pins.push({
        id: qr._id,
        kind: 'QR_ONLY',
        qrCode: qr.code,
        poleNumber: qr.poleNumber,
        name: qr.poleNumber ? `Pole ${qr.poleNumber}` : 'QR Code',
        assetType: null,
        status: null,
        department: null,
        coordinates: qr.location.coordinates,
        gpsAccuracy: qr.gpsAccuracy,
        address: qr.gisTag?.address || qr.label?.address || null,
        taggedAt: qr.gisTag?.taggedAt || null,
      });
    });

    // Coverage: how many assets in this event are still untagged
    const totalQuery = { event: eventId, isDeleted: false };
    if (department) totalQuery.department = department;
    const totalAssets = await Asset.countDocuments(totalQuery);

    res.json({
      success: true,
      data: {
        pins,
        counts: {
          totalAssets,
          taggedAssets: pins.filter((p) => p.kind === 'ASSET').length,
          taggableQrCodes: pins.filter((p) => p.kind === 'QR_ONLY').length,
          untaggedAssets: Math.max(0, totalAssets - pins.filter((p) => p.kind === 'ASSET').length),
        },
        complaintRadiusMeters: require('../../../shared/constants').COMPLAINT_LOCATION_RADIUS_METERS,
      },
    });
  } catch (error) {
    logger.error('Get GIS-tagged assets for map error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch GIS-tagged assets' });
  }
};
