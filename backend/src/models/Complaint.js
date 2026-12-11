const mongoose = require('mongoose');
const { COMPLAINT_STATUS, COMPLAINT_PRIORITY } = require('../../../shared/constants');

const complaintSchema = new mongoose.Schema({
  complaintNumber: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
  },
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
  },
  asset: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Asset',
  },
  facility: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Facility',
  },
  complainant: {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true,
  },
  category: {
    type: String,
    required: [true, 'Complaint category is required'],
    trim: true,
  },
  subCategory: {
    type: String,
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Complaint description is required'],
    maxlength: 5000,
  },
  priority: {
    type: String,
    enum: Object.values(COMPLAINT_PRIORITY),
    default: COMPLAINT_PRIORITY.MEDIUM,
  },
  status: {
    type: String,
    enum: Object.values(COMPLAINT_STATUS),
    default: COMPLAINT_STATUS.NEW,
  },
  // GeoJSON Point [longitude, latitude].
  // `type` must have NO default: a complaint filed without GPS would then be
  // stored as { type: 'Point' } with no coordinates, which MongoDB's 2dsphere
  // index rejects ("Can't extract geo keys") and the insert fails with a 500.
  // Leaving it undefined keeps the whole field out of the document.
  location: {
    type: {
      type: String,
      enum: ['Point'],
      default: undefined,
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      default: undefined,
    },
  },
  // Proximity verification against the GIS-tagged QR/asset location (50 m rule)
  locationVerified: {
    type: Boolean,
    default: false,
  },
  locationVerification: {
    distanceMeters: { type: Number },
    radiusMeters: { type: Number },
    checkedAt: { type: Date },
    method: { type: String }, // 'QR_GIS_MATCH'
    taggedCoordinates: { type: [Number] }, // [lng, lat] of the GIS tag
    reporterCoordinates: { type: [Number] }, // [lng, lat] of the device GPS
    reason: { type: String }, // why not verified: NO_ASSET | ASSET_NOT_TAGGED | NO_REPORTER_GPS | OUT_OF_RANGE
  },
  address: {
    road: { type: mongoose.Schema.Types.ObjectId, ref: 'Road' },
    sector: { type: mongoose.Schema.Types.ObjectId, ref: 'Sector' },
    zone: { type: mongoose.Schema.Types.ObjectId, ref: 'Zone' },
    text: { type: String },
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  assignedAt: {
    type: Date,
  },
  assignedRemarks: {
    type: String,
  },
  sla: {
    deadline: { type: Date },
    breached: { type: Boolean, default: false },
    breachedAt: { type: Date },
    hours: { type: Number },
    warnings: [{
      sentAt: { type: Date, default: Date.now },
      percentReached: Number,
    }],
  },
  attachments: [{
    url: String,
    thumbnail: String,
    type: { type: String, enum: ['complaint', 'resolution', 'evidence'] },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedAt: { type: Date, default: Date.now },
    gps: {
      latitude: Number,
      longitude: Number,
    },
  }],
  statusHistory: [{
    status: {
      type: String,
      enum: Object.values(COMPLAINT_STATUS),
    },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    remarks: { type: String },
    fromStatus: { type: String },
  }],
  // Timestamps for the assigned-work lifecycle (set by the mobile work flow)
  startedAt: { type: Date },
  reassignedAt: { type: Date },
  rejectedAt: { type: Date },
  reassignmentCount: { type: Number, default: 0 },
  // Who held the work before it was handed on — lets the previous officer see
  // it in their Resolved list and lets the new department see where it came
  // from. Never used for authorisation.
  reassignedFrom: {
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },

  // ── Assigned-work lifecycle log (mobile staff app) ──────────────────
  // One entry per stage the assignee moves the complaint through. Every entry
  // carries the reason, the actor, the device GPS and the camera-captured
  // evidence photos (each already stamped with GIS + asset info on the image).
  workLog: [{
    action: {
      type: String,
      enum: ['START_WORK', 'COMPLETE', 'REASSIGN', 'REJECT'],
      required: true,
    },
    reason: { type: String, required: true, trim: true }, // why this stage
    remarks: { type: String }, // optional extra note
    fromStatus: { type: String },
    toStatus: { type: String },
    // Reassignment target (REASSIGN only)
    toDepartment: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    // Where the action was performed (device GPS at the time)
    geo: {
      latitude: { type: Number },
      longitude: { type: Number },
      accuracy: { type: Number },
    },
    distanceToTagMeters: { type: Number }, // how far the staff member was from the QR tag
    // Camera-captured, stamp-baked evidence
    photos: [{
      url: { type: String },
      capturedAt: { type: Date, default: Date.now },
      latitude: { type: Number },
      longitude: { type: Number },
      accuracy: { type: Number },
      address: { type: String },
      source: { type: String, default: 'CAMERA' }, // camera only — never gallery
    }],
    actedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actedAt: { type: Date, default: Date.now },
  }],

  resolution: {
    remarks: { type: String },
    actionTaken: { type: String },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: { type: Date },
    gps: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] },
    },
    photograph: { type: String },
  },
  closure: {
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    remarks: { type: String },
    rejected: { type: Boolean, default: false },
    rejectionReason: { type: String },
  },
  source: {
    type: String,
    enum: ['QR_SCAN', 'WEB', 'MOBILE', 'PHONE', 'WALK_IN'],
    default: 'WEB',
  },
  isDuplicate: {
    type: Boolean,
    default: false,
  },
  duplicateOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Complaint',
  },
  feedback: {
    rating: { type: Number, min: 1, max: 5 },
    comments: { type: String },
    submittedAt: { type: Date },
  },
  tags: [{ type: String }],
  metadata: {
    userAgent: { type: String },
    ipAddress: { type: String },
    language: { type: String, default: 'en' },
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
}, {
  timestamps: true,
});

// Indexes
complaintSchema.index({ complaintNumber: 1 });
complaintSchema.index({ event: 1, status: 1 });
complaintSchema.index({ event: 1, department: 1 });
complaintSchema.index({ assignedTo: 1, status: 1 });
complaintSchema.index({ 'complainant.mobile': 1 });
// Last line of defence for the 2dsphere index: a location that is not a
// complete Point with two finite numbers can never be written, otherwise the
// whole insert fails. Drop it instead of failing the complaint.
complaintSchema.pre('save', function dropInvalidLocation(next) {
  const loc = this.location;
  const coords = loc && loc.coordinates;
  const valid = loc && loc.type === 'Point' &&
    Array.isArray(coords) && coords.length === 2 &&
    Number.isFinite(coords[0]) && Number.isFinite(coords[1]) &&
    !(coords[0] === 0 && coords[1] === 0);
  if (!valid) {
    this.location = undefined;
  }
  next();
});

complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ event: 1, createdAt: -1 });
complaintSchema.index({ asset: 1 });
complaintSchema.index({ priority: 1 });
complaintSchema.index({ 'sla.deadline': 1 });
complaintSchema.index({ isDeleted: 1 });

// Virtual fields
complaintSchema.virtual('isOverdue').get(function() {
  if (!this.sla || !this.sla.deadline) return false;
  if (['RESOLVED', 'CLOSED', 'REJECTED', 'INVALID'].includes(this.status)) return false;
  return new Date() > this.sla.deadline;
});

complaintSchema.virtual('resolutionTime').get(function() {
  if (!this.resolution || !this.resolution.resolvedAt) return null;
  return (this.resolution.resolvedAt - this.createdAt) / (1000 * 60 * 60); // hours
});

module.exports = mongoose.model('Complaint', complaintSchema);
