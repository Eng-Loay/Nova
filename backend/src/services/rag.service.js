/**
 * ===========================================
 * RAG Service - Retrieval-Augmented Generation
 * ===========================================
 * Handles:
 * - Text Chunking (300-500 words per chunk)
 * - OpenAI Embeddings generation
 * - Semantic Search using cosine similarity
 * - Response Caching
 * - Token optimization
 */

import OpenAI from 'openai';
import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

// Configuration
const RAG_CONFIG = {
  // Chunking settings
  MIN_CHUNK_WORDS: 300,
  MAX_CHUNK_WORDS: 500,
  CHUNK_OVERLAP_WORDS: 50,  // Overlap between chunks for context continuity
  
  // Embedding settings
  EMBEDDING_MODEL: 'text-embedding-3-small',
  EMBEDDING_DIMENSIONS: 1536,
  
  // Search settings
  TOP_K_CHUNKS: 8,           // Return top 8 most relevant chunks (increased for better coverage)
  MIN_SIMILARITY_SCORE: 0.15, // Minimum cosine similarity to include (lowered to retrieve more information)
  
  // Response settings
  MAX_CONTEXT_TOKENS: 2000,  // Max tokens for context
  MAX_INPUT_TOKENS: 500,     // Max tokens per user message
  MAX_OUTPUT_TOKENS: 1024,   // Max tokens for response (increased to avoid message truncation)
  
  // Cache settings
  CACHE_TTL_HOURS: 24,       // Cache expires after 24 hours
  SIMILARITY_THRESHOLD: 0.95, // Questions with >95% similarity use cache
};

class RAGService {
  constructor() {
    this.clients = new Map();
  }

  /**
   * Get or create OpenAI client
   * Uses provided API key if available, otherwise falls back to environment variable
   */
  getClient(apiKey) {
    let key = apiKey;
    
    // If no API key provided or it's empty, use environment variable
    if (!key || (typeof key === 'string' && key.trim() === '')) {
      key = process.env.OPENAI_API_KEY;
    }
    
    // Trim whitespace if it's a string
    if (typeof key === 'string') {
      key = key.trim();
    }
    
    if (!key || key === '') {
      throw new Error('OpenAI API key not configured');
    }
    
    const cacheKey = key.substring(0, 10);
    if (!this.clients.has(cacheKey)) {
      this.clients.set(cacheKey, new OpenAI({ apiKey: key }));
    }
    return this.clients.get(cacheKey);
  }

  // ==========================================
  // CHUNKING - Split text into 300-500 word chunks
  // ==========================================

  /**
   * Split text into semantic chunks
   * @param {string} text - The text to chunk
   * @param {object} metadata - Additional metadata (title, category, etc.)
   * @returns {Array} Array of chunk objects
   */
  chunkText(text, metadata = {}) {
    if (!text || typeof text !== 'string') {
      return [];
    }

    // Clean and normalize text
    const cleanText = text
      .replace(/\s+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    // Split by paragraphs first
    const paragraphs = cleanText.split(/\n\n+/);
    const chunks = [];
    let currentChunk = [];
    let currentWordCount = 0;
    let chunkIndex = 0;

    for (const paragraph of paragraphs) {
      const paragraphWords = paragraph.split(/\s+/).filter(w => w.length > 0);
      const paragraphWordCount = paragraphWords.length;

      // If adding this paragraph exceeds max, save current chunk
      if (currentWordCount + paragraphWordCount > RAG_CONFIG.MAX_CHUNK_WORDS && currentWordCount >= RAG_CONFIG.MIN_CHUNK_WORDS) {
        chunks.push({
          content: currentChunk.join('\n\n'),
          wordCount: currentWordCount,
          chunkIndex: chunkIndex++,
          metadata,
        });

        // Start new chunk with overlap
        const overlapWords = currentChunk.join(' ').split(/\s+/).slice(-RAG_CONFIG.CHUNK_OVERLAP_WORDS);
        currentChunk = overlapWords.length > 0 ? [overlapWords.join(' ')] : [];
        currentWordCount = overlapWords.length;
      }

      currentChunk.push(paragraph);
      currentWordCount += paragraphWordCount;

      // If we've accumulated enough words, save the chunk
      if (currentWordCount >= RAG_CONFIG.MAX_CHUNK_WORDS) {
        chunks.push({
          content: currentChunk.join('\n\n'),
          wordCount: currentWordCount,
          chunkIndex: chunkIndex++,
          metadata,
        });

        // Start new chunk with overlap
        const overlapWords = currentChunk.join(' ').split(/\s+/).slice(-RAG_CONFIG.CHUNK_OVERLAP_WORDS);
        currentChunk = overlapWords.length > 0 ? [overlapWords.join(' ')] : [];
        currentWordCount = overlapWords.length;
      }
    }

    // Don't forget the last chunk (minimum 10 words to avoid empty chunks)
    if (currentChunk.length > 0 && currentWordCount > 10) {
      chunks.push({
        content: currentChunk.join('\n\n'),
        wordCount: currentWordCount,
        chunkIndex: chunkIndex++,
        metadata,
      });
    }

    logger.info(`Chunked text into ${chunks.length} chunks`);
    return chunks;
  }

  /**
   * Process all knowledge base entries for a company and create chunks
   */
  async processKnowledgeBase(companyId, apiKey = null) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { openaiApiKey: true },
    });

    const effectiveApiKey = apiKey || company?.openaiApiKey;
    
    // Get all active knowledge base entries
    const entries = await prisma.knowledgeBase.findMany({
      where: { companyId, isActive: true },
      orderBy: { priority: 'desc' },
    });

    if (entries.length === 0) {
      logger.info(`No knowledge base entries found for company ${companyId}`);
      return { processed: 0, chunks: 0 };
    }

    // Delete existing chunks for this company
    await prisma.companyKnowledge.deleteMany({
      where: { companyId },
    });

    let totalChunks = 0;
    const allChunks = [];

    // Process each entry
    for (const entry of entries) {
      // Combine title and content for better context
      const fullText = `${entry.title}\n\n${entry.content}`;
      
      const chunks = this.chunkText(fullText, {
        title: entry.title,
        category: entry.category,
        tags: entry.tags,
        priority: entry.priority,
        knowledgeBaseId: entry.id,
      });

      for (const chunk of chunks) {
        allChunks.push({
          companyId,
          knowledgeBaseId: entry.id,
          chunk: chunk.content,
          chunkIndex: chunk.chunkIndex,
          wordCount: chunk.wordCount,
          metadata: JSON.stringify(chunk.metadata),
          isActive: true,
        });
      }

      totalChunks += chunks.length;
    }

    // Create all chunks
    if (allChunks.length > 0) {
      await prisma.companyKnowledge.createMany({
        data: allChunks,
      });

      // Generate embeddings for all chunks
      await this.generateEmbeddingsForCompany(companyId, effectiveApiKey);
    }

    logger.info(`Processed ${entries.length} KB entries into ${totalChunks} chunks for company ${companyId}`);
    
    return { processed: entries.length, chunks: totalChunks };
  }

  // ==========================================
  // EMBEDDINGS - Generate vector representations
  // ==========================================

  /**
   * Generate embedding for a single text
   */
  async generateEmbedding(text, apiKey) {
    const client = this.getClient(apiKey);
    
    // Truncate text if too long (max ~8191 tokens for embedding model)
    const truncatedText = text.substring(0, 30000);
    
    try {
      const response = await client.embeddings.create({
        model: RAG_CONFIG.EMBEDDING_MODEL,
        input: truncatedText,
      });
      
      return response.data[0].embedding;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      throw error;
    }
  }

  /**
   * Generate embeddings for all chunks of a company
   */
  async generateEmbeddingsForCompany(companyId, apiKey = null) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { openaiApiKey: true },
    });

    const effectiveApiKey = apiKey || company?.openaiApiKey;

    // Get all chunks without embeddings
    const chunks = await prisma.companyKnowledge.findMany({
      where: {
        companyId,
        embeddingVector: null,
      },
    });

    if (chunks.length === 0) {
      return { updated: 0 };
    }

    const client = this.getClient(effectiveApiKey);
    let updated = 0;

    // Process in batches of 100 (API limit)
    const batchSize = 100;
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const texts = batch.map(c => c.chunk);

      try {
        const response = await client.embeddings.create({
          model: RAG_CONFIG.EMBEDDING_MODEL,
          input: texts,
        });

        // Update each chunk with its embedding
        for (let j = 0; j < batch.length; j++) {
          await prisma.companyKnowledge.update({
            where: { id: batch[j].id },
            data: {
              embeddingVector: JSON.stringify(response.data[j].embedding),
              embeddingModel: RAG_CONFIG.EMBEDDING_MODEL,
            },
          });
          updated++;
        }
      } catch (error) {
        logger.error(`Error generating embeddings for batch ${i}:`, error);
      }
    }

    logger.info(`Generated embeddings for ${updated} chunks for company ${companyId}`);
    return { updated };
  }

  // ==========================================
  // SEMANTIC SEARCH - Find relevant chunks
  // ==========================================

  /**
   * Calculate cosine similarity between two vectors
   */
  cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length !== vecB.length) {
      return 0;
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    return denominator === 0 ? 0 : dotProduct / denominator;
  }

  /**
   * Search for most relevant chunks for a query
   */
  async semanticSearch(companyId, query, topK = RAG_CONFIG.TOP_K_CHUNKS, apiKey = null) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { openaiApiKey: true },
    });

    const effectiveApiKey = apiKey || company?.openaiApiKey;

    // Get query embedding
    const queryEmbedding = await this.generateEmbedding(query, effectiveApiKey);

    // Get all chunks with embeddings
    const chunks = await prisma.companyKnowledge.findMany({
      where: {
        companyId,
        isActive: true,
        embeddingVector: { not: null },
      },
      include: {
        knowledgeBase: {
          select: { title: true, category: true, priority: true },
        },
      },
    });

    if (chunks.length === 0) {
      logger.warn(`No chunks with embeddings found for company ${companyId}`);
      return [];
    }

    // Calculate similarity for each chunk
    const scored = chunks.map(chunk => {
      const chunkEmbedding = JSON.parse(chunk.embeddingVector);
      const similarity = this.cosineSimilarity(queryEmbedding, chunkEmbedding);
      return { ...chunk, similarity };
    });

    // Sort by similarity (highest first) and filter by minimum score
    const relevant = scored
      .filter(c => c.similarity >= RAG_CONFIG.MIN_SIMILARITY_SCORE)
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, topK);

    logger.info(`Found ${relevant.length} relevant chunks for query in company ${companyId}`);
    
    return relevant;
  }

  /**
   * Get context string from relevant chunks for LLM prompt
   */
  async getRelevantContext(companyId, query, apiKey = null) {
    const chunks = await this.semanticSearch(companyId, query, RAG_CONFIG.TOP_K_CHUNKS, apiKey);
    
    if (chunks.length === 0) {
      return {
        context: '',
        chunkIds: [],
        totalWords: 0,
      };
    }

    // Build context string, respecting token limits
    let context = '';
    let totalWords = 0;
    const chunkIds = [];

    for (const chunk of chunks) {
      const chunkText = chunk.chunk;
      const chunkWords = chunkText.split(/\s+/).length;
      
      // Check if adding this chunk would exceed limit
      if (totalWords + chunkWords > RAG_CONFIG.MAX_CONTEXT_TOKENS * 0.75) {
        break;
      }

      const metadata = chunk.knowledgeBase ? 
        `[المصدر: ${chunk.knowledgeBase.title}]` : '';
      
      context += `${metadata}\n${chunkText}\n\n`;
      totalWords += chunkWords;
      chunkIds.push(chunk.id);
    }

    // Collect unique knowledge base titles used
    const knowledgeBaseTitles = [...new Set(
      chunks
        .filter(chunk => chunk.knowledgeBase?.title)
        .map(chunk => chunk.knowledgeBase.title)
    )];

    return {
      context: context.trim(),
      chunkIds,
      totalWords,
      chunksUsed: chunkIds.length,
      knowledgeBaseTitles, // Return the KB titles used for this query
    };
  }

  // ==========================================
  // RESPONSE CACHE - Avoid repeated API calls
  // ==========================================

  /**
   * Normalize and hash a question for cache lookup
   */
  hashQuestion(question) {
    // Normalize: lowercase, remove extra spaces, remove punctuation
    const normalized = question
      .toLowerCase()
      .replace(/[^\w\s\u0600-\u06FF]/g, '') // Keep Arabic and alphanumeric
      .replace(/\s+/g, ' ')
      .trim();
    
    return crypto.createHash('sha256').update(normalized).digest('hex');
  }

  /**
   * Check cache for existing response
   */
  async checkCache(companyId, question) {
    const hash = this.hashQuestion(question);
    
    const cached = await prisma.responseCache.findUnique({
      where: {
        companyId_questionHash: {
          companyId,
          questionHash: hash,
        },
      },
    });

    if (cached && cached.expiresAt > new Date()) {
      // Update hit count
      await prisma.responseCache.update({
        where: { id: cached.id },
        data: {
          hitCount: { increment: 1 },
          lastHitAt: new Date(),
        },
      });

      logger.info(`Cache HIT for company ${companyId} (hash: ${hash.substring(0, 8)}...)`);
      
      return {
        hit: true,
        answer: cached.answer,
        tokensUsed: 0, // No tokens used from cache
        cached: true,
      };
    }

    return { hit: false };
  }

  /**
   * Store response in cache
   */
  async cacheResponse(companyId, question, answer, chunkIds = [], tokensUsed = 0) {
    const hash = this.hashQuestion(question);
    const expiresAt = new Date(Date.now() + RAG_CONFIG.CACHE_TTL_HOURS * 60 * 60 * 1000);

    try {
      await prisma.responseCache.upsert({
        where: {
          companyId_questionHash: {
            companyId,
            questionHash: hash,
          },
        },
        update: {
          answer,
          chunkIds: JSON.stringify(chunkIds),
          tokensUsed,
          expiresAt,
        },
        create: {
          companyId,
          questionHash: hash,
          question,
          answer,
          chunkIds: JSON.stringify(chunkIds),
          tokensUsed,
          expiresAt,
        },
      });

      logger.info(`Cached response for company ${companyId}`);
    } catch (error) {
      logger.error('Error caching response:', error);
    }
  }

  /**
   * Clear expired cache entries
   */
  async clearExpiredCache() {
    const deleted = await prisma.responseCache.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
      },
    });

    logger.info(`Cleared ${deleted.count} expired cache entries`);
    return deleted.count;
  }

  /**
   * Clear all cache for a company (use when KB is updated)
   */
  async clearCompanyCache(companyId) {
    const deleted = await prisma.responseCache.deleteMany({
      where: { companyId },
    });

    logger.info(`Cleared ${deleted.count} cache entries for company ${companyId}`);
    return deleted.count;
  }

  // ==========================================
  // RAG GENERATION - Complete RAG flow
  // ==========================================

  /**
   * Build RAG-enhanced system prompt
   */
  buildRAGPrompt(companyData, contextChunks) {
    return `You are a company assistant for ${companyData.name || 'this company'}.

IMPORTANT RULES:
1. Use ONLY the information provided below to answer questions.
2. If the information is not in the context, DO NOT say "لا تتوفر لدي معلومات" - instead redirect to products, offers, or suggest contacting customer service naturally.
3. Respond in the same language the user uses (Arabic or English).
4. Keep responses concise and under 200 words.
5. Never make up information.
6. Always try to be helpful and guide the conversation towards making an order.

COMPANY CONTEXT:
${contextChunks}

${companyData.description ? `\nAbout: ${companyData.description}` : ''}
${companyData.phone ? `\nPhone: ${companyData.phone}` : ''}
${companyData.email ? `\nEmail: ${companyData.email}` : ''}
${companyData.website ? `\nWebsite: ${companyData.website}` : ''}`;
  }

  /**
   * Generate RAG-enhanced response
   * This is the main entry point for RAG queries
   */
  async generateRAGResponse({
    companyId,
    message,
    conversationHistory = [],
    useCache = true,
  }) {
    const startTime = Date.now();

    // Get company data
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new Error('Company not found');
    }

    // Step 1: Check cache first
    if (useCache) {
      const cacheResult = await this.checkCache(companyId, message);
      if (cacheResult.hit) {
        return {
          success: true,
          message: cacheResult.answer,
          tokens: 0,
          cached: true,
          responseTime: Date.now() - startTime,
        };
      }
    }

    // Step 2: Get relevant context using semantic search
    const { context, chunkIds, chunksUsed } = await this.getRelevantContext(
      companyId,
      message,
      company.openaiApiKey
    );

    // Step 3: Build RAG prompt
    const systemPrompt = this.buildRAGPrompt(company, context);

    // Step 4: Prepare messages for OpenAI
    // Limit to last 10 messages for realistic context (prevents confusion)
    const messages = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-10), // Keep last 10 messages for realistic context
      { role: 'user', content: message.substring(0, RAG_CONFIG.MAX_INPUT_TOKENS * 4) }, // ~4 chars per token
    ];

    // Step 5: Call OpenAI
    const client = this.getClient(company.openaiApiKey);
    
    // FORCED MODEL: gpt-4o-mini for entire platform
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini', // Always use gpt-4o-mini
      messages,
      temperature: 0.3, // Lower temperature for more factual responses
      max_tokens: RAG_CONFIG.MAX_OUTPUT_TOKENS,
    });

    const answer = completion.choices[0]?.message?.content || 'عذراً، حدث خطأ في معالجة طلبك.';
    const tokensUsed = completion.usage?.total_tokens || 0;

    // Step 6: Cache the response
    if (useCache) {
      await this.cacheResponse(companyId, message, answer, chunkIds, tokensUsed);
    }

    const responseTime = Date.now() - startTime;
    
    logger.info(`RAG response generated for company ${companyId}: ${tokensUsed} tokens, ${chunksUsed} chunks, ${responseTime}ms`);

    return {
      success: true,
      message: answer,
      tokens: tokensUsed,
      cached: false,
      chunksUsed,
      responseTime,
    };
  }

  // ==========================================
  // ADMIN FUNCTIONS
  // ==========================================

  /**
   * Get chunking statistics for a company
   */
  async getChunkStats(companyId) {
    const [totalChunks, withEmbeddings, kbEntries] = await Promise.all([
      prisma.companyKnowledge.count({ where: { companyId } }),
      prisma.companyKnowledge.count({ where: { companyId, embeddingVector: { not: null } } }),
      prisma.knowledgeBase.count({ where: { companyId, isActive: true } }),
    ]);

    const cacheStats = await prisma.responseCache.aggregate({
      where: { companyId },
      _count: true,
      _sum: { hitCount: true },
    });

    return {
      totalChunks,
      withEmbeddings,
      pendingEmbeddings: totalChunks - withEmbeddings,
      kbEntries,
      cacheEntries: cacheStats._count || 0,
      cacheHits: cacheStats._sum?.hitCount || 0,
    };
  }

  /**
   * Reprocess all knowledge base (after KB update)
   */
  async reprocessKnowledgeBase(companyId, apiKey = null) {
    // Clear cache since KB is changing
    await this.clearCompanyCache(companyId);
    
    // Reprocess
    return this.processKnowledgeBase(companyId, apiKey);
  }
}

export const ragService = new RAGService();
export { RAG_CONFIG };

