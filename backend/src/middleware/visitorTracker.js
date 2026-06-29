/**
 * ===========================================
 * Visitor Tracking Middleware
 * ===========================================
 */

import { visitorService } from '../services/visitor.service.js';

/**
 * Track visitors for public pages
 * Skip tracking for:
 * - API routes
 * - Dashboard routes
 * - Static assets
 * - Webhooks
 */
export const trackVisitor = async (req, res, next) => {
  try {
    // Skip tracking for API routes, dashboard, and static files
    const skipPaths = [
      '/api/',
      '/dashboard/',
      '/_next/',
      '/static/',
      '/webhook/',
      '/favicon.ico',
      '/robots.txt',
      '/sitemap.xml',
    ];

    const shouldSkip = skipPaths.some(path => req.path.startsWith(path));

    if (shouldSkip) {
      return next();
    }

    // Track visitor asynchronously (don't block request)
    setImmediate(async () => {
      try {
        await visitorService.trackVisitor(req);
      } catch (error) {
        // Silently fail - don't break the request
        console.error('Visitor tracking error:', error);
      }
    });

    next();
  } catch (error) {
    // Always continue even if tracking fails
    next();
  }
};

