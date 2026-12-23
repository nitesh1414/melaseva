const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const pushService = require('../services/pushService');
const logger = require('../utils/logger');

// GET /api/notifications/public-key — no auth: a page may show the install /
// enable-notifications prompt before anyone signs in (the prompt itself only
// ever fires after a user gesture).
router.get('/public-key', (req, res) => {
  const publicKey = pushService.getPublicKey();
  res.json({ success: true, data: { publicKey, enabled: !!publicKey } });
});

// POST /api/notifications/subscribe — register this browser for push.
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    const subscription = req.body?.subscription;
    if (!subscription?.endpoint) {
      return res.status(400).json({ success: false, message: 'subscription.endpoint is required' });
    }
    const doc = await pushService.saveSubscription(subscription, {
      user: req.user._id,
      event: req.user.event || null,
      origin: req.body.origin || '',
      userAgent: (req.headers['user-agent'] || '').slice(0, 300),
    });
    res.json({ success: true, data: { id: doc?._id, enabled: !!pushService.getPublicKey() } });
  } catch (error) {
    logger.error('Push subscribe error:', error);
    res.status(500).json({ success: false, message: 'Failed to save push subscription' });
  }
});

// DELETE /api/notifications/subscribe — opt this device out.
router.delete('/subscribe', authenticate, async (req, res) => {
  try {
    const endpoint = req.body?.endpoint || req.query.endpoint;
    if (!endpoint) {
      return res.status(400).json({ success: false, message: 'endpoint is required' });
    }
    await pushService.removeSubscription(endpoint);
    res.json({ success: true });
  } catch (error) {
    logger.error('Push unsubscribe error:', error);
    res.status(500).json({ success: false, message: 'Failed to remove push subscription' });
  }
});

module.exports = router;
