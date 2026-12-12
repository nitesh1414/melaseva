const path = require('path');
const dotenv = require('dotenv');
dotenv.config();

// Resolve uploads against the backend root (not process.cwd()) so QR PNGs
// always land in the same /uploads directory the server actually serves,
// regardless of where the process was started from.
const backendRoot = path.join(__dirname, '..', '..');
const uploadDirEnv = process.env.UPLOAD_DIR || './uploads';
const UPLOAD_DIR = path.isAbsolute(uploadDirEnv)
  ? uploadDirEnv
  : path.join(backendRoot, uploadDirEnv);

module.exports = {
  PORT: process.env.PORT || 5000,
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/melaseva',
  JWT_SECRET: process.env.JWT_SECRET || 'mela-seva-dev-secret-key-change-in-production',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'mela-seva-refresh-secret-key',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || 'local', // 'local' or 's3'
  UPLOAD_DIR,
  MAX_FILE_SIZE: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB
  SMS_API_URL: process.env.SMS_API_URL || '',
  SMS_API_KEY: process.env.SMS_API_KEY || '',
  MAP_PROVIDER: process.env.MAP_PROVIDER || 'osm', // 'osm' or 'mapbox'
  MAP_API_KEY: process.env.MAP_API_KEY || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
    : '*',
  NODE_ENV: process.env.NODE_ENV || 'development',
};
