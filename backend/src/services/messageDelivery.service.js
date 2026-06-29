/**
 * ===========================================
 * Message Delivery Service
 * ===========================================
 * Handles reliable message delivery with:
 * - Automatic retries on failure
 * - Fallback handling
 * - Error logging and tracking
 * - Delivery status updates
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';

// Delivery status enum
export const DELIVERY_STATUS = {
  PENDING: 'PENDING',
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  FAILED: 'FAILED',
  RETRY: 'RETRY'
};

// Message types
export const MESSAGE_TYPE = {
  TEXT: 'TEXT',
  IMAGE: 'IMAGE',
  AUDIO: 'AUDIO',
  ORDER_CONFIRMATION: 'ORDER_CONFIRMATION',
  STATUS_UPDATE: 'STATUS_UPDATE',
  OTP: 'OTP'
};

class MessageDeliveryService {
  constructor() {
    this.maxRetries = 3;
    this.retryDelays = [1000, 3000, 10000]; // 1s, 3s, 10s
    this.pendingRetries = new Map(); // Track pending retry timers
    this.sendTimeoutMs = 120000; // 120s (2 min) per send attempt - slow UI/fallback paths for some numbers need more time
  }

  /**
   * Send message with automatic retry and logging
   */
  async sendWithRetry({
    companyId,
    conversationId,
    channelType,
    recipientId,
    messageContent,
    messageType = MESSAGE_TYPE.TEXT,
    sendFunction, // Actual send function to call
    metadata = {}
  }) {
    // Create delivery log
    const deliveryLog = await prisma.messageDeliveryLog.create({
      data: {
        companyId,
        conversationId,
        channelType,
        recipientId,
        messageContent: messageContent.substring(0, 5000), // Limit length
        messageType,
        status: DELIVERY_STATUS.PENDING,
        maxRetries: this.maxRetries,
        metadata: JSON.stringify(metadata)
      }
    });

    logger.info(`Message delivery initiated: ${deliveryLog.id} to ${recipientId} via ${channelType}`);

    // Attempt delivery
    return this.attemptDelivery(deliveryLog.id, sendFunction);
  }

  /**
   * Attempt message delivery with retry logic
   */
  async attemptDelivery(deliveryLogId, sendFunction, retryCount = 0) {
    const deliveryLog = await prisma.messageDeliveryLog.findUnique({
      where: { id: deliveryLogId }
    });

    if (!deliveryLog) {
      throw new Error('Delivery log not found');
    }
    // #region agent log
    fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'messageDelivery.service.js:attemptDelivery:entry',message:'attemptDelivery entry',data:{deliveryLogId,recipientId:deliveryLog.recipientId,channelType:deliveryLog.channelType,retryCount,timeoutMs:this.sendTimeoutMs},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A'})}).catch(()=>{});
    // #endregion
    try {
      // Attempt to send with timeout to prevent hanging (e.g. WhatsApp client stuck)
      logger.info(`Attempting to send message ${deliveryLogId}, retry count: ${retryCount}, timeout: ${this.sendTimeoutMs}ms`);
      await Promise.race([
        sendFunction(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('SEND_TIMEOUT')), this.sendTimeoutMs)
        ),
      ]);
      logger.info(`sendFunction completed successfully for ${deliveryLogId}`);
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'messageDelivery.service.js:sendFunctionSuccess',message:'sendFunction completed',data:{deliveryLogId,recipientId:deliveryLog.recipientId},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,C'})}).catch(()=>{});
      // #endregion
      // Mark as sent
      await prisma.messageDeliveryLog.update({
        where: { id: deliveryLogId },
        data: {
          status: DELIVERY_STATUS.SENT,
          deliveredAt: new Date()
        }
      });

      logger.info(`Message delivered successfully: ${deliveryLogId}`);
      return { success: true, deliveryLogId };

    } catch (error) {
      const errorMessage = error.message || 'Unknown error';
      const errorCode = error.code || error.response?.status || 'UNKNOWN';

      // Check if this is a post-send error (message was likely sent successfully)
      const isPostSendError = (err) => {
        const msg = (err.message || '').toLowerCase();
        return msg.includes('markedunread') || 
               msg.includes('sendseen') ||
               msg.includes('markchatunread') ||
               msg.includes('markchatread') ||
               msg.includes('cannot read properties of null (reading \'1\')');
      };
      const postSend = isPostSendError(error);
      // #region agent log
      fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'messageDelivery.service.js:attemptDelivery:catch',message:'attemptDelivery catch',data:{deliveryLogId,recipientId:deliveryLog.recipientId,errorMessage:errorMessage.substring(0,200),isPostSendError:postSend,retryCount},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A,E'})}).catch(()=>{});
      // #endregion
      if (postSend) {
        // This is a post-send error - message was likely sent successfully
        logger.info(`Post-send error detected for ${deliveryLogId}, treating as successful: ${errorMessage.substring(0, 100)}`);
        
        // Mark as sent (not failed) since the actual send likely succeeded
        await prisma.messageDeliveryLog.update({
          where: { id: deliveryLogId },
          data: {
            status: DELIVERY_STATUS.SENT,
            deliveredAt: new Date(),
            errorMessage: `Post-send error (treated as success): ${errorMessage.substring(0, 500)}`
          }
        });

        logger.info(`Message marked as sent despite post-send error: ${deliveryLogId}`);
        // #region agent log
        fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'messageDelivery.service.js:returnPostSendSuccess',message:'returning success (post-send error)',data:{deliveryLogId},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'E'})}).catch(()=>{});
        // #endregion
        return { success: true, deliveryLogId, note: 'Post-send error ignored' };
      }

      logger.error(`Message delivery failed: ${deliveryLogId}`, {
        error: errorMessage,
        code: errorCode,
        retryCount,
        recipientId: deliveryLog.recipientId,
        stack: error.stack,
        fullError: JSON.stringify(error, Object.getOwnPropertyNames(error))
      });

      // Check if should retry
      if (retryCount < this.maxRetries && this.shouldRetry(error)) {
        // Update log for retry
        await prisma.messageDeliveryLog.update({
          where: { id: deliveryLogId },
          data: {
            status: DELIVERY_STATUS.RETRY,
            retryCount: retryCount + 1,
            lastRetryAt: new Date(),
            errorMessage,
            errorCode
          }
        });

        // Schedule retry
        const delay = this.retryDelays[retryCount] || this.retryDelays[this.retryDelays.length - 1];
        logger.info(`Scheduling retry ${retryCount + 1} for delivery ${deliveryLogId} in ${delay}ms`);

        return new Promise((resolve) => {
          const timer = setTimeout(async () => {
            this.pendingRetries.delete(deliveryLogId);
            const result = await this.attemptDelivery(deliveryLogId, sendFunction, retryCount + 1);
            resolve(result);
          }, delay);

          this.pendingRetries.set(deliveryLogId, timer);
        });
      } else {
        // Mark as failed
        await prisma.messageDeliveryLog.update({
          where: { id: deliveryLogId },
          data: {
            status: DELIVERY_STATUS.FAILED,
            retryCount,
            lastRetryAt: new Date(),
            errorMessage,
            errorCode
          }
        });

        logger.error(`Message delivery permanently failed: ${deliveryLogId} after ${retryCount} retries`);
        // #region agent log
        fetch('http://localhost:7242/ingest/0a54179a-0db4-475d-9046-a009bb7cafa8',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'messageDelivery.service.js:returnFailure',message:'returning failure',data:{deliveryLogId,errorMessage:errorMessage.substring(0,200),retryCount},timestamp:Date.now(),sessionId:'debug-wa',hypothesisId:'A'})}).catch(()=>{});
        // #endregion
        return { success: false, deliveryLogId, error: errorMessage };
      }
    }
  }

  /**
   * Determine if error is retryable
   */
  shouldRetry(error) {
    const errorMessage = (error.message || '').toLowerCase();
    const errorCode = error.code || error.response?.status;

    // Post-send errors that indicate message was likely sent successfully
    // These should NOT be retried as retrying would duplicate the message
    const postSendErrors = [
      'markedunread',
      'sendseen',
      'markchatunread',
      'markchatread',
      'cannot read properties of null (reading \'1\')', // LocalWebCache error after send
    ];
    
    if (postSendErrors.some(e => errorMessage.includes(e))) {
      logger.info(`Post-send error detected - treating as successful send (no retry): ${errorMessage.substring(0, 100)}`);
      return false; // Don't retry, message was likely sent
    }

    // Don't retry for permanent errors
    const permanentErrors = [
      'invalid_token',
      'token_expired',
      'unauthorized',
      'forbidden',
      'invalid_recipient',
      'blocked',
      'rate_limited' // Rate limited might need special handling
    ];

    if (permanentErrors.some(e => errorMessage.includes(e))) {
      return false;
    }

    // Retry for temporary errors
    const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
    if (retryableStatusCodes.includes(errorCode)) {
      return true;
    }

    // Retry for network errors and send timeout (WhatsApp Web slow for some numbers)
    const networkErrors = ['network', 'timeout', 'econnreset', 'econnrefused', 'etimedout', 'econnaborted', 'send_timeout'];
    if (networkErrors.some(e => errorMessage.includes(e))) {
      return true;
    }

    // Retry for WhatsApp-specific errors that might be temporary
    const whatsappRetryableErrors = [
      'not ready',
      'client not ready',
      'session',
      'connection',
      'disconnected',
      'browser',
      'puppeteer',
      'detached frame',
      'execution context was destroyed',
      'target closed'
    ];
    if (whatsappRetryableErrors.some(e => errorMessage.includes(e))) {
      return true;
    }

    // Default: retry unknown errors once (they might be temporary)
    // This is safer than not retrying at all
    return true;
  }

  /**
   * Cancel pending retry
   */
  cancelRetry(deliveryLogId) {
    const timer = this.pendingRetries.get(deliveryLogId);
    if (timer) {
      clearTimeout(timer);
      this.pendingRetries.delete(deliveryLogId);
    }
  }

  /**
   * Get delivery status for a message
   */
  async getDeliveryStatus(deliveryLogId) {
    return prisma.messageDeliveryLog.findUnique({
      where: { id: deliveryLogId }
    });
  }

  /**
   * Get failed deliveries for retry
   */
  async getFailedDeliveries(companyId, limit = 50) {
    return prisma.messageDeliveryLog.findMany({
      where: {
        companyId,
        status: DELIVERY_STATUS.FAILED,
        retryCount: { lt: this.maxRetries }
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }

  /**
   * Get delivery stats for company
   */
  async getDeliveryStats(companyId, days = 7) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stats = await prisma.messageDeliveryLog.groupBy({
      by: ['status', 'channelType'],
      where: {
        companyId,
        createdAt: { gte: startDate }
      },
      _count: { id: true }
    });

    return stats.map(s => ({
      status: s.status,
      channelType: s.channelType,
      count: s._count.id
    }));
  }

  /**
   * Cleanup old delivery logs
   */
  async cleanupOldLogs(daysOld = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const result = await prisma.messageDeliveryLog.deleteMany({
      where: {
        createdAt: { lt: cutoffDate },
        status: { in: [DELIVERY_STATUS.SENT, DELIVERY_STATUS.DELIVERED] }
      }
    });

    logger.info(`Cleaned up ${result.count} old delivery logs`);
    return result.count;
  }

  /**
   * Log delivery attempt without retry (for simple tracking)
   */
  async logDelivery({
    companyId,
    conversationId,
    channelType,
    recipientId,
    messageContent,
    messageType = MESSAGE_TYPE.TEXT,
    status = DELIVERY_STATUS.SENT,
    errorMessage = null
  }) {
    return prisma.messageDeliveryLog.create({
      data: {
        companyId,
        conversationId,
        channelType,
        recipientId,
        messageContent: messageContent.substring(0, 5000),
        messageType,
        status,
        errorMessage,
        deliveredAt: status === DELIVERY_STATUS.SENT ? new Date() : null
      }
    });
  }
}

export const messageDeliveryService = new MessageDeliveryService();
export { MessageDeliveryService };









