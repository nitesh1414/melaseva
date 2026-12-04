const mongoose = require('mongoose');
const { ASSET_STATUS } = require('../../../shared/constants');

const assetSchema = new mongoose.Schema({
  assetId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  },
  name: {
    type: String,
    trim: true,
    maxlength: [200, 'Asset name cannot exceed 200 characters'],
  },
  assetType: {
    type: String,
    required: [true, 'Asset type is required'],
    trim: true,
  },
  assetNumber: {
    type: String,
    required: [true, 'Asset number is required'],
    trim: true,
  },
  poleNumber: {
    type: String,
    trim: true,
  },
  qrCode: {
    id: { type: mongoose.Schema.Types.ObjectId, ref: 'QRCode' },
    code: { type: String },
    url: { type: String },
  },
  road: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Road',
  },
  sector: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sector',
  },
  zone: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Zone',
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
  },
  // Location is OPTIONAL at creation — the asset is first registered with a QR
  // code, then GIS-tagged from the mobile app after the QR is pasted on it.
  location: {
    type: {
      type: String,
      enum: ['Point'],
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
    },
  },
  gpsAccuracy: {
    type: Number, // in meters
  },
  gisTag: {
    tagged: { type: Boolean, default: false },
    taggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    taggedAt: { type: Date },
    address: { type: String, trim: true, maxlength: 300 }, // short manual address
  },
  address: {
    text: { type: String, trim: true },
    landmark: { type: String, trim: true },
  },
  description: {
    type: String,
    maxlength: 1000,
  },
  installationDate: {
    type: Date,
  },
  status: {
    type: String,
    enum: Object.values(ASSET_STATUS),
    default: ASSET_STATUS.UNVERIFIED,
  },
  photographs: [{
    url: String,
    thumbnail: String,
    type: { type: String, enum: ['asset', 'survey', 'installation'] },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    gps: {
      latitude: Number,
      longitude: Number,
    },
  }],
  verified: {
    status: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    remarks: { type: String },
  },
  metadata: {
    manufacturer: { type: String },
    model: { type: String },
    capacity: { type: String },
    voltage: { type: String },
    other: { type: mongoose.Schema.Types.Mixed },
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

// Geospatial index - critical for location-based queries (sparse: assets may
// exist without GPS until they are GIS-tagged from the mobile app)
assetSchema.index({ location: '2dsphere' }, { sparse: true });
assetSchema.index({ 'gisTag.tagged': 1 });
assetSchema.index({ assetId: 1 });
assetSchema.index({ assetNumber: 1 });
assetSchema.index({ event: 1, status: 1 });
assetSchema.index({ event: 1, assetType: 1 });
assetSchema.index({ sector: 1 });
assetSchema.index({ road: 1 });
assetSchema.index({ department: 1 });
assetSchema.index({ 'qrCode.code': 1 });
assetSchema.index({ isDeleted: 1 });

module.exports = mongoose.model('Asset', assetSchema);
