/**
 * ===========================================
 * Conversation Routes
 * ===========================================
 */

import { Router } from 'express';
import { conversationService } from '../services/conversation.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, idParam, paginationQuery, query } from '../middleware/validate.js';

const router = Router();

/**
 * GET /api/v1/conversations
 * List conversations
 */
router.get('/', authenticate, paginationQuery, validate, async (req, res, next) => {
  try {
    const result = await conversationService.list(req.user.companyId, req.query);

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/conversations/stats
 * Get conversation statistics
 */
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const stats = await conversationService.getStats(req.user.companyId, days);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/conversations/search
 * Search conversations
 */
router.get('/search', authenticate, [
  query('q').notEmpty().withMessage('Search query is required'),
], validate, async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const results = await conversationService.search(
      req.user.companyId,
      req.query.q,
      limit
    );

    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/conversations/export
 * Export conversations
 */
router.get('/export', authenticate, async (req, res, next) => {
  try {
    const conversations = await conversationService.export(req.user.companyId, {
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      channelType: req.query.channelType,
    });

    res.json({
      success: true,
      data: conversations,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/conversations/:id
 * Get single conversation with messages
 */
router.get('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const conversation = await conversationService.getById(
      req.params.id,
      req.user.companyId
    );

    res.json({
      success: true,
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/conversations/:id/messages
 * Get conversation messages (paginated)
 */
router.get('/:id/messages', authenticate, idParam, paginationQuery, validate, async (req, res, next) => {
  try {
    const result = await conversationService.getMessages(
      req.params.id,
      req.user.companyId,
      req.query
    );

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/conversations/:id/status
 * Update conversation status
 */
router.put('/:id/status', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const conversation = await conversationService.updateStatus(
      req.params.id,
      req.user.companyId,
      req.body.status
    );

    res.json({
      success: true,
      message: 'Status updated',
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/v1/conversations/:id/resolve
 * Mark conversation as resolved
 */
router.put('/:id/resolve', authenticate, idParam, validate, async (req, res, next) => {
  try {
    const conversation = await conversationService.markResolved(
      req.params.id,
      req.user.companyId
    );

    res.json({
      success: true,
      message: 'Conversation resolved',
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/conversations/archive-old
 * Archive old closed conversations
 */
router.post('/archive-old', authenticate, async (req, res, next) => {
  try {
    const days = parseInt(req.body.days) || 30;
    const result = await conversationService.archiveOld(req.user.companyId, days);

    res.json({
      success: true,
      message: `${result.count} conversations archived`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/conversations/:id
 * Delete conversation
 */
router.delete('/:id', authenticate, idParam, validate, async (req, res, next) => {
  try {
    await conversationService.delete(req.params.id, req.user.companyId);

    res.json({
      success: true,
      message: 'Conversation deleted',
    });
  } catch (error) {
    next(error);
  }
});

export default router;








