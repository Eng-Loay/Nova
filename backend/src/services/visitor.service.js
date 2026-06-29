/**
 * ===========================================
 * Visitor Tracking Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { v4 as uuidv4 } from 'uuid';

class VisitorService {
  /**
   * Track a visitor
   */
  async trackVisitor(req) {
    try {
      const sessionId = req.cookies?.visitor_session || uuidv4();
      const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown';
      const userAgent = req.headers['user-agent'] || '';
      const referer = req.headers['referer'] || req.headers['referrer'] || null;
      const path = req.path || req.url || '/';

      // Extract device info from user agent
      const deviceInfo = this.parseUserAgent(userAgent);

      // Check if visitor exists (by session or IP within last 30 minutes)
      const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
      
      let visitor = await prisma.visitor.findFirst({
        where: {
          OR: [
            { sessionId },
            {
              ipAddress,
              lastSeenAt: { gte: thirtyMinutesAgo },
            },
          ],
        },
        orderBy: { lastSeenAt: 'desc' },
      });

      if (visitor) {
        // Update existing visitor
        visitor = await prisma.visitor.update({
          where: { id: visitor.id },
          data: {
            lastSeenAt: new Date(),
            isActive: true,
            path,
            referer,
            userAgent,
          },
        });
      } else {
        // Create new visitor
        visitor = await prisma.visitor.create({
          data: {
            sessionId,
            ipAddress,
            userAgent,
            referer,
            path,
            device: deviceInfo.device,
            browser: deviceInfo.browser,
            os: deviceInfo.os,
            isActive: true,
            lastSeenAt: new Date(),
          },
        });
      }

      return { sessionId, visitor };
    } catch (error) {
      logger.error('Error tracking visitor:', error);
      return { sessionId: null, visitor: null };
    }
  }

  /**
   * Parse user agent to extract device info
   */
  parseUserAgent(userAgent) {
    if (!userAgent) {
      return { device: 'unknown', browser: 'unknown', os: 'unknown' };
    }

    const ua = userAgent.toLowerCase();
    
    // Device detection
    let device = 'desktop';
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      device = 'mobile';
    } else if (ua.includes('tablet') || ua.includes('ipad')) {
      device = 'tablet';
    }

    // Browser detection
    let browser = 'unknown';
    if (ua.includes('chrome') && !ua.includes('edg')) {
      browser = 'Chrome';
    } else if (ua.includes('firefox')) {
      browser = 'Firefox';
    } else if (ua.includes('safari') && !ua.includes('chrome')) {
      browser = 'Safari';
    } else if (ua.includes('edg')) {
      browser = 'Edge';
    } else if (ua.includes('opera') || ua.includes('opr')) {
      browser = 'Opera';
    }

    // OS detection
    let os = 'unknown';
    if (ua.includes('windows')) {
      os = 'Windows';
    } else if (ua.includes('mac os') || ua.includes('macos')) {
      os = 'macOS';
    } else if (ua.includes('linux')) {
      os = 'Linux';
    } else if (ua.includes('android')) {
      os = 'Android';
    } else if (ua.includes('ios') || ua.includes('iphone') || ua.includes('ipad')) {
      os = 'iOS';
    }

    return { device, browser, os };
  }

  /**
   * Get visitor statistics
   */
  async getVisitorStats(days = 30) {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      startDate.setHours(0, 0, 0, 0);

      // Total visitors in period
      const totalVisitors = await prisma.visitor.count({
        where: {
          createdAt: { gte: startDate },
        },
      });

      // Unique visitors (by IP)
      const uniqueVisitors = await prisma.visitor.groupBy({
        by: ['ipAddress'],
        where: {
          createdAt: { gte: startDate },
        },
        _count: { id: true },
      });

      // Currently active visitors (seen in last 5 minutes)
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      const activeVisitors = await prisma.visitor.count({
        where: {
          isActive: true,
          lastSeenAt: { gte: fiveMinutesAgo },
        },
      });

      // Visitors per day
      const visitorsPerDay = await prisma.$queryRaw`
        SELECT 
          DATE(createdAt) as date,
          COUNT(*) as total,
          COUNT(DISTINCT ipAddress) as unique_visitors
        FROM visitors
        WHERE createdAt >= ${startDate}
        GROUP BY DATE(createdAt)
        ORDER BY date ASC
      `;

      // Device distribution
      const deviceDistribution = await prisma.visitor.groupBy({
        by: ['device'],
        where: {
          createdAt: { gte: startDate },
        },
        _count: { id: true },
      });

      // Browser distribution
      const browserDistribution = await prisma.visitor.groupBy({
        by: ['browser'],
        where: {
          createdAt: { gte: startDate },
        },
        _count: { id: true },
      });

      // Most visited paths
      const topPaths = await prisma.visitor.groupBy({
        by: ['path'],
        where: {
          createdAt: { gte: startDate },
        },
        _count: { id: true },
        orderBy: {
          _count: {
            id: 'desc',
          },
        },
        take: 10,
      });

      // Convert BigInt values to numbers for JSON serialization
      const visitorsPerDayConverted = visitorsPerDay.map(row => ({
        date: row.date,
        total: Number(row.total),
        unique_visitors: Number(row.unique_visitors),
      }));

      return {
        totalVisitors,
        uniqueVisitors: uniqueVisitors.length,
        activeVisitors,
        visitorsPerDay: visitorsPerDayConverted,
        deviceDistribution,
        browserDistribution,
        topPaths,
      };
    } catch (error) {
      logger.error('Error getting visitor stats:', error);
      throw error;
    }
  }

  /**
   * Mark inactive visitors (cleanup)
   */
  async markInactiveVisitors() {
    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      
      const result = await prisma.visitor.updateMany({
        where: {
          isActive: true,
          lastSeenAt: { lt: fiveMinutesAgo },
        },
        data: {
          isActive: false,
        },
      });

      logger.info(`Marked ${result.count} visitors as inactive`);
      return result.count;
    } catch (error) {
      logger.error('Error marking inactive visitors:', error);
      return 0;
    }
  }
}

export const visitorService = new VisitorService();

