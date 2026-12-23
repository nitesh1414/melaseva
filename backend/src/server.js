const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const morgan = require('morgan');
const path = require('path');
const rateLimit = require('express-rate-limit');
const fs = require('fs');

const config = require('./config');
const connectDB = require('./config/database');
const logger = require('./utils/logger');
const { syncAssetQRs } = require('./utils/qrHelper');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Create Express app
const app = express();
const server = http.createServer(app);

// Socket.IO
const io = new Server(server, {
  cors: {
    origin: config.CORS_ORIGIN,
    methods: ['GET', 'POST'],
  },
});

// Make io accessible to controllers
global.io = io;

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin: config.CORS_ORIGIN,
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(mongoSanitize());
app.use(hpp());

// Logging
if (config.NODE_ENV !== 'test') {
  app.use(morgan('combined', {
    stream: { write: (message) => logger.info(message.trim()) },
  }));
}

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
  // Skip rate limiting for authenticated API routes (have their own limits)
  skip: (req) => req.headers.authorization,
});
app.use('/api/', limiter);

// Stricter rate limit for PUBLIC (unauthenticated) complaint endpoints only
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
// Apply only to public complaint routes, not dashboard/map/etc.
app.use('/api/complaints/track', publicLimiter);
app.use('/api/complaints', (req, res, next) => {
  // Only rate-limit unauthenticated requests (public complaint creation)
  if (req.headers.authorization) return next();
  return publicLimiter(req, res, next);
});

// Serve uploaded files
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Ensure upload subdirectories exist
['complaints', 'assets', 'profiles', 'qr-codes', 'imports'].forEach(dir => {
  const dirPath = path.join(uploadsDir, dir);
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
});

// API responses must never be cached (browser or proxy) — a stale asset / QR
// list is exactly what makes a freshly generated QR look "not listed".
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  next();
});

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/translate', require('./routes/translateRoutes'));
app.use('/api/complaints', require('./routes/complaintRoutes'));
app.use('/api/assets', require('./routes/assetRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/events', require('./routes/eventRoutes'));
app.use('/api/facilities', require('./routes/facilityRoutes'));
app.use('/api/qr-codes', require('./routes/qrCodeRoutes'));
app.use('/api/feedback', require('./routes/feedbackRoutes'));
app.use('/api/masters', require('./routes/masterRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

// Favicon — suppress 404 noise from browsers
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Mela Seva API is running',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      login: 'POST /api/auth/login',
      complaints: '/api/complaints',
      assets: '/api/assets',
      facilities: '/api/facilities',
    },
    frontend: 'http://localhost:5173',
  });
});

// /api base — health check
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Mela Seva API is running',
    version: '1.0.0',
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Mela Seva API is running',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  logger.info(`Socket connected: ${socket.id}`);

  socket.on('join_event', (eventId) => {
    const id = eventId && eventId._id ? eventId._id : eventId;
    if (!id) return;
    socket.join(`event_${id}`);
    logger.info(`Socket ${socket.id} joined event_${id}`);
  });

  socket.on('join_complaint', (complaintId) => {
    socket.join(`complaint_${complaintId}`);
  });

  socket.on('leave_event', (eventId) => {
    const id = eventId && eventId._id ? eventId._id : eventId;
    if (id) socket.leave(`event_${id}`);
  });

  // Per-user room — lets a signed-in user receive messages addressed to them
  // alone (e.g. "your complaint was resolved") wherever they are in the app.
  socket.on('join_user', (userId) => {
    if (!userId) return;
    socket.join(`user_${userId}`);
    logger.info(`Socket ${socket.id} joined user_${userId}`);
  });

  socket.on('leave_user', (userId) => {
    if (userId) socket.leave(`user_${userId}`);
  });

  socket.on('disconnect', () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
});

// Error handling
app.use(notFound);
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Self-heal QR codes once at startup: backfill QRs for assets that lack
    // one (e.g. seeded / legacy data) and remove orphan QRs, so QR Code
    // Management always lists every asset's QR. Runs in the background.
    syncAssetQRs()
      .then((r) => {
        if (r.created || r.repaired || r.orphansRemoved) {
          logger.info(`Startup QR sync: ${r.created} generated, ${r.repaired} links repaired, ${r.orphansRemoved} orphans removed`);
        }
      })
      .catch((err) => logger.error('Startup QR sync failed:', err));

    // Start server
    server.listen(config.PORT, '0.0.0.0', () => {
      logger.info(`Mela Seva API server running on port ${config.PORT}`);
      logger.info(`Environment: ${config.NODE_ENV}`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = { app, server, io };
