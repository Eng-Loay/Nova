/**
 * ===========================================
 * Search Routes - Global Dashboard Search
 * ===========================================
 */

import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

/**
 * GET /api/v1/search
 * Global search across multiple tables
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { q, limit = 10 } = req.query;
    const companyId = req.user.companyId;
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    
    if (!q || q.length < 2) {
      return res.json({
        success: true,
        data: {
          products: [],
          orders: [],
          knowledgeBase: [],
          conversations: [],
          users: []
        }
      });
    }
    
    const searchTerm = `%${q}%`;
    const maxResults = Math.min(parseInt(limit), 50);
    
    const results = {};
    
    // Search products
    if (companyId) {
      results.products = await prisma.product.findMany({
        where: {
          companyId,
          OR: [
            { title: { contains: q } },
            { description: { contains: q } },
            { category: { contains: q } },
            { externalId: { contains: q } }
          ]
        },
        take: maxResults,
        select: {
          id: true,
          title: true,
          price: true,
          currency: true,
          image: true,
          category: true
        }
      });
      
      // Search orders
      results.orders = await prisma.order.findMany({
        where: {
          companyId,
          OR: [
            { orderNumber: { contains: q } },
            { customerName: { contains: q } },
            { customerPhone: { contains: q } },
            { customerEmail: { contains: q } }
          ]
        },
        take: maxResults,
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          total: true,
          status: true,
          createdAt: true
        }
      });
      
      // Search knowledge base
      results.knowledgeBase = await prisma.knowledgeBase.findMany({
        where: {
          companyId,
          OR: [
            { title: { contains: q } },
            { content: { contains: q } },
            { category: { contains: q } }
          ]
        },
        take: maxResults,
        select: {
          id: true,
          title: true,
          category: true,
          isActive: true
        }
      });
      
      // Search conversations
      results.conversations = await prisma.conversation.findMany({
        where: {
          companyId,
          OR: [
            { userIdentifier: { contains: q } },
            { userName: { contains: q } },
            { userPhone: { contains: q } },
            { userEmail: { contains: q } }
          ]
        },
        take: maxResults,
        select: {
          id: true,
          userIdentifier: true,
          userName: true,
          channelType: true,
          status: true,
          lastMessageAt: true
        }
      });
    }
    
    // Super admin can also search users
    if (isSuperAdmin) {
      results.users = await prisma.user.findMany({
        where: {
          OR: [
            { name: { contains: q } },
            { email: { contains: q } },
            { phone: { contains: q } }
          ]
        },
        take: maxResults,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          company: {
            select: { name: true }
          }
        }
      });
    }
    
    // Calculate total results
    const totalResults = Object.values(results).reduce((sum, arr) => sum + (arr?.length || 0), 0);
    
    res.json({
      success: true,
      data: results,
      meta: {
        query: q,
        totalResults,
        maxPerCategory: maxResults
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;

