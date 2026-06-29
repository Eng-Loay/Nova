/**
 * ===========================================
 * WhatsApp Channel Adapter
 * ===========================================
 * Adapts WhatsApp-specific functionality
 * with unified message interface
 */

import { BaseChannelAdapter, MESSAGE_FORMAT } from './base.adapter.js';
import { CHANNEL_TYPES } from '../config/constants.js';
import { logger } from '../config/logger.js';
import { MESSAGE_TYPE } from '../services/messageDelivery.service.js';

class WhatsAppAdapter extends BaseChannelAdapter {
  constructor() {
    super(CHANNEL_TYPES.WHATSAPP);
    this.maxMessageLength = 4096; // WhatsApp limit
    this.clients = null; // Will be set from whatsapp.service.js
  }

  /**
   * Set WhatsApp clients reference
   */
  setClients(clients) {
    this.clients = clients;
  }

  /**
   * Get WhatsApp client for company
   */
  getClient(companyId) {
    if (!this.clients) {
      throw new Error('WhatsApp clients not initialized');
    }
    return this.clients.get(companyId);
  }

  /**
   * Send text message
   */
  async sendMessage(companyId, recipientId, message, options = {}) {
    const client = this.getClient(companyId);
    
    if (!client) {
      throw new Error(`WhatsApp client not connected for company ${companyId}`);
    }

    // Format recipient ID
    const chatId = this.formatChatId(recipientId);

    // Format message
    const formattedMessage = this.formatMessage(
      message, 
      options.format || MESSAGE_FORMAT.PLAIN
    );

    // Split if too long
    const chunks = this.splitMessage(formattedMessage);

    // Send each chunk
    for (const chunk of chunks) {
      await this.sendWithTracking({
        companyId,
        conversationId: options.conversationId,
        recipientId: chatId,
        message: chunk,
        messageType: options.messageType || MESSAGE_TYPE.TEXT,
        sendFunction: async () => {
          await client.sendMessage(chatId, chunk);
        },
        metadata: options.metadata,
      });
    }

    logger.info(`WhatsApp message sent to ${chatId}`);
    return { success: true };
  }

  /**
   * Send message with voice
   */
  async sendMessageWithVoice(companyId, recipientId, message, voiceUrl, options = {}) {
    const client = this.getClient(companyId);
    
    if (!client) {
      throw new Error(`WhatsApp client not connected for company ${companyId}`);
    }

    const chatId = this.formatChatId(recipientId);

    try {
      if (voiceUrl) {
        const path = await import('path');
        const fs = await import('fs/promises');
        const { MessageMedia } = await import('whatsapp-web.js');

        const audioPath = path.default.join(
          process.cwd(),
          voiceUrl.replace(/^\//, '')
        );

        try {
          await fs.default.access(audioPath);
          const media = MessageMedia.fromFilePath(audioPath);

          await client.sendMessage(chatId, media, {
            caption: message,
          });

          logger.info(`WhatsApp voice message sent to ${chatId}`);
          return { success: true, withVoice: true };
        } catch (audioError) {
          logger.warn('Audio file not accessible, sending text only');
        }
      }

      // Fallback to text only
      await client.sendMessage(chatId, message);
      return { success: true, withVoice: false };
    } catch (error) {
      logger.error(`Error sending WhatsApp message:`, error);
      throw error;
    }
  }

  /**
   * Send image with optional caption
   */
  async sendImage(companyId, recipientId, imageUrl, caption = '') {
    const client = this.getClient(companyId);
    
    if (!client) {
      throw new Error(`WhatsApp client not connected for company ${companyId}`);
    }

    const chatId = this.formatChatId(recipientId);

    try {
      const { default: pkg } = await import('whatsapp-web.js');
      const { MessageMedia } = pkg;

      let media;

      if (imageUrl.startsWith('data:')) {
        const matches = imageUrl.match(/^data:(.+);base64,(.*)$/);
        if (matches) {
          media = new MessageMedia(matches[1], matches[2]);
        }
      } else if (imageUrl.startsWith('http')) {
        media = await MessageMedia.fromUrl(imageUrl, { unsafeMime: true });
      } else if (imageUrl.startsWith('/')) {
        const fs = await import('fs');
        const path = await import('path');
        const fullPath = path.join(process.cwd(), imageUrl);
        
        if (fs.existsSync(fullPath)) {
          media = MessageMedia.fromFilePath(fullPath);
        }
      }

      if (!media) {
        throw new Error('Could not create media from image URL');
      }

      await client.sendMessage(chatId, media, {
        caption: caption || undefined,
      });

      logger.info(`WhatsApp image sent to ${chatId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending WhatsApp image:`, error);
      throw error;
    }
  }

  /**
   * Send quick replies (WhatsApp uses numbered options)
   */
  async sendQuickReplies(companyId, recipientId, message, options) {
    const optionsList = options
      .map((opt, idx) => `${idx + 1}️⃣ ${opt.label || opt}`)
      .join('\n');

    const fullMessage = `${message}\n\n${optionsList}\n\nاختار رقم الاختيار المناسب`;

    return this.sendMessage(companyId, recipientId, fullMessage);
  }

  /**
   * Send order confirmation
   */
  async sendOrderConfirmation(companyId, recipientId, order, conversationId) {
    const message = this.buildOrderConfirmationMessage(order, true);
    
    return this.sendWithTracking({
      companyId,
      conversationId,
      recipientId: this.formatChatId(recipientId),
      message,
      messageType: MESSAGE_TYPE.ORDER_CONFIRMATION,
      sendFunction: async () => {
        const client = this.getClient(companyId);
        await client.sendMessage(this.formatChatId(recipientId), message);
      },
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });
  }

  /**
   * Send lead confirmation
   */
  async sendLeadConfirmation(companyId, recipientId, lead, conversationId) {
    const message = this.buildLeadConfirmationMessage(lead, true);
    
    return this.sendWithTracking({
      companyId,
      conversationId,
      recipientId: this.formatChatId(recipientId),
      message,
      messageType: MESSAGE_TYPE.ORDER_CONFIRMATION,
      sendFunction: async () => {
        const client = this.getClient(companyId);
        await client.sendMessage(this.formatChatId(recipientId), message);
      },
      metadata: { leadId: lead.id, orderNumber: lead.orderNumber },
    });
  }

  /**
   * Format chat ID for WhatsApp
   * Preserves @lid format for linked devices
   */
  formatChatId(recipientId) {
    if (recipientId.includes('@c.us') || recipientId.includes('@lid')) {
      return recipientId;
    }
    // Remove non-numeric characters and add @c.us
    return `${recipientId.replace(/[^\d]/g, '')}@c.us`;
  }

  /**
   * Extract phone number from chat ID
   * Handles both @c.us and @lid formats
   */
  extractPhoneNumber(chatId) {
    return chatId.replace('@c.us', '').replace('@lid', '').replace(/[^\d]/g, '');
  }

  /**
   * Format message for WhatsApp
   * WhatsApp supports basic markdown: *bold*, _italic_, ~strikethrough~, ```code```
   */
  formatMessage(message, format = MESSAGE_FORMAT.PLAIN) {
    let formatted = message;

    // Convert markdown bold ** to WhatsApp * format
    formatted = formatted.replace(/\*\*(.+?)\*\*/g, '*$1*');

    // Trim to max length
    if (formatted.length > this.maxMessageLength) {
      formatted = formatted.substring(0, this.maxMessageLength - 3) + '...';
    }

    return formatted;
  }
}

export const whatsappAdapter = new WhatsAppAdapter();
export { WhatsAppAdapter };


