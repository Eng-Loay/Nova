/**
 * ===========================================
 * Facebook Comment Automation Service
 * ===========================================
 * Handles automatic replies to Facebook comments and sending private messages
 * 
 * Features:
 * - Auto-reply to Facebook Page comments
 * - Send private Messenger message to commenters
 * - Prevent duplicate processing
 * - Respect Facebook's 24-hour messaging policy
 */

import axios from 'axios';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { CHANNEL_TYPES } from '../config/constants.js';

class CommentAutomationService {
  constructor() {
    this.graphApiUrl = 'https://graph.facebook.com/v18.0';
    this.processedComments = new Map(); // In-memory cache to prevent duplicates
    this.CACHE_MAX_SIZE = 1000;
    this.CACHE_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours
  }

  /**
   * Set Socket.io instance for real-time updates
   */
  setSocketIO(io) {
    this.io = io;
  }

  // ===========================================
  // Settings Management
  // ===========================================

  /**
   * Get comment automation settings for a company
   */
  async getSettings(companyId) {
    try {
      let settings = await prisma.commentAutomation.findUnique({
        where: { companyId }
      });

      // Create default settings if not exists
      if (!settings) {
        settings = await prisma.commentAutomation.create({
          data: {
            companyId,
            isEnabled: false,
            publicReplyEnabled: true,
            publicReplyText: 'شكراً لتعليقك! 💙 راسلنا في الخاص للمزيد من التفاصيل.',
            privateMessageEnabled: true,
            privateMessageText: 'أهلاً! 👋 شكراً لتعليقك على منشورنا. كيف يمكنني مساعدتك اليوم؟',
            replyDelay: 5,
            messageDelay: 10,
            onlyTopLevelComments: true,
            ignorePageComments: true
          }
        });
      }

      return settings;
    } catch (error) {
      logger.error('Failed to get comment automation settings:', error);
      throw error;
    }
  }

  /**
   * Update comment automation settings
   */
  async updateSettings(companyId, data) {
    try {
      const settings = await prisma.commentAutomation.upsert({
        where: { companyId },
        update: {
          isEnabled: data.isEnabled,
          publicReplyEnabled: data.publicReplyEnabled,
          publicReplyText: data.publicReplyText,
          privateMessageEnabled: data.privateMessageEnabled,
          privateMessageText: data.privateMessageText,
          replyDelay: data.replyDelay || 5,
          messageDelay: data.messageDelay || 10,
          onlyTopLevelComments: data.onlyTopLevelComments ?? true,
          ignorePageComments: data.ignorePageComments ?? true
        },
        create: {
          companyId,
          isEnabled: data.isEnabled || false,
          publicReplyEnabled: data.publicReplyEnabled ?? true,
          publicReplyText: data.publicReplyText || 'شكراً لتعليقك! 💙',
          privateMessageEnabled: data.privateMessageEnabled ?? true,
          privateMessageText: data.privateMessageText || 'أهلاً! 👋 شكراً لتعليقك.',
          replyDelay: data.replyDelay || 5,
          messageDelay: data.messageDelay || 10,
          onlyTopLevelComments: data.onlyTopLevelComments ?? true,
          ignorePageComments: data.ignorePageComments ?? true
        }
      });

      logger.info(`Comment automation settings updated for company ${companyId}`);
      return settings;
    } catch (error) {
      logger.error('Failed to update comment automation settings:', error);
      throw error;
    }
  }

  /**
   * Toggle comment automation on/off
   */
  async toggleAutomation(companyId, enabled) {
    try {
      const settings = await prisma.commentAutomation.upsert({
        where: { companyId },
        update: { isEnabled: enabled },
        create: {
          companyId,
          isEnabled: enabled,
          publicReplyText: 'شكراً لتعليقك! 💙 راسلنا في الخاص للمزيد من التفاصيل.',
          privateMessageText: 'أهلاً! 👋 شكراً لتعليقك على منشورنا. كيف يمكنني مساعدتك اليوم؟'
        }
      });

      logger.info(`Comment automation ${enabled ? 'enabled' : 'disabled'} for company ${companyId}`);
      return settings;
    } catch (error) {
      logger.error('Failed to toggle comment automation:', error);
      throw error;
    }
  }

  // ===========================================
  // Post-Specific Replies
  // ===========================================

  /**
   * Get post-specific reply settings
   */
  async getPostSpecificReply(companyId, postId) {
    try {
      const reply = await prisma.postCommentReply.findFirst({
        where: {
          companyId,
          postId,
          isActive: true
        }
      });
      return reply;
    } catch (error) {
      logger.error('Failed to get post-specific reply:', error);
      return null;
    }
  }

  /**
   * Get all post-specific replies for a company
   */
  async getPostReplies(companyId) {
    try {
      const replies = await prisma.postCommentReply.findMany({
        where: { companyId },
        orderBy: { createdAt: 'desc' }
      });
      return replies;
    } catch (error) {
      logger.error('Failed to get post replies:', error);
      throw error;
    }
  }

  /**
   * Create or update post-specific reply
   */
  async upsertPostReply(companyId, data) {
    try {
      const { postId, postUrl, postTitle, publicReplyText, privateMessageText, keywords, isActive } = data;
      
      const reply = await prisma.postCommentReply.upsert({
        where: {
          companyId_postId: {
            companyId,
            postId
          }
        },
        update: {
          postUrl,
          postTitle,
          publicReplyText,
          privateMessageText,
          keywords: keywords ? JSON.stringify(keywords) : null,
          isActive: isActive ?? true
        },
        create: {
          companyId,
          postId,
          postUrl,
          postTitle,
          publicReplyText,
          privateMessageText,
          keywords: keywords ? JSON.stringify(keywords) : null,
          isActive: isActive ?? true
        }
      });

      logger.info(`Post reply upserted for post ${postId} in company ${companyId}`);
      return reply;
    } catch (error) {
      logger.error('Failed to upsert post reply:', error);
      throw error;
    }
  }

  /**
   * Delete post-specific reply
   */
  async deletePostReply(companyId, postId) {
    try {
      await prisma.postCommentReply.delete({
        where: {
          companyId_postId: {
            companyId,
            postId
          }
        }
      });
      logger.info(`Post reply deleted for post ${postId} in company ${companyId}`);
      return true;
    } catch (error) {
      logger.error('Failed to delete post reply:', error);
      throw error;
    }
  }

  // ===========================================
  // Webhook Subscription
  // ===========================================

  /**
   * Subscribe to Facebook Page comment events
   * Must be called after connecting Facebook Page
   */
  async subscribeToComments(accessToken, pageId) {
    try {
      // Subscribe to feed (comments are part of feed)
      const response = await axios.post(
        `${this.graphApiUrl}/${pageId}/subscribed_apps`,
        {
          subscribed_fields: ['feed', 'messages', 'messaging_postbacks']
        },
        {
          params: { access_token: accessToken }
        }
      );

      logger.info(`Subscribed to comments for page ${pageId}:`, response.data);
      return response.data;
    } catch (error) {
      logger.error('Failed to subscribe to comments:', {
        message: error.message,
        response: error.response?.data
      });
      throw error;
    }
  }

  // ===========================================
  // Webhook Handler
  // ===========================================

  /**
   * Handle incoming webhook for comments
   * Called from the Facebook webhook handler
   */
  async handleWebhook(body) {
    try {
      // Only handle page feed events (comments come as part of feed)
      if (body.object !== 'page') {
        return;
      }

      for (const entry of body.entry || []) {
        const pageId = entry.id;

        // Handle feed changes (comments)
        if (entry.changes) {
          for (const change of entry.changes) {
            if (change.field === 'feed' && change.value) {
              await this.handleFeedChange(pageId, change.value);
            }
          }
        }
      }
    } catch (error) {
      logger.error('Failed to handle comment webhook:', error);
    }
  }

  /**
   * Handle feed change (comment events)
   */
  async handleFeedChange(pageId, feedChange) {
    try {
      // Only handle add events (new comments)
      if (feedChange.verb !== 'add') {
        logger.info(`Ignoring feed change with verb: ${feedChange.verb}`);
        return;
      }

      // Only handle comments (not posts, reactions, etc.)
      if (feedChange.item !== 'comment') {
        logger.info(`Ignoring feed item type: ${feedChange.item}`);
        return;
      }

      const commentId = feedChange.comment_id;
      const postId = feedChange.post_id;
      const parentId = feedChange.parent_id; // If this is a reply to another comment
      const senderId = feedChange.from?.id;
      const senderName = feedChange.from?.name;
      const message = feedChange.message;

      logger.info(`New comment received:`, {
        commentId,
        postId,
        pageId,
        senderId,
        senderName,
        message: message?.substring(0, 50),
        isReply: !!parentId
      });

      // Process the comment
      await this.processComment({
        commentId,
        postId,
        pageId,
        parentId,
        senderId,
        senderName,
        message,
        createdTime: feedChange.created_time
      });

    } catch (error) {
      logger.error('Failed to handle feed change:', error);
    }
  }

  /**
   * Process a new comment - reply and send private message
   */
  async processComment(commentData) {
    const { commentId, postId, pageId, parentId, senderId, senderName, message, createdTime } = commentData;

    try {
      // Check if already processed (in-memory cache)
      if (this.isCommentProcessed(commentId)) {
        logger.info(`Comment ${commentId} already processed (cache)`);
        return;
      }

      // Check if already processed (database)
      const existingComment = await prisma.processedComment.findUnique({
        where: { commentId }
      });

      if (existingComment) {
        logger.info(`Comment ${commentId} already processed (database)`);
        return;
      }

      // Find the company by page ID (from Channel)
      const channel = await prisma.channel.findFirst({
        where: {
          pageId: pageId,
          type: CHANNEL_TYPES.FACEBOOK
        },
        include: {
          company: true
        }
      });

      if (!channel) {
        logger.warn(`No Facebook channel found for page ${pageId}`);
        return;
      }

      const companyId = channel.companyId;
      const accessToken = channel.accessToken;

      // Get automation settings
      const settings = await this.getSettings(companyId);

      if (!settings.isEnabled) {
        logger.info(`Comment automation disabled for company ${companyId}`);
        return;
      }

      // Check if this is a reply (not top-level) and we only want top-level
      if (settings.onlyTopLevelComments && parentId && parentId !== postId) {
        logger.info(`Ignoring reply comment ${commentId} (only top-level comments enabled)`);
        return;
      }

      // Check if comment is from the page itself
      if (settings.ignorePageComments && senderId === pageId) {
        logger.info(`Ignoring comment ${commentId} from page itself`);
        return;
      }

      // Create processed comment record
      const processedComment = await prisma.processedComment.create({
        data: {
          companyId,
          commentId,
          postId,
          pageId,
          commenterId: senderId,
          commenterName: senderName,
          commentText: message,
          commentedAt: createdTime ? new Date(createdTime) : new Date()
        }
      });

      // Mark as processed in cache
      this.markCommentProcessed(commentId);

      // Check for post-specific replies
      const postReply = await this.getPostSpecificReply(companyId, postId);
      
      // Determine which reply texts to use (post-specific or default)
      const publicReplyText = postReply?.publicReplyText || settings.publicReplyText;
      const privateMessageText = postReply?.privateMessageText || settings.privateMessageText;

      logger.info(`Using ${postReply ? 'post-specific' : 'default'} reply for post ${postId}`);

      // Step 1: Reply to the comment publicly
      if (settings.publicReplyEnabled && publicReplyText) {
        await this.delay(settings.replyDelay * 1000);
        await this.replyToComment(
          processedComment.id,
          accessToken,
          commentId,
          publicReplyText
        );
      }

      // Step 2: Send private message to the commenter
      if (settings.privateMessageEnabled && privateMessageText) {
        await this.delay(settings.messageDelay * 1000);
        await this.sendPrivateMessage(
          processedComment.id,
          accessToken,
          senderId,
          privateMessageText
        );
      }

      // Emit event to dashboard
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('comment_processed', {
          commentId,
          postId,
          commenterName: senderName,
          commentText: message,
          publicReplied: settings.publicReplyEnabled,
          privateMessaged: settings.privateMessageEnabled
        });
      }

      logger.info(`Comment ${commentId} processed successfully for company ${companyId}`);

    } catch (error) {
      logger.error('Failed to process comment:', {
        commentId,
        error: error.message
      });
    }
  }

  // ===========================================
  // Facebook API Actions
  // ===========================================

  /**
   * Reply to a Facebook comment publicly
   * POST /{comment-id}/comments
   */
  async replyToComment(processedCommentId, accessToken, commentId, replyText) {
    try {
      logger.info(`Replying to comment ${commentId}...`);

      const response = await axios.post(
        `${this.graphApiUrl}/${commentId}/comments`,
        {
          message: replyText
        },
        {
          params: { access_token: accessToken }
        }
      );

      // Update processed comment record
      await prisma.processedComment.update({
        where: { id: processedCommentId },
        data: {
          publicReplied: true,
          publicReplyId: response.data.id,
          repliedAt: new Date()
        }
      });

      logger.info(`Successfully replied to comment ${commentId}:`, response.data);
      return response.data;

    } catch (error) {
      const errorMessage = error.response?.data?.error?.message || error.message;
      
      // Update error status
      await prisma.processedComment.update({
        where: { id: processedCommentId },
        data: {
          publicReplied: false,
          publicReplyError: errorMessage
        }
      });

      logger.error('Failed to reply to comment:', {
        commentId,
        error: errorMessage,
        response: error.response?.data
      });

      // Don't throw - continue to try sending private message
    }
  }

  /**
   * Send a private Messenger message to the commenter
   * POST /me/messages
   * 
   * Note: This only works if the user has previously initiated a conversation
   * or within Facebook's messaging policy (24-hour window after user interaction)
   */
  async sendPrivateMessage(processedCommentId, accessToken, recipientId, messageText) {
    try {
      logger.info(`Sending private message to ${recipientId}...`);

      // Facebook requires using the Page-Scoped User ID (PSID)
      // The commenter's ID from comments webhook is the same PSID
      const response = await axios.post(
        `${this.graphApiUrl}/me/messages`,
        {
          recipient: { id: recipientId },
          message: { text: messageText },
          messaging_type: 'RESPONSE' // User-initiated conversation
        },
        {
          params: { access_token: accessToken }
        }
      );

      // Update processed comment record
      await prisma.processedComment.update({
        where: { id: processedCommentId },
        data: {
          privateMessaged: true,
          messageId: response.data.message_id,
          messagedAt: new Date()
        }
      });

      logger.info(`Successfully sent private message to ${recipientId}:`, response.data);
      return response.data;

    } catch (error) {
      const errorMessage = error.response?.data?.error?.message || error.message;
      const errorCode = error.response?.data?.error?.code;

      // Update error status
      await prisma.processedComment.update({
        where: { id: processedCommentId },
        data: {
          privateMessaged: false,
          privateMessageError: errorMessage
        }
      });

      // Common errors:
      // - 10: Permission denied (user hasn't messaged page before)
      // - 100: Invalid parameter (invalid PSID)
      // - 200: Permission denied
      // - 551: User opted out of messaging
      if (errorCode === 10 || errorCode === 551) {
        logger.warn(`Cannot send private message - user hasn't initiated conversation:`, {
          recipientId,
          errorCode,
          error: errorMessage
        });
      } else {
        logger.error('Failed to send private message:', {
          recipientId,
          error: errorMessage,
          response: error.response?.data
        });
      }
    }
  }

  // ===========================================
  // Statistics & History
  // ===========================================

  /**
   * Get processed comments history for a company
   */
  async getProcessedComments(companyId, options = {}) {
    const { page = 1, limit = 20, startDate, endDate } = options;
    const skip = (page - 1) * limit;

    const where = { companyId };
    
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [comments, total] = await prisma.$transaction([
      prisma.processedComment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      }),
      prisma.processedComment.count({ where })
    ]);

    return {
      data: comments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  /**
   * Get statistics for comment automation
   */
  async getStatistics(companyId, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [totalComments, repliedComments, messagedComments, failedReplies, failedMessages] = await prisma.$transaction([
      prisma.processedComment.count({
        where: { companyId, createdAt: { gte: startDate } }
      }),
      prisma.processedComment.count({
        where: { companyId, createdAt: { gte: startDate }, publicReplied: true }
      }),
      prisma.processedComment.count({
        where: { companyId, createdAt: { gte: startDate }, privateMessaged: true }
      }),
      prisma.processedComment.count({
        where: { 
          companyId, 
          createdAt: { gte: startDate }, 
          publicReplied: false,
          publicReplyError: { not: null }
        }
      }),
      prisma.processedComment.count({
        where: { 
          companyId, 
          createdAt: { gte: startDate }, 
          privateMessaged: false,
          privateMessageError: { not: null }
        }
      })
    ]);

    return {
      period: `${days} days`,
      totalComments,
      repliedComments,
      messagedComments,
      failedReplies,
      failedMessages,
      replyRate: totalComments > 0 ? ((repliedComments / totalComments) * 100).toFixed(1) : 0,
      messageRate: totalComments > 0 ? ((messagedComments / totalComments) * 100).toFixed(1) : 0
    };
  }

  // ===========================================
  // Utility Methods
  // ===========================================

  /**
   * Check if comment is already processed (in-memory cache)
   */
  isCommentProcessed(commentId) {
    const cached = this.processedComments.get(commentId);
    if (!cached) return false;

    // Check if expired
    if (Date.now() - cached > this.CACHE_EXPIRY_MS) {
      this.processedComments.delete(commentId);
      return false;
    }

    return true;
  }

  /**
   * Mark comment as processed in cache
   */
  markCommentProcessed(commentId) {
    // Clean old entries if cache is too large
    if (this.processedComments.size >= this.CACHE_MAX_SIZE) {
      const entries = Array.from(this.processedComments.entries());
      entries.sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < entries.length / 4; i++) {
        this.processedComments.delete(entries[i][0]);
      }
    }

    this.processedComments.set(commentId, Date.now());
  }

  /**
   * Delay helper
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const commentAutomationService = new CommentAutomationService();



