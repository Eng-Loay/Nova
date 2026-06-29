import express from 'express';
import { pushService } from '../services/push.service.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';
import { logger } from '../config/logger.js';

const router = express.Router();

// Get VAPID public key (no auth required)
router.get('/vapid-public-key', (req, res) => {
  try {
    const publicKey = pushService.getVapidPublicKey();
    res.json({ publicKey });
  } catch (error) {
    logger.error('[Push Route] Error getting VAPID key:', error);
    res.status(500).json({ error: 'Failed to get VAPID key' });
  }
});

// Subscribe to push notifications
router.post('/subscribe', authenticate, async (req, res) => {
  try {
    const { subscription } = req.body;
    const userId = req.user.id;
    const companyId = req.user.companyId;
    const userAgent = req.headers['user-agent'];

    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ error: 'Invalid subscription data' });
    }

    await pushService.subscribe(userId, companyId, subscription, userAgent);
    
    logger.info(`[Push Route] User ${userId} subscribed to push notifications`);
    res.json({ success: true, message: 'Subscribed successfully' });
  } catch (error) {
    logger.error('[Push Route] Error subscribing:', error);
    res.status(500).json({ error: 'Failed to subscribe' });
  }
});

// Unsubscribe from push notifications
router.post('/unsubscribe', authenticate, async (req, res) => {
  try {
    const { endpoint } = req.body;

    if (!endpoint) {
      return res.status(400).json({ error: 'Endpoint is required' });
    }

    await pushService.unsubscribe(endpoint);
    
    logger.info(`[Push Route] Unsubscribed endpoint`);
    res.json({ success: true, message: 'Unsubscribed successfully' });
  } catch (error) {
    logger.error('[Push Route] Error unsubscribing:', error);
    res.status(500).json({ error: 'Failed to unsubscribe' });
  }
});

// Test push notification (for development)
router.post('/test', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;
    
    const result = await pushService.sendToUser(userId, {
      title: '🔔 إشعار تجريبي',
      body: 'هذا إشعار تجريبي من أنمكا. الإشعارات تعمل بشكل صحيح!',
      data: {
        url: '/dashboard/overview',
        type: 'test',
      },
    });

    res.json({ success: true, result });
  } catch (error) {
    logger.error('[Push Route] Error sending test notification:', error);
    res.status(500).json({ error: 'Failed to send test notification' });
  }
});

// =====================================================
// Admin Routes for Push Notifications
// =====================================================

// Get push notification stats (Admin only)
router.get('/admin/stats', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const stats = await pushService.getStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    logger.error('[Push Route] Error getting stats:', error);
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Get push notification logs (Admin only)
router.get('/admin/logs', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    
    const result = await pushService.getLogs(page, limit);
    res.json({ success: true, data: result });
  } catch (error) {
    logger.error('[Push Route] Error getting logs:', error);
    res.status(500).json({ error: 'Failed to get logs' });
  }
});

// Broadcast push notification (Admin only)
router.post('/admin/broadcast', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const { title, titleAr, body, bodyAr, url, targetType, targetId, icon } = req.body;

    if (!title || !body) {
      return res.status(400).json({ error: 'Title and body are required' });
    }

    const payload = {
      title,
      titleAr: titleAr || title,
      body,
      bodyAr: bodyAr || body,
      icon: icon || '/logo.png',
      badge: '/logo.png',
      tag: `broadcast-${Date.now()}`,
      targetType: targetType || 'all',
      targetId: targetId || null,
      data: {
        url: url || '/dashboard/overview',
        type: 'broadcast',
        timestamp: Date.now(),
      },
    };

    const result = await pushService.broadcastWithLog(payload, req.user.id);

    logger.info(`[Push Route] Admin ${req.user.id} broadcasted notification: ${result.sent}/${result.totalSubscribers} sent`);
    
    res.json({
      success: true,
      data: {
        logId: result.logId,
        totalSubscribers: result.totalSubscribers,
        sent: result.sent,
        failed: result.failed,
      },
      message: `تم إرسال الإشعار إلى ${result.sent} من ${result.totalSubscribers} مشترك`,
    });
  } catch (error) {
    logger.error('[Push Route] Error broadcasting:', error);
    res.status(500).json({ error: 'Failed to broadcast notification' });
  }
});

// Send push notification to specific company (Admin only)
router.post('/admin/send-to-company/:companyId', authenticate, isSuperAdmin, async (req, res) => {
  try {
    const { companyId } = req.params;
    const { title, titleAr, body, bodyAr, url, icon } = req.body;

    if (!title || !body) {
      return res.status(400).json({ error: 'Title and body are required' });
    }

    const payload = {
      title,
      titleAr: titleAr || title,
      body,
      bodyAr: bodyAr || body,
      icon: icon || '/logo.png',
      badge: '/logo.png',
      tag: `company-${companyId}-${Date.now()}`,
      targetType: 'company',
      targetId: companyId,
      data: {
        url: url || '/dashboard/overview',
        type: 'company_notification',
        timestamp: Date.now(),
      },
    };

    const result = await pushService.broadcastWithLog(payload, req.user.id);

    res.json({
      success: true,
      data: {
        logId: result.logId,
        totalSubscribers: result.totalSubscribers,
        sent: result.sent,
        failed: result.failed,
      },
    });
  } catch (error) {
    logger.error('[Push Route] Error sending to company:', error);
    res.status(500).json({ error: 'Failed to send notification to company' });
  }
});

export default router;
