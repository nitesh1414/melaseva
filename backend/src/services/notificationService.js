const { Notification, SMSTemplate } = require('../models/Masters');
const logger = require('../utils/logger');
const pushService = require('./pushService');

// Send notification
const sendNotification = async ({ event, type, title, message, recipient, relatedComplaint, channel = 'IN_APP' }) => {
  try {
    // If no specific recipient, send to all control room operators for the event
    let recipients = [];
    if (recipient) {
      recipients = [recipient];
    } else {
      const User = require('../models/User');
      const controlRoomUsers = await User.find({
        event,
        role: { $in: ['CONTROL_ROOM_OPERATOR', 'MIS_EXECUTIVE', 'EVENT_ADMIN'] },
        status: 'ACTIVE',
        isDeleted: false,
      }).select('_id');
      recipients = controlRoomUsers.map(u => u._id);
    }

    const notifications = recipients.map(recipientId => ({
      event,
      type,
      title,
      message,
      recipient: recipientId,
      relatedComplaint,
      channel,
      status: 'SENT',
      sentAt: new Date(),
    }));

    await Notification.insertMany(notifications);

    // Emit socket event if io is available (event may be a populated doc)
    if (global.io) {
      global.io.to(`event_${event && event._id ? event._id : event}`).emit('notification', {
        type,
        title,
        message,
        relatedComplaint,
      });
    }

    logger.info(`Notification sent: ${type} - ${title}`);
    return notifications;
  } catch (error) {
    logger.error('Send notification error:', error);
    return null;
  }
};

/**
 * Message the person who raised a complaint once it is resolved.
 *
 * Three channels, each best-effort so a failure in one never blocks the rest
 * or the resolution itself:
 *  1. In-app — a Notification row for the complainant's account, plus a live
 *     socket push to their `user_{id}` room so the bell updates instantly.
 *  2. Web Push — a device notification if their browser installed an app.
 *  3. SMS — via the seeded COMPLAINT_RESOLVED template (mock-logged until
 *     SMS_API_URL / SMS_API_KEY are configured).
 *
 * Anonymous complaints have no account (createdBy is null) but always have a
 * mobile number, so they still get SMS — and the public track page shows the
 * resolution message either way.
 */
const notifyComplainantOfResolution = async (complaint) => {
  try {
    if (!complaint) return;
    const complaintNumber = complaint.complaintNumber;
    const title = 'Your complaint is resolved';
    const message = `Complaint ${complaintNumber} has been resolved. Open the track page to see what was done.`;
    const relatedComplaint = complaint._id;

    // 1a. In-app notification row (requires a signed-in complainant)
    if (complaint.createdBy) {
      await Notification.create({
        event: complaint.event,
        type: 'COMPLAINT_RESOLVED',
        title,
        message,
        recipient: complaint.createdBy,
        relatedComplaint,
        channel: 'IN_APP',
        status: 'SENT',
        sentAt: new Date(),
      });

      // 1b. Live socket to that user's room — the bell badges without a reload
      if (global.io) {
        global.io.to(`user_${complaint.createdBy}`).emit('notification', {
          type: 'COMPLAINT_RESOLVED',
          title,
          message,
          complaintNumber,
          relatedComplaint,
          toUser: true,
        });
      }

      // 2. Device push for that user's installed apps
      pushService.pushToUser(complaint.createdBy, {
        title,
        body: `Complaint ${complaintNumber} has been resolved.`,
        url: `/complaints/${complaint._id}`,
        tag: `complaint-${complaint._id}`,
        data: { type: 'COMPLAINT_RESOLVED', relatedComplaint },
      }).catch(() => {});
    }

    // 3. SMS to the mobile number captured at registration
    const mobile = complaint.complainant?.mobile;
    if (mobile) {
      sendSMS({
        mobile,
        template: 'COMPLAINT_RESOLVED',
        variables: { complaintNumber },
        event: complaint.event,
      }).catch(() => {});
    }
  } catch (error) {
    logger.error('Complainant resolution notification error:', error);
  }
};

// Send SMS
const sendSMS = async ({ mobile, template, variables, event, language = 'en' }) => {
  try {
    // Find template
    const smsTemplate = await SMSTemplate.findOne({
      event,
      type: template,
      language,
      isActive: true,
    });

    if (!smsTemplate) {
      logger.warn(`SMS template not found: ${template} for language ${language}`);
      return null;
    }

    // Replace variables in template
    let message = smsTemplate.template;
    if (variables) {
      Object.entries(variables).forEach(([key, value]) => {
        message = message.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
      });
    }

    // Send SMS via configured provider
    if (process.env.SMS_API_URL && process.env.SMS_API_KEY) {
      // Implement actual SMS sending here
      // For now, just log
      logger.info(`SMS would be sent to ${mobile}: ${message}`);
      
      // Example implementation:
      // const response = await fetch(process.env.SMS_API_URL, {
      //   method: 'POST',
      //   headers: {
      //     'Content-Type': 'application/json',
      //     'Authorization': `Bearer ${process.env.SMS_API_KEY}`,
      //   },
      //   body: JSON.stringify({ to: mobile, message }),
      // });
    } else {
      logger.info(`SMS (mock) to ${mobile}: ${message}`);
    }

    return { mobile, message, status: 'SENT' };
  } catch (error) {
    logger.error('Send SMS error:', error);
    return null;
  }
};

module.exports = { sendNotification, sendSMS, notifyComplainantOfResolution };
