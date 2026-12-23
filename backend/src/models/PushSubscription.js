const mongoose = require('mongoose');

/**
 * One row per browser/device that opted into Web Push.
 *
 * `origin` is recorded so a push payload can deep-link back into the app that
 * subscribed (the admin panel and the staff PWA are separate installs on the
 * same API). Subscriptions that expire are pruned by pushService on 404/410.
 */
const pushSubscriptionSchema = new mongoose.Schema(
  {
    endpoint: { type: String, required: true, unique: true, trim: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', index: true },
    origin: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
