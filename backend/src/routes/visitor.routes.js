/**
 * ===========================================
 * Visitor Tracking Routes
 * ===========================================
 */

import { Router } from 'express';
import { visitorService } from '../services/visitor.service.js';
import { authenticate, isSuperAdmin } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/v1/visitors/track
 * Track a visitor (public endpoint)
 */
router.post('/track', async (req, res, next) => {
  try {
    const { sessionId, visitor } = await visitorService.trackVisitor(req);
    
    // Set session cookie if not exists
    if (!req.cookies?.visitor_session) {
      res.cookie('visitor_session', sessionId, {
        maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
        httpOnly: false,
        sameSite: 'lax',
      });
    }

    res.json({
      success: true,
      data: { sessionId },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/visitors/stats
 * Get visitor statistics (admin only)
 */
router.get('/stats', authenticate, isSuperAdmin, async (req, res, next) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const stats = await visitorService.getVisitorStats(days);

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

