/**
 * ===========================================
 * Facebook Channel Adapter
 * ===========================================
 * Adapts Facebook Messenger functionality
 * with unified message interface
 */

import { BaseChannelAdapter, MESSAGE_FORMAT } from './base.adapter.js';
import { CHANNEL_TYPES } from '../config/constants.js';
import { logger } from '../config/logger.js';
import { MESSAGE_TYPE } from '../services/messageDelivery.service.js';

const FB_API_VERSION = 'v18.0';

class FacebookAdapter extends BaseChannelAdapter {
  constructor() {
    super(CHANNEL_TYPES.FACEBOOK);
    this.maxMessageLength = 2000; // Facebook Messenger limit
  }

  /**
   * Send text message
   */
  async sendMessage(companyId, recipientId, message, options = {}) {
    const { accessToken, conversationId } = options;

    if (!accessToken) {
      throw new Error('Facebook access token required');
    }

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
        conversationId,
        recipientId,
        message: chunk,
        messageType: options.messageType || MESSAGE_TYPE.TEXT,
        sendFunction: async () => {
          await this.sendFacebookMessage(accessToken, recipientId, chunk);
        },
        metadata: options.metadata,
      });
    }

    logger.info(`Facebook message sent to ${recipientId}`);
    return { success: true };
  }

  /**
   * Send message via Facebook Graph API
   */
  async sendFacebookMessage(accessToken, recipientId, message) {
    const url = `https://graph.facebook.com/${FB_API_VERSION}/me/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text: message },
        access_token: accessToken,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      const errorMessage = error.error?.message || 'Unknown error';
      
      // Check for token expiration
      if (errorMessage.includes('expired') || error.error?.code === 190) {
        logger.error(`Facebook token expired for recipient ${recipientId}`);
      }
      
      throw new Error(`Facebook API error: ${errorMessage}`);
    }

    return response.json();
  }

  /**
   * Send message with voice
   */
  async sendMessageWithVoice(companyId, recipientId, message, voiceUrl, options = {}) {
    const { accessToken } = options;

    if (!accessToken) {
      throw new Error('Facebook access token required');
    }

    try {
      if (voiceUrl) {
        const path = await import('path');
        const fs = await import('fs/promises');

        const audioPath = path.default.join(
          process.cwd(),
          voiceUrl.replace(/^\//, '')
        );

        try {
          await fs.default.access(audioPath);

          const baseUrl = process.env.FRONTEND_URL || process.env.API_URL || 'https://workflow.anmka.com';
          const voicePath = voiceUrl.startsWith('/') ? voiceUrl : `/${voiceUrl}`;
          const publicAudioUrl = `${baseUrl}${voicePath}`;

          // Send audio attachment
          const audioResponse = await fetch(
            `https://graph.facebook.com/${FB_API_VERSION}/me/messages`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                recipient: { id: recipientId },
                message: {
                  attachment: {
                    type: 'audio',
                    payload: { url: publicAudioUrl, is_reusable: false },
                  },
                },
                access_token: accessToken,
              }),
            }
          );

          if (audioResponse.ok) {
            logger.info(`Facebook voice message sent to ${recipientId}`);
          }
        } catch (audioError) {
          logger.warn('Audio file not accessible, sending text only');
        }
      }

      // Always send text message
      await this.sendFacebookMessage(accessToken, recipientId, message);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Facebook message:`, error);
      throw error;
    }
  }

  /**
   * Send image with optional caption
   */
  async sendImage(companyId, recipientId, imageUrl, caption = '', options = {}) {
    const { accessToken } = options;

    if (!accessToken) {
      throw new Error('Facebook access token required');
    }

    try {
      // Send image
      await fetch(`https://graph.facebook.com/${FB_API_VERSION}/me/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: {
            attachment: {
              type: 'image',
              payload: { url: imageUrl, is_reusable: false },
            },
          },
          access_token: accessToken,
        }),
      });

      // Send caption as separate message if provided
      if (caption) {
        await this.sendFacebookMessage(accessToken, recipientId, caption);
      }

      logger.info(`Facebook image sent to ${recipientId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Facebook image:`, error);
      throw error;
    }
  }

  /**
   * Send quick replies (Facebook native quick replies)
   */
  async sendQuickReplies(companyId, recipientId, message, options, accessToken) {
    if (!accessToken) {
      throw new Error('Facebook access token required');
    }

    const quickReplies = options.map(opt => ({
      content_type: 'text',
      title: opt.label || opt,
      payload: opt.payload || opt.label || opt,
    }));

    const response = await fetch(
      `https://graph.facebook.com/${FB_API_VERSION}/me/messages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: {
            text: message,
            quick_replies: quickReplies,
          },
          access_token: accessToken,
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Facebook API error: ${error.error?.message}`);
    }

    return response.json();
  }

  /**
   * Send order confirmation
   */
  async sendOrderConfirmation(companyId, recipientId, order, conversationId, accessToken) {
    const message = this.buildOrderConfirmationMessage(order, true);
    
    return this.sendWithTracking({
      companyId,
      conversationId,
      recipientId,
      message,
      messageType: MESSAGE_TYPE.ORDER_CONFIRMATION,
      sendFunction: async () => {
        await this.sendFacebookMessage(accessToken, recipientId, message);
      },
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });
  }

  /**
   * Send lead confirmation
   */
  async sendLeadConfirmation(companyId, recipientId, lead, conversationId, accessToken) {
    const message = this.buildLeadConfirmationMessage(lead, true);
    
    return this.sendWithTracking({
      companyId,
      conversationId,
      recipientId,
      message,
      messageType: MESSAGE_TYPE.ORDER_CONFIRMATION,
      sendFunction: async () => {
        await this.sendFacebookMessage(accessToken, recipientId, message);
      },
      metadata: { leadId: lead.id, orderNumber: lead.orderNumber },
    });
  }

  /**
   * Reply to a comment
   */
  async replyToComment(accessToken, commentId, message) {
    const response = await fetch(
      `https://graph.facebook.com/${FB_API_VERSION}/${commentId}/comments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          access_token: accessToken,
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`Facebook API error: ${error.error?.message}`);
    }

    return response.json();
  }

  /**
   * Send private reply to comment
   */
  async sendPrivateReply(accessToken, commentId, recipientId, message) {
    try {
      // Try private_replies API first
      const response = await fetch(
        `https://graph.facebook.com/${FB_API_VERSION}/${commentId}/private_replies`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            access_token: accessToken,
          }),
        }
      );

      if (response.ok) {
        return response.json();
      }

      // Fallback to direct message
      logger.warn('Private reply failed, trying direct message');
      return this.sendFacebookMessage(accessToken, recipientId, message);
    } catch (error) {
      logger.error('Failed to send private reply:', error);
      throw error;
    }
  }

  /**
   * Format message for Facebook
   * Facebook Messenger doesn't support markdown
   */
  formatMessage(message, format = MESSAGE_FORMAT.PLAIN) {
    // Strip all markdown formatting for Facebook
    let formatted = this.stripMarkdown(message);

    // Trim to max length
    if (formatted.length > this.maxMessageLength) {
      formatted = formatted.substring(0, this.maxMessageLength - 3) + '...';
    }

    return formatted;
  }
}

export const facebookAdapter = new FacebookAdapter();
export { FacebookAdapter };



