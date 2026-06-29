/**
 * ===========================================
 * RAG Routes - Knowledge Base Chunking & Embeddings
 * ===========================================
 */

import { Router } from 'express';
import { ragService, RAG_CONFIG } from '../services/rag.service.js';
import { authenticate, verifyCompanyAccess } from '../middleware/auth.js';
import { logger } from '../config/logger.js';

const router = Router();

/**
 * GET /api/v1/rag/stats
 * Get RAG statistics for the company
 */
router.get('/stats', authenticate, async (req, res, next) => {
  try {
    const stats = await ragService.getChunkStats(req.user.companyId);
    
    res.json({
      success: true,
      data: {
        ...stats,
        config: {
          chunkSize: `${RAG_CONFIG.MIN_CHUNK_WORDS}-${RAG_CONFIG.MAX_CHUNK_WORDS} words`,
          topKChunks: RAG_CONFIG.TOP_K_CHUNKS,
          embeddingModel: RAG_CONFIG.EMBEDDING_MODEL,
          cacheTTL: `${RAG_CONFIG.CACHE_TTL_HOURS} hours`,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/rag/process
 * Process all knowledge base entries and create chunks with embeddings
 * This should be called after adding/updating knowledge base entries
 */
router.post('/process', authenticate, async (req, res, next) => {
  try {
    logger.info(`Starting RAG processing for company ${req.user.companyId}`);
    
    const result = await ragService.processKnowledgeBase(req.user.companyId);
    
    res.json({
      success: true,
      message: `تمت معالجة قاعدة المعرفة بنجاح`,
      messageEn: 'Knowledge base processed successfully',
      data: {
        entriesProcessed: result.processed,
        chunksCreated: result.chunks,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/rag/reprocess
 * Reprocess knowledge base (deletes existing chunks and recreates)
 * Use this when knowledge base content has been updated
 */
router.post('/reprocess', authenticate, async (req, res, next) => {
  try {
    logger.info(`Reprocessing RAG for company ${req.user.companyId}`);
    
    const result = await ragService.reprocessKnowledgeBase(req.user.companyId);
    
    res.json({
      success: true,
      message: `تمت إعادة معالجة قاعدة المعرفة بنجاح`,
      messageEn: 'Knowledge base reprocessed successfully',
      data: {
        entriesProcessed: result.processed,
        chunksCreated: result.chunks,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/rag/generate-embeddings
 * Generate embeddings for chunks that don't have them
 */
router.post('/generate-embeddings', authenticate, async (req, res, next) => {
  try {
    const result = await ragService.generateEmbeddingsForCompany(req.user.companyId);
    
    res.json({
      success: true,
      message: `تم إنشاء ${result.updated} embedding`,
      messageEn: `Generated ${result.updated} embeddings`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/rag/search
 * Semantic search in knowledge base (for testing)
 */
router.post('/search', authenticate, async (req, res, next) => {
  try {
    const { query, topK = 5 } = req.body;
    
    if (!query) {
      return res.status(400).json({
        success: false,
        message: 'Query is required',
      });
    }
    
    const results = await ragService.semanticSearch(
      req.user.companyId,
      query,
      Math.min(topK, 10)
    );
    
    res.json({
      success: true,
      data: {
        query,
        resultsCount: results.length,
        results: results.map(r => ({
          id: r.id,
          chunk: r.chunk.substring(0, 200) + '...',
          similarity: Math.round(r.similarity * 100) / 100,
          metadata: r.metadata ? JSON.parse(r.metadata) : null,
          source: r.knowledgeBase?.title,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/rag/chunks
 * Get all chunks for the company (paginated)
 */
router.get('/chunks', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const { prisma } = await import('../config/database.js');
    
    const [chunks, total] = await Promise.all([
      prisma.companyKnowledge.findMany({
        where: { companyId: req.user.companyId },
        include: {
          knowledgeBase: {
            select: { title: true, category: true },
          },
        },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.companyKnowledge.count({
        where: { companyId: req.user.companyId },
      }),
    ]);
    
    res.json({
      success: true,
      data: chunks.map(c => ({
        id: c.id,
        chunk: c.chunk.substring(0, 300) + (c.chunk.length > 300 ? '...' : ''),
        wordCount: c.wordCount,
        chunkIndex: c.chunkIndex,
        hasEmbedding: !!c.embeddingVector,
        source: c.knowledgeBase?.title,
        category: c.knowledgeBase?.category,
        createdAt: c.createdAt,
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/rag/cache
 * Clear response cache for the company
 */
router.delete('/cache', authenticate, async (req, res, next) => {
  try {
    const deleted = await ragService.clearCompanyCache(req.user.companyId);
    
    res.json({
      success: true,
      message: `تم حذف ${deleted} إجابة محفوظة`,
      messageEn: `Cleared ${deleted} cached responses`,
      data: { deleted },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/rag/cache
 * Get cached responses (paginated)
 */
router.get('/cache', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const { prisma } = await import('../config/database.js');
    
    const [cached, total] = await Promise.all([
      prisma.responseCache.findMany({
        where: { companyId: req.user.companyId },
        skip,
        take: parseInt(limit),
        orderBy: { hitCount: 'desc' },
      }),
      prisma.responseCache.count({
        where: { companyId: req.user.companyId },
      }),
    ]);
    
    res.json({
      success: true,
      data: cached.map(c => ({
        id: c.id,
        question: c.question.substring(0, 100) + (c.question.length > 100 ? '...' : ''),
        answer: c.answer.substring(0, 200) + (c.answer.length > 200 ? '...' : ''),
        hitCount: c.hitCount,
        tokensUsed: c.tokensUsed,
        lastHitAt: c.lastHitAt,
        expiresAt: c.expiresAt,
        createdAt: c.createdAt,
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/rag/test
 * Test RAG response (doesn't save to conversation)
 */
router.post('/test', authenticate, async (req, res, next) => {
  try {
    const { message } = req.body;
    
    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'Message is required',
      });
    }
    
    const result = await ragService.generateRAGResponse({
      companyId: req.user.companyId,
      message,
      useCache: false, // Don't use cache for testing
    });
    
    res.json({
      success: true,
      data: {
        answer: result.message,
        tokens: result.tokens,
        chunksUsed: result.chunksUsed,
        responseTime: result.responseTime,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;






