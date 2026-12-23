const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { authorize } = require('../middleware/authorization');
const {
  createEvent, getEvents, getEvent, updateEvent, deleteEvent,
} = require('../controllers/eventController');
const Event = require('../models/Event');
const logger = require('../utils/logger');

// Public: current active event (used by mobile app / public forms before login)
router.get('/public/active', async (req, res) => {
  try {
    const event = await Event.findOne({ status: 'ACTIVE', isDeleted: false })
      .select('name code startDate endDate location contactInfo')
      .sort({ startDate: -1 });
    res.json({ success: true, data: event });
  } catch (error) {
    logger.error('Public active event error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch active event' });
  }
});

router.post('/', authenticate, authorize('event:manage'), createEvent);
router.get('/', authenticate, getEvents);
router.get('/:id', authenticate, getEvent);
router.put('/:id', authenticate, authorize('event:manage'), updateEvent);
router.delete('/:id', authenticate, authorize('event:manage'), deleteEvent);

module.exports = router;
