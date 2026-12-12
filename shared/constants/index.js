// Complaint Statuses
const COMPLAINT_STATUS = {
  NEW: 'NEW',
  RECEIVED: 'RECEIVED',
  VERIFICATION: 'VERIFICATION',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
  REJECTED: 'REJECTED',
  DUPLICATE: 'DUPLICATE',
  INVALID: 'INVALID',
  REOPENED: 'REOPENED',
  ESCALATED: 'ESCALATED',
  // Handed on to another department. A terminal state for the officer who
  // passed it on: it leaves their queue and shows in their Resolved tab.
  REASSIGNED: 'REASSIGNED',
};

// Complaint Priorities
const COMPLAINT_PRIORITY = {
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
};

// Asset Statuses
const ASSET_STATUS = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  DAMAGED: 'DAMAGED',
  UNDER_MAINTENANCE: 'UNDER_MAINTENANCE',
  REMOVED: 'REMOVED',
  TEMPORARY: 'TEMPORARY',
  VERIFIED: 'VERIFIED',
  UNVERIFIED: 'UNVERIFIED',
};

// Facility Types (default)
const FACILITY_TYPES = [
  'HOSPITAL', 'POLICE_STATION', 'POLICE_POST', 'TOILET',
  'PARKING', 'GHAT', 'SHELTER', 'FIRE_STATION',
  'DRINKING_WATER', 'HELP_CENTRE', 'CONTROL_ROOM',
  'MEDICAL_CENTRE', 'OTHER'
];

// Default Asset Types
const ASSET_TYPES = [
  'ELECTRICAL_POLE', 'ELECTRICAL_LINE', 'TRANSFORMER', 'SUBSTATION',
  'DISTRIBUTION_BOX', 'STREET_LIGHT', 'GENERATOR', 'CONTROL_PANEL',
  'WATER_POINT', 'TOILET', 'SHELTER', 'PARKING',
  'HOSPITAL', 'POLICE_POST', 'FIRE_STATION', 'OTHER'
];

// Default Departments
const DEFAULT_DEPARTMENTS = [
  { name: 'Electricity', code: 'ELEC' },
  { name: 'Water', code: 'WATER' },
  { name: 'Police', code: 'POLICE' },
  { name: 'Medical', code: 'MEDICAL' },
  { name: 'Sanitation', code: 'SANIT' },
  { name: 'Fire', code: 'FIRE' },
  { name: 'Transport', code: 'TRANS' },
  { name: 'Municipal Services', code: 'MUNICIPAL' },
];

// Default Complaint Categories
const DEFAULT_COMPLAINT_CATEGORIES = {
  ELECTRICITY: [
    'Pole damaged', 'Pole leaning', 'Wire broken', 'Wire hanging',
    'No electricity', 'Spark/fire', 'Transformer issue',
    'Street light not working', 'Exposed wire', 'Electrical safety issue'
  ],
  WATER: ['Water leakage', 'No water supply', 'Water contamination', 'Pipe burst'],
  SANITATION: ['Toilet unclean', 'Garbage not collected', 'Drainage blocked', 'Sewage overflow'],
  POLICE: ['Theft', 'Harassment', 'Crowd control', 'Lost person'],
  MEDICAL: ['Medical emergency', 'First aid needed', 'Ambulance required'],
  FIRE: ['Fire hazard', 'Active fire', 'Smoke report'],
  TRANSPORT: ['Parking issue', 'Traffic problem', 'Shuttle delay'],
};

// SLA Default Hours
const SLA_DEFAULTS = {
  CRITICAL: 0.5, // 30 minutes
  HIGH: 1,       // 1 hour
  MEDIUM: 4,     // 4 hours
  LOW: 24,       // 24 hours
};

// Maximum distance (meters) between the reporter's device GPS and the
// GIS-tagged QR/asset location for a public complaint to be accepted.
const COMPLAINT_LOCATION_RADIUS_METERS = 50;

// ── Assigned-work lifecycle (mobile staff app) ───────────────────────────
// The stages a staff member moves an assigned complaint through. Each stage
// requires a reason and at least one photo captured live from the camera
// (stamped with GIS coordinates + asset/complaint info) — no gallery uploads.
const WORK_ACTIONS = {
  START_WORK: 'START_WORK',   // ASSIGNED → IN_PROGRESS
  COMPLETE: 'COMPLETE',       // IN_PROGRESS → RESOLVED
  REASSIGN: 'REASSIGN',       // → ASSIGNED to another department
  REJECT: 'REJECT',           // → REJECTED (with reason)
};

// action → { from: [allowed current statuses], to: resulting status }
const WORK_ACTION_TRANSITIONS = {
  // REASSIGNED is terminal for the officer who handed the work on but initial
  // for the department receiving it, so they can pick it up or reject it.
  START_WORK: { from: ['ASSIGNED', 'REASSIGNED', 'REOPENED', 'ESCALATED'], to: 'IN_PROGRESS' },
  COMPLETE: { from: ['IN_PROGRESS'], to: 'RESOLVED' },
  REASSIGN: { from: ['ASSIGNED', 'REASSIGNED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'], to: 'ASSIGNED' },
  REJECT: { from: ['ASSIGNED', 'REASSIGNED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'], to: 'REJECTED' },
};

// Stages that move a complaint along are the assigned officer's alone: no one
// else starts, finishes or forwards someone else's work. The rule only binds
// once a complaint has an assignee — unassigned work can be picked up by any
// officer with the permission, and whoever starts it becomes the assignee.
// REJECT is deliberately absent: a supervisor must be able to kill an invalid
// complaint no matter who is holding it.
const ASSIGNEE_ONLY_ACTIONS = ['START_WORK', 'COMPLETE', 'REASSIGN'];

// Statuses that mean "the work is finished". Reaching one of these is the
// COMPLETE stage, so the same assignment rule applies whichever endpoint is
// used (work stage, legacy /resolve, or a raw status change).
const COMPLETION_STATUSES = ['RESOLVED', 'COMPLETED'];

// Photo options for the stamped evidence images
const WORK_PHOTO_OPTIONS = {
  WIDTH: 1080,
  HEIGHT: 1080,
  QUALITY: 0.75,
  MAX_PHOTOS: 3,
  MIN_PHOTOS: 1,
};


// Supported Languages
const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
];

// Notification Types
const NOTIFICATION_TYPES = {
  COMPLAINT_REGISTERED: 'COMPLAINT_REGISTERED',
  COMPLAINT_ASSIGNED: 'COMPLAINT_ASSIGNED',
  COMPLAINT_STATUS_CHANGE: 'COMPLAINT_STATUS_CHANGE',
  COMPLAINT_RESOLVED: 'COMPLAINT_RESOLVED',
  COMPLAINT_CLOSED: 'COMPLAINT_CLOSED',
  COMPLAINT_REOPENED: 'COMPLAINT_REOPENED',
  SLA_WARNING: 'SLA_WARNING',
  SLA_BREACH: 'SLA_BREACH',
};

module.exports = {
  COMPLAINT_STATUS,
  COMPLAINT_PRIORITY,
  ASSET_STATUS,
  FACILITY_TYPES,
  ASSET_TYPES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_COMPLAINT_CATEGORIES,
  SLA_DEFAULTS,
  COMPLAINT_LOCATION_RADIUS_METERS,
  WORK_ACTIONS,
  WORK_ACTION_TRANSITIONS,
  ASSIGNEE_ONLY_ACTIONS,
  COMPLETION_STATUSES,
  WORK_PHOTO_OPTIONS,
  SUPPORTED_LANGUAGES,
  NOTIFICATION_TYPES,
};
