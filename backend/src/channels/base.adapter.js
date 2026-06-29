/**
 * ===========================================
 * Base Channel Adapter
 * ===========================================
 * Abstract base class for channel adapters
 * Provides common interface for WhatsApp/Facebook
 */

import { logger } from '../config/logger.js';
import { messageDeliveryService, MESSAGE_TYPE, DELIVERY_STATUS } from '../services/messageDelivery.service.js';

/**
 * Message formatting options
 */
export const MESSAGE_FORMAT = {
  PLAIN: 'plain',
  MARKDOWN: 'markdown',
  RICH: 'rich',
};

/**
 * Base Channel Adapter
 */
export class BaseChannelAdapter {
  constructor(channelType) {
    this.channelType = channelType;
    this.io = null;
    this.maxMessageLength = 4000; // Default max message length
    this.retryConfig = {
      maxRetries: 3,
      retryDelay: 1000, // 1 second
      backoffMultiplier: 2,
    };
  }

  /**
   * Set Socket.io instance
   */
  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Send message with delivery tracking
   * Must be implemented by subclasses
   */
  async sendMessage(companyId, recipientId, message, options = {}) {
    throw new Error('sendMessage must be implemented by subclass');
  }

  /**
   * Send message with retry and delivery tracking
   */
  async sendWithTracking({
    companyId,
    conversationId,
    recipientId,
    message,
    messageType = MESSAGE_TYPE.TEXT,
    sendFunction,
    metadata = {},
  }) {
    try {
      const result = await messageDeliveryService.sendWithRetry({
        companyId,
        conversationId,
        channelType: this.channelType,
        recipientId,
        messageContent: message,
        messageType,
        sendFunction,
        metadata,
      });

      return result;
    } catch (error) {
      logger.error(`Failed to send message via ${this.channelType}:`, error);
      
      // Log failed delivery
      await messageDeliveryService.logDelivery({
        companyId,
        conversationId,
        channelType: this.channelType,
        recipientId,
        messageContent: message,
        messageType,
        status: DELIVERY_STATUS.FAILED,
        errorMessage: error.message,
      });

      throw error;
    }
  }

  /**
   * Format message for channel
   */
  formatMessage(message, format = MESSAGE_FORMAT.PLAIN) {
    if (!message) return '';

    let formatted = message;

    // Trim to max length
    if (formatted.length > this.maxMessageLength) {
      formatted = formatted.substring(0, this.maxMessageLength - 3) + '...';
    }

    // Apply format-specific transformations
    switch (format) {
      case MESSAGE_FORMAT.MARKDOWN:
        // Keep markdown as-is for channels that support it
        break;
      case MESSAGE_FORMAT.RICH:
        // Convert to rich format (buttons, cards)
        break;
      case MESSAGE_FORMAT.PLAIN:
      default:
        // Strip markdown for plain text
        formatted = this.stripMarkdown(formatted);
        break;
    }

    return formatted;
  }

  /**
   * Strip markdown formatting
   */
  stripMarkdown(text) {
    return text
      .replace(/\*\*(.*?)\*\*/g, '$1') // Bold
      .replace(/\*(.*?)\*/g, '$1')     // Italic
      .replace(/__(.*?)__/g, '$1')     // Bold alt
      .replace(/_(.*?)_/g, '$1')       // Italic alt
      .replace(/`(.*?)`/g, '$1')       // Code
      .replace(/\[(.*?)\]\(.*?\)/g, '$1'); // Links
  }

  /**
   * Split long message into chunks
   */
  splitMessage(message, maxLength = null) {
    const limit = maxLength || this.maxMessageLength;
    
    if (message.length <= limit) {
      return [message];
    }

    const chunks = [];
    let remaining = message;

    while (remaining.length > 0) {
      if (remaining.length <= limit) {
        chunks.push(remaining);
        break;
      }

      // Find last good break point (newline or space)
      let breakPoint = remaining.lastIndexOf('\n', limit);
      if (breakPoint === -1 || breakPoint < limit * 0.5) {
        breakPoint = remaining.lastIndexOf(' ', limit);
      }
      if (breakPoint === -1 || breakPoint < limit * 0.5) {
        breakPoint = limit;
      }

      chunks.push(remaining.substring(0, breakPoint).trim());
      remaining = remaining.substring(breakPoint).trim();
    }

    return chunks;
  }

  /**
   * Send quick reply options
   * Must be implemented by subclasses
   */
  async sendQuickReplies(companyId, recipientId, message, options) {
    throw new Error('sendQuickReplies must be implemented by subclass');
  }

  /**
   * Notify dashboard of order update
   */
  notifyOrderUpdate(companyId, data) {
    if (this.io) {
      this.io.to(`company:${companyId}`).emit('order:update', data);
      logger.info(`Order update emitted to company:${companyId}`);
    }
  }

  /**
   * Notify dashboard of conversation update
   */
  notifyConversationUpdate(companyId, data) {
    if (this.io) {
      this.io.to(`company:${companyId}`).emit('conversation:update', data);
    }
  }

  /**
   * Build order confirmation message
   */
  buildOrderConfirmationMessage(order, isColloquial = true) {
    const items = JSON.parse(order.items || '[]');
    const itemsList = items.map(i => `• ${i.name} (${i.quantity})`).join('\n');

    if (isColloquial) {
      return `✅ تم تأكيد طلبك بنجاح!

🆔 رقم الطلب: ${order.orderNumber}

📦 المنتجات:
${itemsList}

💰 الإجمالي: ${order.total} ${order.currency}

👤 الاسم: ${order.customerName}
☎️ الهاتف: ${order.customerPhone}
📍 العنوان: ${order.customerAddress}

هيتم التواصل معاك لتأكيد التوصيل! 🚚
شكراً لثقتك فينا 💙`;
    }

    return `✅ تم تأكيد طلبك بنجاح!

🆔 رقم الطلب: ${order.orderNumber}

📦 المنتجات:
${itemsList}

💰 الإجمالي: ${order.total} ${order.currency}

👤 الاسم: ${order.customerName}
☎️ الهاتف: ${order.customerPhone}
📍 العنوان: ${order.customerAddress}

سيتم التواصل معكم لتأكيد التوصيل.
شكراً لثقتكم.`;
  }

  /**
   * Build lead confirmation message
   */
  buildLeadConfirmationMessage(lead, isColloquial = true) {
    if (isColloquial) {
      return `✅ تم استلام بياناتك بنجاح!

🆔 رقم الطلب: ${lead.orderNumber}

👤 الاسم: ${lead.customerName}
☎️ الهاتف: ${lead.customerPhone}

فريقنا هيتواصل معاك في أقرب وقت! 🚀
شكراً لثقتك فينا 💙`;
    }

    return `✅ تم استلام بياناتكم بنجاح!

🆔 رقم الطلب: ${lead.orderNumber}

👤 الاسم: ${lead.customerName}
☎️ الهاتف: ${lead.customerPhone}

سيتواصل فريقنا معكم في أقرب وقت.
شكراً لثقتكم.`;
  }

  /**
   * Build order summary message
   */
  buildOrderSummaryMessage(orderData, company) {
    const items = orderData.items || [];
    const itemsList = items.map(i => 
      `• ${i.name} × ${i.quantity} = ${(i.price || 0) * (i.quantity || 1)} ${company.currency || 'EGP'}`
    ).join('\n');

    const subtotal = items.reduce(
      (sum, i) => sum + (i.price || 0) * (i.quantity || 1), 
      0
    );

    const shippingText = company.shippingFees 
      ? `${company.shippingFees} ${company.currency || 'EGP'}`
      : 'سيتم تحديده حسب العنوان';

    return `✅ ملخص الطلب للتأكيد:

📦 المنتجات:
${itemsList}

💰 المجموع: ${subtotal} ${company.currency || 'EGP'}
🚚 الشحن: ${shippingText}

👤 الاسم: ${orderData.name || orderData.customerName || 'غير محدد'}
☎️ الهاتف: ${orderData.phone || orderData.customerPhone || 'غير محدد'}
📍 العنوان: ${orderData.address || orderData.customerAddress || 'غير محدد'}

هل البيانات صحيحة؟ اكتب "تأكيد" لإتمام الطلب. ✨`;
  }
}

export default BaseChannelAdapter;



