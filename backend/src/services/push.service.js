import webpush from 'web-push';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

// VAPID keys - generate if not set
let vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY || '',
  privateKey: process.env.VAPID_PRIVATE_KEY || '',
};

// Initialize web-push
const initializeWebPush = () => {
  // Generate keys if not set
  if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
    const generatedKeys = webpush.generateVAPIDKeys();
    vapidKeys = generatedKeys;
    logger.info('[Push] Generated VAPID keys. Add these to your .env file:');
    logger.info(`VAPID_PUBLIC_KEY=${generatedKeys.publicKey}`);
    logger.info(`VAPID_PRIVATE_KEY=${generatedKeys.privateKey}`);
  }

  webpush.setVapidDetails(
    `mailto:${process.env.VAPID_EMAIL || 'support@anmka.com'}`,
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );

  logger.info('[Push] Web Push initialized successfully');
};

// Get VAPID public key
const getVapidPublicKey = () => {
  return vapidKeys.publicKey;
};

// Subscribe a user to push notifications
const subscribe = async (userId, companyId, subscription, userAgent) => {
  try {
    const { endpoint, keys } = subscription;
    
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      throw new Error('Invalid subscription data');
    }

    // Check if subscription already exists
    const existingSubscription = await prisma.pushSubscription.findUnique({
      where: { endpoint },
    });

    if (existingSubscription) {
      // Update existing subscription
      await prisma.pushSubscription.update({
        where: { endpoint },
        data: {
          userId,
          companyId,
          p256dh: keys.p256dh,
          auth: keys.auth,
          userAgent,
          isActive: true,
          updatedAt: new Date(),
        },
      });
      logger.info(`[Push] Updated subscription for user ${userId}`);
    } else {
      // Create new subscription
      await prisma.pushSubscription.create({
        data: {
          userId,
          companyId,
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          userAgent,
          isActive: true,
        },
      });
      logger.info(`[Push] Created new subscription for user ${userId}`);
    }

    return { success: true };
  } catch (error) {
    logger.error('[Push] Error subscribing:', error);
    throw error;
  }
};

// Unsubscribe a user from push notifications
const unsubscribe = async (endpoint) => {
  try {
    await prisma.pushSubscription.update({
      where: { endpoint },
      data: { isActive: false },
    });
    logger.info(`[Push] Unsubscribed endpoint`);
    return { success: true };
  } catch (error) {
    logger.error('[Push] Error unsubscribing:', error);
    throw error;
  }
};

// Send push notification to a user
const sendToUser = async (userId, payload) => {
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        userId,
        isActive: true,
      },
    });

    if (subscriptions.length === 0) {
      logger.warn(`[Push] No active subscriptions for user ${userId}`);
      return { success: false, reason: 'no_subscriptions' };
    }

    const results = await Promise.allSettled(
      subscriptions.map(sub => sendNotification(sub, payload))
    );

    const successful = results.filter(r => r.status === 'fulfilled').length;
    logger.info(`[Push] Sent to ${successful}/${subscriptions.length} devices for user ${userId}`);

    return { success: true, sent: successful, total: subscriptions.length };
  } catch (error) {
    logger.error('[Push] Error sending to user:', error);
    throw error;
  }
};

// Send push notification to a company (all users)
const sendToCompany = async (companyId, payload) => {
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        companyId,
        isActive: true,
      },
    });

    if (subscriptions.length === 0) {
      logger.warn(`[Push] No active subscriptions for company ${companyId}`);
      return { success: false, reason: 'no_subscriptions' };
    }

    const results = await Promise.allSettled(
      subscriptions.map(sub => sendNotification(sub, payload))
    );

    const successful = results.filter(r => r.status === 'fulfilled').length;
    logger.info(`[Push] Sent to ${successful}/${subscriptions.length} devices for company ${companyId}`);

    return { success: true, sent: successful, total: subscriptions.length };
  } catch (error) {
    logger.error('[Push] Error sending to company:', error);
    throw error;
  }
};

// Send notification to a specific subscription
const sendNotification = async (subscription, payload) => {
  try {
    const pushSubscription = {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      },
    };

    const notificationPayload = JSON.stringify({
      title: payload.title || 'أنمكا',
      body: payload.body || '',
      icon: payload.icon || '/logo.png',
      badge: payload.badge || '/logo.png',
      tag: payload.tag || 'notification',
      data: payload.data || {},
    });

    await webpush.sendNotification(pushSubscription, notificationPayload);

    // Update last used
    await prisma.pushSubscription.update({
      where: { id: subscription.id },
      data: { lastUsedAt: new Date() },
    });

    return { success: true };
  } catch (error) {
    logger.error(`[Push] Error sending notification:`, error.message);

    // If subscription is expired or invalid, deactivate it
    if (error.statusCode === 410 || error.statusCode === 404) {
      try {
        await prisma.pushSubscription.update({
          where: { id: subscription.id },
          data: { isActive: false },
        });
        logger.info(`[Push] Deactivated invalid subscription ${subscription.id}`);
      } catch (e) {
        // Ignore errors when deactivating
      }
    }

    throw error;
  }
};

// Send order notification
const sendOrderNotification = async (companyId, order) => {
  const payload = {
    title: '🛒 طلب جديد!',
    body: `طلب جديد من ${order.customerName || 'عميل'} - ${order.total} ${order.currency}`,
    icon: '/logo.png',
    badge: '/logo.png',
    tag: `order-${order.id}`,
    data: {
      url: `/dashboard/orders/${order.id}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      type: 'new_order',
    },
  };

  return sendToCompany(companyId, payload);
};

// Send message notification
const sendMessageNotification = async (companyId, conversation, message) => {
  const payload = {
    title: '💬 رسالة جديدة',
    body: `${conversation.userName || 'عميل'}: ${message.content.substring(0, 100)}${message.content.length > 100 ? '...' : ''}`,
    icon: '/logo.png',
    badge: '/logo.png',
    tag: `message-${conversation.id}`,
    data: {
      url: `/dashboard/conversations/${conversation.id}`,
      conversationId: conversation.id,
      type: 'new_message',
    },
  };

  return sendToCompany(companyId, payload);
};

// Broadcast notification to all active subscriptions
const broadcast = async (payload) => {
  try {
    const subscriptions = await prisma.pushSubscription.findMany({
      where: { isActive: true },
    });

    const results = await Promise.allSettled(
      subscriptions.map(sub => sendNotification(sub, payload))
    );

    const successful = results.filter(r => r.status === 'fulfilled').length;
    logger.info(`[Push] Broadcast sent to ${successful}/${subscriptions.length} devices`);

    return { success: true, sent: successful, total: subscriptions.length };
  } catch (error) {
    logger.error('[Push] Error broadcasting:', error);
    throw error;
  }
};

// Broadcast notification with logging and stats
const broadcastWithLog = async (payload, sentBy = null) => {
  try {
    // Create log entry
    const logEntry = await prisma.pushNotificationLog.create({
      data: {
        title: payload.title || 'Notification',
        titleAr: payload.titleAr || payload.title,
        body: payload.body || '',
        bodyAr: payload.bodyAr || payload.body,
        icon: payload.icon || '/logo.png',
        url: payload.data?.url || null,
        targetType: payload.targetType || 'all',
        targetId: payload.targetId || null,
        status: 'sending',
        sentBy,
        startedAt: new Date(),
        metadata: JSON.stringify({
          tag: payload.tag,
          data: payload.data,
        }),
      },
    });

    // Get subscriptions based on target type
    let where = { isActive: true };
    if (payload.targetType === 'company' && payload.targetId) {
      where.companyId = payload.targetId;
    } else if (payload.targetType === 'user' && payload.targetId) {
      where.userId = payload.targetId;
    }

    const subscriptions = await prisma.pushSubscription.findMany({ where });

    const totalSubscribers = subscriptions.length;
    let totalSent = 0;
    let totalFailed = 0;

    // Send notifications in batches for better performance
    const batchSize = 100;
    for (let i = 0; i < subscriptions.length; i += batchSize) {
      const batch = subscriptions.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map(sub => sendNotification(sub, payload))
      );

      totalSent += results.filter(r => r.status === 'fulfilled').length;
      totalFailed += results.filter(r => r.status === 'rejected').length;
    }

    // Update log entry with results
    await prisma.pushNotificationLog.update({
      where: { id: logEntry.id },
      data: {
        totalSubscribers,
        totalSent,
        totalFailed,
        status: 'completed',
        completedAt: new Date(),
      },
    });

    logger.info(`[Push] Broadcast completed: ${totalSent}/${totalSubscribers} sent, ${totalFailed} failed`);

    return {
      success: true,
      logId: logEntry.id,
      totalSubscribers,
      sent: totalSent,
      failed: totalFailed,
    };
  } catch (error) {
    logger.error('[Push] Error broadcasting with log:', error);
    throw error;
  }
};

// Get push notification stats
const getStats = async () => {
  try {
    const [totalSubscribers, activeSubscribers, recentLogs, totalNotifications] = await Promise.all([
      prisma.pushSubscription.count(),
      prisma.pushSubscription.count({ where: { isActive: true } }),
      prisma.pushNotificationLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.pushNotificationLog.count(),
    ]);

    // Get subscription stats by company
    const companyStats = await prisma.pushSubscription.groupBy({
      by: ['companyId'],
      where: { isActive: true },
      _count: true,
    });

    // Calculate total sent notifications
    const sentStats = await prisma.pushNotificationLog.aggregate({
      _sum: {
        totalSent: true,
        totalFailed: true,
      },
    });

    return {
      subscribers: {
        total: totalSubscribers,
        active: activeSubscribers,
        byCompany: companyStats,
      },
      notifications: {
        total: totalNotifications,
        totalSent: sentStats._sum.totalSent || 0,
        totalFailed: sentStats._sum.totalFailed || 0,
      },
      recentLogs,
    };
  } catch (error) {
    logger.error('[Push] Error getting stats:', error);
    throw error;
  }
};

// Get notification logs with pagination
const getLogs = async (page = 1, limit = 20) => {
  try {
    const skip = (page - 1) * limit;
    
    const [logs, total] = await Promise.all([
      prisma.pushNotificationLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.pushNotificationLog.count(),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  } catch (error) {
    logger.error('[Push] Error getting logs:', error);
    throw error;
  }
};

export const pushService = {
  initializeWebPush,
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  sendToUser,
  sendToCompany,
  sendOrderNotification,
  sendMessageNotification,
  broadcast,
  broadcastWithLog,
  getStats,
  getLogs,
};
