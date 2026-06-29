/**
 * ===========================================
 * Conversation Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { parsePagination, paginatedResponse } from '../utils/helpers.js';

class ConversationService {
  /**
   * List conversations
   */
  async list(companyId, query) {
    const { page, limit, skip } = parsePagination(query);
    const { search, channelType, status } = query;

    const where = { companyId };

    if (search) {
      where.OR = [
        { userIdentifier: { contains: search } },
        { userName: { contains: search } },
        { userEmail: { contains: search } },
      ];
    }

    if (channelType) {
      where.channelType = channelType;
    }

    if (status) {
      where.status = status;
    }

    const [conversations, total] = await prisma.$transaction([
      prisma.conversation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { lastMessageAt: 'desc' },
        include: {
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          _count: {
            select: { messages: true },
          },
        },
      }),
      prisma.conversation.count({ where }),
    ]);

    return paginatedResponse(conversations, total, { page, limit });
  }

  /**
   * Get conversation by ID
   */
  async getById(id, companyId) {
    const conversation = await prisma.conversation.findFirst({
      where: { id, companyId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!conversation) {
      throw new AppError('Conversation not found', 404, 'NOT_FOUND');
    }

    return conversation;
  }

  /**
   * Get messages for a conversation
   */
  async getMessages(conversationId, companyId, query) {
    const { page, limit, skip } = parsePagination(query);

    // Verify conversation belongs to company
    await this.getById(conversationId, companyId);

    const [messages, total] = await prisma.$transaction([
      prisma.message.findMany({
        where: { conversationId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.message.count({ where: { conversationId } }),
    ]);

    return paginatedResponse(messages.reverse(), total, { page, limit });
  }

  /**
   * Update conversation status
   */
  async updateStatus(id, companyId, status) {
    await this.getById(id, companyId);

    const conversation = await prisma.conversation.update({
      where: { id },
      data: { status },
    });

    return conversation;
  }

  /**
   * Mark as resolved
   */
  async markResolved(id, companyId) {
    await this.getById(id, companyId);

    const conversation = await prisma.conversation.update({
      where: { id },
      data: {
        isResolved: true,
        status: 'CLOSED',
      },
    });

    return conversation;
  }

  /**
   * Delete conversation
   */
  async delete(id, companyId) {
    await this.getById(id, companyId);

    await prisma.conversation.delete({
      where: { id },
    });
  }

  /**
   * Archive old conversations
   */
  async archiveOld(companyId, daysOld = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await prisma.conversation.updateMany({
      where: {
        companyId,
        status: 'CLOSED',
        lastMessageAt: { lt: cutoffDate },
      },
      data: { status: 'ARCHIVED' },
    });

    return { count: result.count };
  }

  /**
   * Get conversation statistics
   */
  async getStats(companyId, days = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [
      total,
      active,
      closed,
      byChannel,
    ] = await prisma.$transaction([
      prisma.conversation.count({ where: { companyId } }),
      prisma.conversation.count({ where: { companyId, status: 'ACTIVE' } }),
      prisma.conversation.count({ where: { companyId, status: 'CLOSED' } }),
      prisma.conversation.groupBy({
        by: ['channelType'],
        where: { companyId },
        _count: { id: true },
      }),
    ]);

    return {
      total,
      active,
      closed,
      byChannel: byChannel.map((c) => ({
        channel: c.channelType,
        count: c._count.id,
      })),
    };
  }

  /**
   * Search conversations
   */
  async search(companyId, query, limit = 10) {
    const conversations = await prisma.conversation.findMany({
      where: {
        companyId,
        OR: [
          { userIdentifier: { contains: query } },
          { userName: { contains: query } },
          {
            messages: {
              some: {
                content: { contains: query },
              },
            },
          },
        ],
      },
      include: {
        messages: {
          where: {
            content: { contains: query },
          },
          take: 1,
        },
      },
      take: limit,
      orderBy: { lastMessageAt: 'desc' },
    });

    return conversations;
  }

  /**
   * Export conversations
   */
  async export(companyId, options = {}) {
    const { startDate, endDate, channelType } = options;

    const where = { companyId };

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    if (channelType) {
      where.channelType = channelType;
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return conversations;
  }
}

export const conversationService = new ConversationService();








