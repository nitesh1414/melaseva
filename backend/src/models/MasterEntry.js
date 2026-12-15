const mongoose = require('mongoose');

/**
 * Generic master entries used to manage every "select option" in the system.
 *
 * Types:
 *   ASSET_TYPE      → asset type dropdown (web + mobile)
 *   FACILITY_TYPE   → facility type dropdown
 *   AMENITY         → facility amenities multi-select
 *   ASSET_CATEGORY  → optional asset grouping
 *
 * Entries with no `event` are GLOBAL defaults (available to all events);
 * entries with an `event` belong to that event only.
 */
const MASTER_TYPES = ['ASSET_TYPE', 'FACILITY_TYPE', 'AMENITY', 'ASSET_CATEGORY'];

const masterEntrySchema = new mongoose.Schema({
  type: {
    type: String,
    enum: MASTER_TYPES,
    required: [true, 'Master type is required'],
    index: true,
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: 100,
  },
  nameHi: {
    type: String,
    trim: true,
    maxlength: 100,
  },
  code: {
    type: String,
    trim: true,
    uppercase: true,
    maxlength: 40,
  },
  // Optional event scope — null/undefined means global default
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    default: null,
  },
  description: {
    type: String,
    maxlength: 300,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  sortOrder: {
    type: Number,
    default: 0,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

masterEntrySchema.index({ type: 1, event: 1, isActive: 1 });
masterEntrySchema.index({ type: 1, code: 1, event: 1 });

module.exports = mongoose.model('MasterEntry', masterEntrySchema);
module.exports.MASTER_TYPES = MASTER_TYPES;
