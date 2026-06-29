/**
 * ===========================================
 * Knowledge Base Service
 * ===========================================
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { parsePagination, paginatedResponse } from '../utils/helpers.js';
import { ragService } from './rag.service.js';

class KnowledgeBaseService {
  /**
   * Create knowledge base entry
   */
  async create(data, companyId, userId) {
    const entry = await prisma.knowledgeBase.create({
      data: {
        companyId,
        title: data.title,
        content: data.content,
        category: data.category,
        tags: data.tags,
        priority: data.priority || 0,
        isActive: data.isActive !== false,
        imageUrl: data.imageUrl || null,
        sendImageToUsers: data.sendImageToUsers || false,
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: 'KB_CREATED',
        entity: 'knowledge_base',
        entityId: entry.id,
        details: JSON.stringify({ title: entry.title }),
      },
    });

    logger.info(`Knowledge base entry created: ${entry.title}`);

    return entry;
  }

  /**
   * Get entry by ID
   */
  async getById(id, companyId) {
    const entry = await prisma.knowledgeBase.findFirst({
      where: {
        id,
        companyId,
      },
    });

    if (!entry) {
      throw new AppError('Knowledge base entry not found', 404, 'NOT_FOUND');
    }

    return entry;
  }

  /**
   * List knowledge base entries
   */
  async list(companyId, query) {
    const { page, limit, skip } = parsePagination(query);
    const { search, category, isActive } = query;

    const where = { companyId };

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { content: { contains: search } },
        { tags: { contains: search } },
      ];
    }

    if (category) {
      where.category = category;
    }

    if (isActive !== undefined) {
      where.isActive = isActive === 'true';
    }

    const [entries, total] = await prisma.$transaction([
      prisma.knowledgeBase.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
      }),
      prisma.knowledgeBase.count({ where }),
    ]);

    return paginatedResponse(entries, total, { page, limit });
  }

  /**
   * Get categories
   */
  async getCategories(companyId) {
    const categories = await prisma.knowledgeBase.findMany({
      where: { companyId },
      select: { category: true },
      distinct: ['category'],
    });

    return categories
      .map((c) => c.category)
      .filter(Boolean)
      .sort();
  }

  /**
   * Update entry
   */
  async update(id, companyId, data, userId) {
    // Check if entry exists
    await this.getById(id, companyId);

    const entry = await prisma.knowledgeBase.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.content !== undefined && { content: data.content }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.tags !== undefined && { tags: data.tags }),
        ...(data.priority !== undefined && { priority: data.priority }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
        ...(data.imageUrl !== undefined && { imageUrl: data.imageUrl }),
        ...(data.sendImageToUsers !== undefined && { sendImageToUsers: data.sendImageToUsers }),
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: 'KB_UPDATED',
        entity: 'knowledge_base',
        entityId: id,
        details: JSON.stringify(data),
      },
    });

    return entry;
  }

  /**
   * Delete entry
   */
  async delete(id, companyId, userId) {
    // Check if entry exists
    await this.getById(id, companyId);

    await prisma.knowledgeBase.delete({
      where: { id },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: 'KB_DELETED',
        entity: 'knowledge_base',
        entityId: id,
      },
    });

    logger.info(`Knowledge base entry deleted: ${id}`);
  }

  /**
   * Bulk import
   */
  async bulkImport(companyId, entries, userId) {
    const created = await prisma.knowledgeBase.createMany({
      data: entries.map((entry) => ({
        companyId,
        title: entry.title,
        content: entry.content,
        category: entry.category,
        tags: entry.tags,
        priority: entry.priority || 0,
        isActive: true,
        imageUrl: entry.imageUrl || null,
        sendImageToUsers: entry.sendImageToUsers || false,
      })),
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: 'KB_BULK_IMPORT',
        entity: 'knowledge_base',
        details: JSON.stringify({ count: created.count }),
      },
    });

    return { count: created.count };
  }

  /**
   * Export all entries
   */
  async export(companyId) {
    const entries = await prisma.knowledgeBase.findMany({
      where: { companyId },
      orderBy: [{ category: 'asc' }, { priority: 'desc' }],
    });

    return entries;
  }

  /**
   * Toggle active status
   */
  async toggleActive(id, companyId, userId) {
    const entry = await this.getById(id, companyId);

    const updated = await prisma.knowledgeBase.update({
      where: { id },
      data: { isActive: !entry.isActive },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId,
        companyId,
        action: updated.isActive ? 'KB_ACTIVATED' : 'KB_DEACTIVATED',
        entity: 'knowledge_base',
        entityId: id,
      },
    });

    return updated;
  }

  /**
   * Update priority
   */
  async updatePriority(id, companyId, priority) {
    const entry = await prisma.knowledgeBase.update({
      where: { id },
      data: { priority },
    });

    return entry;
  }

  /**
   * Search knowledge base (for AI context)
   */
  async search(companyId, query, limit = 5) {
    const entries = await prisma.knowledgeBase.findMany({
      where: {
        companyId,
        isActive: true,
        OR: [
          { title: { contains: query } },
          { content: { contains: query } },
          { tags: { contains: query } },
        ],
      },
      orderBy: { priority: 'desc' },
      take: limit,
    });

    return entries;
  }

  /**
   * Trigger RAG reprocessing for a company
   * Called after KB changes to update chunks and embeddings
   */
  async triggerRAGUpdate(companyId) {
    try {
      // Queue RAG processing in background (don't await)
      setImmediate(async () => {
        try {
          logger.info(`Starting RAG update for company ${companyId}`);
          await ragService.reprocessKnowledgeBase(companyId);
          logger.info(`RAG update completed for company ${companyId}`);
        } catch (error) {
          logger.error(`RAG update failed for company ${companyId}:`, error);
        }
      });
    } catch (error) {
      logger.error('Error triggering RAG update:', error);
    }
  }

  /**
   * Create entry with RAG update
   */
  async createWithRAG(data, companyId, userId) {
    const entry = await this.create(data, companyId, userId);
    this.triggerRAGUpdate(companyId);
    return entry;
  }

  /**
   * Update entry with RAG update
   */
  async updateWithRAG(id, companyId, data, userId) {
    const entry = await this.update(id, companyId, data, userId);
    this.triggerRAGUpdate(companyId);
    return entry;
  }

  /**
   * Delete entry with RAG update
   */
  async deleteWithRAG(id, companyId, userId) {
    await this.delete(id, companyId, userId);
    this.triggerRAGUpdate(companyId);
  }

  /**
   * Bulk import with RAG update
   */
  async bulkImportWithRAG(companyId, entries, userId) {
    const result = await this.bulkImport(companyId, entries, userId);
    this.triggerRAGUpdate(companyId);
    return result;
  }
}

export const knowledgeBaseService = new KnowledgeBaseService();



