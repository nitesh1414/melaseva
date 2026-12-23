const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const logger = require('../utils/logger');

/**
 * Web Push (VAPID) delivery.
 *
 * Everything is env-gated: without VAPID keys the service is a logged no-op so
 * dev and sandboxes run cleanly. Delivery failures are non-fatal by design —
 * a push that cannot be delivered must never break the complaint transaction
 * that triggered it. Expired subscriptions (404/410 from the push service) are
 * deleted so the table does not accumulate dead endpoints.
 */

let configured = false;
let warned = false;

function ensureConfigured() {
  if (configured) return true;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    if (!warned) {
      warned = true;
      logger.warn(
        'Web Push disabled: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY not set (run `npx web-push generate-vapid-keys`)'
      );
    }
    return false;
  }
  try {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:admin@melaseva.local',
      publicKey,
      privateKey
    );
    configured = true;
    return true;
  } catch (error) {
    logger.error('Web Push VAPID configuration failed:', error);
    return false;
  }
}

const getPublicKey = () => (ensureConfigured() ? process.env.VAPID_PUBLIC_KEY : null);

/** Store (or refresh) a browser subscription for the logged-in user. */
async function saveSubscription(subscription, { user = null, event = null, origin = '', userAgent = '' } = {}) {
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return null;
  }
  return PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        keys: subscription.keys,
        user,
        event,
        origin,
        userAgent,
        lastSeenAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function removeSubscription(endpoint) {
  return PushSubscription.deleteOne({ endpoint });
}

/** Fire-and-forget delivery to one subscription; prunes dead ones. */
async function deliver(subscription, payload) {
  if (!ensureConfigured()) return { ok: false, reason: 'not-configured' };
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      JSON.stringify(payload)
    );
    return { ok: true };
  } catch (error) {
    const status = error?.statusCode;
    if (status === 404 || status === 410) {
      await PushSubscription.deleteOne({ endpoint: subscription.endpoint }).catch(() => {});
      logger.info(`Pruned expired push subscription: ${subscription.endpoint.slice(0, 60)}…`);
      return { ok: false, reason: 'expired' };
    }
    // 429 / 5xx are transient — leave the row alone.
    logger.warn(`Push delivery failed (${status || error?.message}): ${subscription.endpoint.slice(0, 60)}…`);
    return { ok: false, reason: 'transient' };
  }
}

async function fanOut(subscriptions, payload) {
  if (!subscriptions.length) return { sent: 0, total: 0 };
  const results = await Promise.allSettled(subscriptions.map((sub) => deliver(sub, payload)));
  const sent = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
  return { sent, total: subscriptions.length };
}

/** Push to every device that installed an app for this event (staff). */
async function pushToEvent(event, payload) {
  try {
    const subs = await PushSubscription.find(event ? { event } : {});
    return await fanOut(subs, payload);
  } catch (error) {
    logger.error('pushToEvent error:', error);
    return { sent: 0, total: 0 };
  }
}

/** Push to every device belonging to one user (e.g. the complainant). */
async function pushToUser(userId, payload) {
  try {
    if (!userId) return { sent: 0, total: 0 };
    const subs = await PushSubscription.find({ user: userId });
    return await fanOut(subs, payload);
  } catch (error) {
    logger.error('pushToUser error:', error);
    return { sent: 0, total: 0 };
  }
}

module.exports = {
  getPublicKey,
  saveSubscription,
  removeSubscription,
  pushToEvent,
  pushToUser,
};
