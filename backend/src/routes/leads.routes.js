/**
 * ===========================================
 * Leads Routes - For Service-Based Companies
 * ===========================================
 * Handles customer leads (contact info collected by bot)
 */

import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

const router = express.Router();

// Lead status options (stored in metadata)
const LEAD_STATUSES = {
  NEW: 'new',           // Just created
  CONTACTED: 'contacted', // Called/messaged the customer
  CONVERTED: 'converted', // Became a paying customer
  NOT_INTERESTED: 'not_interested', // Customer declined
  FOLLOW_UP: 'follow_up', // Need to follow up later
};

/**
 * Get leads statistics
 */
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const { companyId } = req.user;
    const { channel } = req.query;
    
    // Build base where clause
    const baseWhere = {
      companyId,
      orderNumber: { startsWith: 'LEAD-' }
    };
    
    // Add channel filter if specified
    if (channel && channel !== 'all') {
      baseWhere.channelType = channel.toUpperCase();
    }
    
    // Get today's date range
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Get this week's date range
    const weekStart = new Date(today);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    
    // Get this month's date range
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);

    // Count all leads (orders starting with LEAD-)
    const [total, todayCount, weekCount, monthCount] = await Promise.all([
      prisma.order.count({
        where: baseWhere
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          createdAt: { gte: today, lt: tomorrow }
        }
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          createdAt: { gte: weekStart }
        }
      }),
      prisma.order.count({
        where: {
          ...baseWhere,
          createdAt: { gte: monthStart }
        }
      })
    ]);

    // Count by status (from metadata)
    const allLeads = await prisma.order.findMany({
      where: baseWhere,
      select: { metadata: true }
    });

    const statusCounts = {
      new: 0,
      contacted: 0,
      converted: 0,
      not_interested: 0,
      follow_up: 0
    };

    allLeads.forEach(lead => {
      try {
        const metadata = lead.metadata ? JSON.parse(lead.metadata) : {};
        const status = metadata.leadStatus || 'new';
        if (statusCounts.hasOwnProperty(status)) {
          statusCounts[status]++;
        } else {
          statusCounts.new++;
        }
      } catch {
        statusCounts.new++;
      }
    });

    res.json({
      success: true,
      data: {
        total,
        today: todayCount,
        thisWeek: weekCount,
        thisMonth: monthCount,
        byStatus: statusCounts
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get all leads for company
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, search, channel } = req.query;

    const where = {
      companyId: req.user.companyId,
      orderNumber: { startsWith: 'LEAD-' }
    };

    // Filter by channel type
    if (channel && channel !== 'all') {
      where.channelType = channel.toUpperCase();
    }

    // Search by name or phone
    if (search) {
      where.OR = [
        { customerName: { contains: search } },
        { customerPhone: { contains: search } }
      ];
    }

    const [leads, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          conversations: {
            select: { id: true, channelType: true, lastMessageAt: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit)
      }),
      prisma.order.count({ where })
    ]);

    // Parse metadata and filter by status if needed
    let filteredLeads = leads.map(lead => {
      let metadata = {};
      try {
        metadata = lead.metadata ? JSON.parse(lead.metadata) : {};
      } catch {
        metadata = {};
      }
      
      return {
        ...lead,
        leadStatus: metadata.leadStatus || 'new',
        leadNotes: metadata.leadNotes || '',
        contactedAt: metadata.contactedAt || null,
        _metadata: metadata
      };
    });

    // Filter by status if specified
    if (status && status !== 'all') {
      filteredLeads = filteredLeads.filter(lead => lead.leadStatus === status);
    }

    res.json({
      success: true,
      data: filteredLeads,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get single lead by ID
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const lead = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
        orderNumber: { startsWith: 'LEAD-' }
      },
      include: {
        conversations: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              take: 100
            }
          }
        }
      }
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        error: { message: 'Lead not found' }
      });
    }

    // Parse metadata
    let metadata = {};
    try {
      metadata = lead.metadata ? JSON.parse(lead.metadata) : {};
    } catch {
      metadata = {};
    }

    res.json({
      success: true,
      data: {
        ...lead,
        leadStatus: metadata.leadStatus || 'new',
        leadNotes: metadata.leadNotes || '',
        contactedAt: metadata.contactedAt || null,
        _metadata: metadata
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Update lead status
 */
router.put('/:id/status', authenticate, async (req, res, next) => {
  try {
    const { status, notes } = req.body;

    if (!status || !Object.values(LEAD_STATUSES).includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid status. Valid statuses are: ' + Object.values(LEAD_STATUSES).join(', ') }
      });
    }

    const lead = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
        orderNumber: { startsWith: 'LEAD-' }
      }
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        error: { message: 'Lead not found' }
      });
    }

    // Parse existing metadata
    let metadata = {};
    try {
      metadata = lead.metadata ? JSON.parse(lead.metadata) : {};
    } catch {
      metadata = {};
    }

    // Update metadata with new status
    metadata.leadStatus = status;
    metadata.leadStatusHistory = metadata.leadStatusHistory || [];
    metadata.leadStatusHistory.push({
      status,
      timestamp: new Date().toISOString(),
      userId: req.user.id
    });

    if (notes) {
      metadata.leadNotes = notes;
    }

    if (status === 'contacted' && !metadata.contactedAt) {
      metadata.contactedAt = new Date().toISOString();
    }

    // Update the lead
    const updatedLead = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        metadata: JSON.stringify(metadata),
        // Also update the order status to match
        status: status === 'converted' ? 'DELIVERED' : 
                status === 'not_interested' ? 'CANCELLED' : 'PROCESSING'
      }
    });

    logger.info(`Lead ${lead.orderNumber} status updated to ${status} by user ${req.user.id}`);

    res.json({
      success: true,
      data: {
        ...updatedLead,
        leadStatus: status,
        leadNotes: metadata.leadNotes || '',
        contactedAt: metadata.contactedAt || null
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Add note to lead
 */
router.post('/:id/notes', authenticate, async (req, res, next) => {
  try {
    const { note } = req.body;

    if (!note) {
      return res.status(400).json({
        success: false,
        error: { message: 'Note is required' }
      });
    }

    const lead = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
        orderNumber: { startsWith: 'LEAD-' }
      }
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        error: { message: 'Lead not found' }
      });
    }

    // Parse existing metadata
    let metadata = {};
    try {
      metadata = lead.metadata ? JSON.parse(lead.metadata) : {};
    } catch {
      metadata = {};
    }

    // Add note to notes array
    metadata.leadNotesHistory = metadata.leadNotesHistory || [];
    metadata.leadNotesHistory.push({
      note,
      timestamp: new Date().toISOString(),
      userId: req.user.id
    });
    metadata.leadNotes = note; // Latest note

    // Update the lead
    const updatedLead = await prisma.order.update({
      where: { id: req.params.id },
      data: {
        metadata: JSON.stringify(metadata),
        notes: note // Also update the main notes field
      }
    });

    res.json({
      success: true,
      data: updatedLead
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete lead
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const lead = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
        orderNumber: { startsWith: 'LEAD-' }
      }
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        error: { message: 'Lead not found' }
      });
    }

    // Unlink conversations first
    await prisma.conversation.updateMany({
      where: { orderId: req.params.id },
      data: { orderId: null }
    });

    // Delete the lead
    await prisma.order.delete({
      where: { id: req.params.id }
    });

    logger.info(`Lead ${lead.orderNumber} deleted by user ${req.user.id}`);

    res.json({
      success: true,
      message: 'Lead deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Bulk delete leads
 */
router.post('/delete-batch', authenticate, async (req, res, next) => {
  try {
    const { leadIds } = req.body;

    if (!leadIds || !Array.isArray(leadIds) || leadIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Lead IDs array is required' }
      });
    }

    // Verify all leads belong to this company
    const leads = await prisma.order.findMany({
      where: {
        id: { in: leadIds },
        companyId: req.user.companyId,
        orderNumber: { startsWith: 'LEAD-' }
      }
    });

    if (leads.length !== leadIds.length) {
      return res.status(403).json({
        success: false,
        error: { message: 'Some leads not found or not authorized' }
      });
    }

    // Unlink conversations
    await prisma.conversation.updateMany({
      where: { orderId: { in: leadIds } },
      data: { orderId: null }
    });

    // Delete all leads
    await prisma.order.deleteMany({
      where: {
        id: { in: leadIds },
        companyId: req.user.companyId
      }
    });

    logger.info(`Bulk deleted ${leadIds.length} leads by user ${req.user.id}`);

    res.json({
      success: true,
      message: `${leadIds.length} leads deleted successfully`
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Export leads to CSV
 */
router.get('/export/csv', authenticate, async (req, res, next) => {
  try {
    const { status, channel } = req.query;

    const where = {
      companyId: req.user.companyId,
      orderNumber: { startsWith: 'LEAD-' }
    };

    if (channel && channel !== 'all') {
      where.channelType = channel.toUpperCase();
    }

    const leads = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });

    // Filter by status if needed
    let filteredLeads = leads;
    if (status && status !== 'all') {
      filteredLeads = leads.filter(lead => {
        try {
          const metadata = JSON.parse(lead.metadata || '{}');
          return (metadata.leadStatus || 'new') === status;
        } catch {
          return status === 'new';
        }
      });
    }

    // Generate CSV
    const headers = ['الاسم', 'رقم الهاتف', 'القناة', 'الحالة', 'تاريخ التسجيل', 'ملاحظات'];
    const rows = filteredLeads.map(lead => {
      let metadata = {};
      try {
        metadata = JSON.parse(lead.metadata || '{}');
      } catch {}
      
      return [
        lead.customerName || '',
        lead.customerPhone || '',
        lead.channelType || '',
        metadata.leadStatus || 'new',
        lead.createdAt.toISOString().split('T')[0],
        lead.notes || ''
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=leads-${Date.now()}.csv`);
    // Add BOM for UTF-8
    res.send('\ufeff' + csv);
  } catch (error) {
    next(error);
  }
});

export default router;


