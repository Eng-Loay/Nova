/**
 * ===========================================
 * Facebook Comment Automation Routes
 * ===========================================
 * API endpoints for managing Facebook comment automation settings
 */

import { Router } from 'express';
import { body, query } from 'express-validator';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { authenticate, requireCompanyId } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { commentAutomationService } from '../services/comment-automation.service.js';
import { CHANNEL_TYPES } from '../config/constants.js';

const router = Router();

// All routes require authentication and company
router.use(authenticate, requireCompanyId);

/**
 * GET /api/v1/comment-automation/settings
 * Get comment automation settings
 */
router.get('/settings', async (req, res, next) => {
  try {
    const settings = await commentAutomationService.getSettings(req.user.companyId);
    
    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/comment-automation/settings
 * Update comment automation settings
 */
router.put('/settings', [
  body('isEnabled').optional().isBoolean(),
  body('publicReplyEnabled').optional().isBoolean(),
  body('publicReplyText').optional().isString().isLength({ min: 1, max: 2000 }),
  body('privateMessageEnabled').optional().isBoolean(),
  body('privateMessageText').optional().isString().isLength({ min: 1, max: 2000 }),
  body('replyDelay').optional().isInt({ min: 0, max: 300 }),
  body('messageDelay').optional().isInt({ min: 0, max: 300 }),
  body('onlyTopLevelComments').optional().isBoolean(),
  body('ignorePageComments').optional().isBoolean()
], validate, async (req, res, next) => {
  try {
    const settings = await commentAutomationService.updateSettings(
      req.user.companyId,
      req.body
    );
    
    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/comment-automation/toggle
 * Enable or disable comment automation
 */
router.post('/toggle', [
  body('enabled').isBoolean().withMessage('enabled must be a boolean')
], validate, async (req, res, next) => {
  try {
    const { enabled } = req.body;
    
    // Check if Facebook is connected
    const fbChannel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: 'CONNECTED'
      }
    });
    
    if (!fbChannel && enabled) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'يجب ربط صفحة فيسبوك أولاً لتفعيل أتمتة التعليقات'
        }
      });
    }
    
    const settings = await commentAutomationService.toggleAutomation(
      req.user.companyId,
      enabled
    );
    
    // If enabling, subscribe to comments webhook
    if (enabled && fbChannel) {
      try {
        await commentAutomationService.subscribeToComments(
          fbChannel.accessToken,
          fbChannel.pageId
        );
        
        // Update webhook subscription status
        await prisma.commentAutomation.update({
          where: { companyId: req.user.companyId },
          data: { webhookSubscribed: true }
        });
      } catch (subscribeError) {
        logger.error('Failed to subscribe to comments webhook:', subscribeError);
        // Don't fail - the webhook might already be subscribed
      }
    }
    
    res.json({
      success: true,
      message: enabled ? 'تم تفعيل أتمتة التعليقات' : 'تم إيقاف أتمتة التعليقات',
      data: settings
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/comment-automation/history
 * Get processed comments history
 */
router.get('/history', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601()
], validate, async (req, res, next) => {
  try {
    const { page, limit, startDate, endDate } = req.query;
    
    const result = await commentAutomationService.getProcessedComments(
      req.user.companyId,
      {
        page: parseInt(page) || 1,
        limit: parseInt(limit) || 20,
        startDate,
        endDate
      }
    );
    
    res.json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/comment-automation/statistics
 * Get comment automation statistics
 */
router.get('/statistics', [
  query('days').optional().isInt({ min: 1, max: 365 })
], validate, async (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    
    const statistics = await commentAutomationService.getStatistics(
      req.user.companyId,
      days
    );
    
    res.json({
      success: true,
      data: statistics
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/comment-automation/subscribe-webhook
 * Manually subscribe to comments webhook
 */
router.post('/subscribe-webhook', async (req, res, next) => {
  try {
    // Get Facebook channel
    const fbChannel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: 'CONNECTED'
      }
    });
    
    if (!fbChannel) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'يجب ربط صفحة فيسبوك أولاً'
        }
      });
    }
    
    const result = await commentAutomationService.subscribeToComments(
      fbChannel.accessToken,
      fbChannel.pageId
    );
    
    // Update webhook subscription status
    await prisma.commentAutomation.upsert({
      where: { companyId: req.user.companyId },
      update: { webhookSubscribed: true },
      create: {
        companyId: req.user.companyId,
        webhookSubscribed: true,
        publicReplyText: 'شكراً لتعليقك! 💙',
        privateMessageText: 'أهلاً! 👋 شكراً لتعليقك.'
      }
    });
    
    res.json({
      success: true,
      message: 'تم الاشتراك في تحديثات التعليقات بنجاح',
      data: result
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/comment-automation/history/:id
 * Delete a processed comment record
 */
router.delete('/history/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Verify the comment belongs to this company
    const comment = await prisma.processedComment.findFirst({
      where: {
        id,
        companyId: req.user.companyId
      }
    });
    
    if (!comment) {
      return res.status(404).json({
        success: false,
        error: { message: 'Comment not found' }
      });
    }
    
    await prisma.processedComment.delete({
      where: { id }
    });
    
    res.json({
      success: true,
      message: 'تم حذف السجل بنجاح'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/comment-automation/test-reply
 * Test the comment reply (for testing purposes)
 */
router.post('/test-reply', [
  body('commentId').notEmpty().withMessage('Comment ID is required'),
  body('replyText').notEmpty().withMessage('Reply text is required')
], validate, async (req, res, next) => {
  try {
    const { commentId, replyText } = req.body;
    
    // Get Facebook channel
    const fbChannel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: 'CONNECTED'
      }
    });
    
    if (!fbChannel) {
      return res.status(400).json({
        success: false,
        error: { message: 'يجب ربط صفحة فيسبوك أولاً' }
      });
    }
    
    // Create a test processed comment record
    const testComment = await prisma.processedComment.create({
      data: {
        companyId: req.user.companyId,
        commentId: `test_${Date.now()}`,
        postId: 'test_post',
        pageId: fbChannel.pageId,
        commenterId: 'test_user',
        commenterName: 'Test User',
        commentText: 'Test comment'
      }
    });
    
    // Try to reply to the comment
    await commentAutomationService.replyToComment(
      testComment.id,
      fbChannel.accessToken,
      commentId,
      replyText
    );
    
    res.json({
      success: true,
      message: 'تم إرسال الرد بنجاح'
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Post-Specific Replies
// ===========================================

/**
 * GET /api/v1/comment-automation/post-replies
 * Get all post-specific replies
 */
router.get('/post-replies', async (req, res, next) => {
  try {
    const replies = await commentAutomationService.getPostReplies(req.user.companyId);
    
    res.json({
      success: true,
      data: replies
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/comment-automation/post-replies
 * Create or update a post-specific reply
 */
router.post('/post-replies', [
  body('postId').notEmpty().withMessage('Post ID is required'),
  body('postUrl').optional().isURL(),
  body('postTitle').optional().isString().isLength({ max: 500 }),
  body('publicReplyText').notEmpty().withMessage('Public reply text is required').isLength({ max: 2000 }),
  body('privateMessageText').notEmpty().withMessage('Private message text is required').isLength({ max: 2000 }),
  body('keywords').optional().isArray(),
  body('isActive').optional().isBoolean()
], validate, async (req, res, next) => {
  try {
    const reply = await commentAutomationService.upsertPostReply(
      req.user.companyId,
      req.body
    );
    
    res.json({
      success: true,
      message: 'تم حفظ الرد المخصص بنجاح',
      data: reply
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/comment-automation/post-replies/:postId
 * Delete a post-specific reply
 */
router.delete('/post-replies/:postId', async (req, res, next) => {
  try {
    const { postId } = req.params;
    
    await commentAutomationService.deletePostReply(req.user.companyId, postId);
    
    res.json({
      success: true,
      message: 'تم حذف الرد المخصص بنجاح'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/comment-automation/facebook-posts
 * Get recent Facebook posts to select from
 */
router.get('/facebook-posts', async (req, res, next) => {
  try {
    // Get Facebook channel
    const fbChannel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: 'CONNECTED'
      }
    });
    
    if (!fbChannel) {
      return res.status(400).json({
        success: false,
        error: { message: 'يجب ربط صفحة فيسبوك أولاً' }
      });
    }
    
    // Fetch recent posts from Facebook
    const axios = (await import('axios')).default;
    const response = await axios.get(
      `https://graph.facebook.com/v18.0/${fbChannel.pageId}/posts`,
      {
        params: {
          access_token: fbChannel.accessToken,
          fields: 'id,message,created_time,permalink_url,full_picture',
          limit: 25
        }
      }
    );
    
    res.json({
      success: true,
      data: response.data.data || []
    });
  } catch (error) {
    logger.error('Failed to fetch Facebook posts:', error);
    next(error);
  }
});

export default router;



