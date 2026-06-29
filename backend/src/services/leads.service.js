/**
 * ===========================================
 * Leads Service - Admin Lead Management
 * ===========================================
 * Manages trial users as leads for admin
 * - Auto-add on signup (trial users)
 * - Auto-remove on subscription
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

class LeadsService {
  /**
   * Add a new user as a lead (called on signup)
   * Only adds users who are on trial and have no active subscription
   */
  async addLead({ userId, companyId, name, email, phone, companyName, source = 'signup' }) {
    try {
      // Check if lead already exists
      const existingLead = await prisma.lead.findUnique({
        where: { userId }
      });

      if (existingLead) {
        logger.info(`Lead already exists for user ${userId}`);
        return existingLead;
      }

      // Check if user has active subscription
      if (companyId) {
        const activeSubscription = await prisma.subscription.findFirst({
          where: {
            companyId,
            status: 'ACTIVE',
            endDate: { gte: new Date() }
          }
        });

        if (activeSubscription) {
          logger.info(`User ${userId} has active subscription, not adding as lead`);
          return null;
        }
      }

      // Create lead
      const lead = await prisma.lead.create({
        data: {
          userId,
          companyId,
          name,
          email,
          phone,
          companyName,
          source,
          status: 'NEW'
        }
      });

      logger.info(`Lead created for user ${userId}: ${email}`);
      return lead;
    } catch (error) {
      logger.error('Error adding lead:', error);
      throw error;
    }
  }

  /**
   * Remove lead when user subscribes to a paid plan
   * Called when a subscription is created/activated
   */
  async removeLead(userId, subscriptionId = null) {
    try {
      const lead = await prisma.lead.findUnique({
        where: { userId }
      });

      if (!lead) {
        logger.info(`No lead found for user ${userId} to remove`);
        return null;
      }

      // Update lead status to CONVERTED instead of deleting
      const updatedLead = await prisma.lead.update({
        where: { userId },
        data: {
          status: 'CONVERTED',
          convertedAt: new Date(),
          subscriptionId
        }
      });

      logger.info(`Lead ${lead.id} marked as converted for user ${userId}`);
      return updatedLead;
    } catch (error) {
      logger.error('Error removing lead:', error);
      throw error;
    }
  }

  /**
   * Get all leads for admin dashboard
   * Returns only leads stored in the Lead table (from /dashboard/leads page)
   */
  async getLeads({ page = 1, limit = 20, status, search, sortBy = 'createdAt', sortOrder = 'desc' }) {
    try {
      // Build where clause for leads table directly
      const where = {};

      // Filter by status if specified
      if (status && status !== 'all') {
        where.status = status;
      }

      // Search filter
      if (search) {
        where.OR = [
          { name: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
          { companyName: { contains: search } }
        ];
      }

      // Get leads directly from the Lead table
      const [leads, total] = await Promise.all([
        prisma.lead.findMany({
          where,
          orderBy: { [sortBy]: sortOrder },
          skip: (parseInt(page) - 1) * parseInt(limit),
          take: parseInt(limit)
        }),
        prisma.lead.count({ where })
      ]);

      // Enrich with company data if needed
      const leadsWithCompany = await Promise.all(
        leads.map(async (lead) => {
          let company = null;
          if (lead.companyId) {
            company = await prisma.company.findUnique({
              where: { id: lead.companyId },
              select: {
                id: true,
                name: true,
                plan: true,
                trialEndDate: true,
                subscriptionEndDate: true
              }
            });
          }

          return {
            id: lead.id,
            userId: lead.userId,
            companyId: lead.companyId,
            name: lead.name,
            email: lead.email,
            phone: lead.phone,
            companyName: lead.companyName || company?.name || null,
            status: lead.status,
            notes: lead.notes,
            source: lead.source,
            convertedAt: lead.convertedAt,
            subscriptionId: lead.subscriptionId,
            createdAt: lead.createdAt,
            updatedAt: lead.updatedAt,
            company
          };
        })
      );

      return {
        data: leadsWithCompany,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          totalPages: Math.ceil(total / parseInt(limit))
        }
      };
    } catch (error) {
      logger.error('Error getting leads:', error);
      throw error;
    }
  }

  /**
   * Get lead statistics
   */
  async getLeadStats() {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const thisWeek = new Date(today);
      thisWeek.setDate(thisWeek.getDate() - 7);
      
      const thisMonth = new Date(today);
      thisMonth.setMonth(thisMonth.getMonth() - 1);

      const [
        total,
        newCount,
        contactedCount,
        qualifiedCount,
        convertedCount,
        lostCount,
        todayCount,
        weekCount,
        monthCount
      ] = await Promise.all([
        prisma.lead.count(),
        prisma.lead.count({ where: { status: 'NEW' } }),
        prisma.lead.count({ where: { status: 'CONTACTED' } }),
        prisma.lead.count({ where: { status: 'QUALIFIED' } }),
        prisma.lead.count({ where: { status: 'CONVERTED' } }),
        prisma.lead.count({ where: { status: 'LOST' } }),
        prisma.lead.count({ where: { createdAt: { gte: today } } }),
        prisma.lead.count({ where: { createdAt: { gte: thisWeek } } }),
        prisma.lead.count({ where: { createdAt: { gte: thisMonth } } })
      ]);

      return {
        total,
        byStatus: {
          new: newCount,
          contacted: contactedCount,
          qualified: qualifiedCount,
          converted: convertedCount,
          lost: lostCount
        },
        recent: {
          today: todayCount,
          thisWeek: weekCount,
          thisMonth: monthCount
        },
        conversionRate: total > 0 ? ((convertedCount / total) * 100).toFixed(2) : 0
      };
    } catch (error) {
      logger.error('Error getting lead stats:', error);
      throw error;
    }
  }

  /**
   * Update lead status
   */
  async updateLeadStatus(leadId, status, notes = null) {
    try {
      const updateData = { status };
      
      if (notes) {
        updateData.notes = notes;
      }
      
      if (status === 'CONVERTED') {
        updateData.convertedAt = new Date();
      }

      const lead = await prisma.lead.update({
        where: { id: leadId },
        data: updateData
      });

      logger.info(`Lead ${leadId} status updated to ${status}`);
      return lead;
    } catch (error) {
      logger.error('Error updating lead status:', error);
      throw error;
    }
  }

  /**
   * Delete lead
   */
  async deleteLead(leadId) {
    try {
      await prisma.lead.delete({
        where: { id: leadId }
      });

      logger.info(`Lead ${leadId} deleted`);
      return true;
    } catch (error) {
      logger.error('Error deleting lead:', error);
      throw error;
    }
  }

  /**
   * Sync existing trial users as leads
   * Run this once to populate leads from existing users
   */
  async syncExistingTrialUsers() {
    try {
      // Find all companies on TRIAL plan without active paid subscription
      const trialCompanies = await prisma.company.findMany({
        where: {
          plan: 'TRIAL',
          subscriptions: {
            none: {
              status: 'ACTIVE',
              endDate: { gte: new Date() }
            }
          }
        },
        include: {
          users: {
            where: { role: { in: ['ADMIN', 'USER'] } },
            take: 1
          }
        }
      });

      let addedCount = 0;
      for (const company of trialCompanies) {
        const user = company.users[0];
        if (!user) continue;

        // Check if lead already exists
        const existingLead = await prisma.lead.findUnique({
          where: { userId: user.id }
        });

        if (!existingLead) {
          await prisma.lead.create({
            data: {
              userId: user.id,
              companyId: company.id,
              name: user.name,
              email: user.email,
              phone: user.phone,
              companyName: company.name,
              source: 'sync',
              status: 'NEW'
            }
          });
          addedCount++;
        }
      }

      logger.info(`Synced ${addedCount} existing trial users as leads`);
      return { synced: addedCount };
    } catch (error) {
      logger.error('Error syncing existing trial users:', error);
      throw error;
    }
  }
}

export const leadsService = new LeadsService();
