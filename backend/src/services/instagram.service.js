/**
 * ===========================================
 * Instagram Messaging Service
 * ===========================================
 * Handles Instagram Direct Messages via Facebook Graph API
 */

import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { CHANNEL_STATUS, CHANNEL_TYPES } from '../config/constants.js';
import { aiService } from './ai.service.js';
import { mediaProcessorService } from './media-processor.service.js';

class InstagramService {
  constructor() {
    this.graphApiUrl = 'https://graph.facebook.com/v18.0';
    this.appId = process.env.INSTAGRAM_APP_ID || process.env.FACEBOOK_APP_ID;
    this.appSecret = process.env.INSTAGRAM_APP_SECRET || process.env.FACEBOOK_APP_SECRET;
    this.verifyToken = process.env.INSTAGRAM_VERIFY_TOKEN || process.env.FACEBOOK_VERIFY_TOKEN || 'anmka_instagram_verify_2024';
  }

  /**
   * Set Socket.io instance for real-time updates
   */
  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Connect Instagram Business Account
   */
  async connectAccount(companyId, accessToken, instagramAccountId) {
    try {
      logger.info(`Connecting Instagram account for company ${companyId}`);

      // Verify the access token and get account info
      const accountInfo = await this.getAccountInfo(accessToken, instagramAccountId);
      
      if (!accountInfo) {
        throw new Error('Invalid Instagram account or access token');
      }

      // Get long-lived access token
      let longLivedToken = accessToken;
      try {
        const tokenResponse = await axios.get(`${this.graphApiUrl}/oauth/access_token`, {
          params: {
            grant_type: 'fb_exchange_token',
            client_id: this.appId,
            client_secret: this.appSecret,
            fb_exchange_token: accessToken
          }
        });
        longLivedToken = tokenResponse.data.access_token;
        logger.info('Got long-lived token for Instagram');
      } catch (tokenError) {
        logger.warn('Could not get long-lived token, using short-lived:', tokenError.message);
      }

      // Create or update channel
      const channel = await prisma.channel.upsert({
        where: {
          companyId_type: {
            companyId,
            type: CHANNEL_TYPES.INSTAGRAM
          }
        },
        create: {
          companyId,
          type: CHANNEL_TYPES.INSTAGRAM,
          name: accountInfo.username || 'Instagram',
          accessToken: longLivedToken,
          pageId: instagramAccountId,
          appId: this.appId,
          appSecret: this.appSecret,
          verifyToken: this.verifyToken,
          status: CHANNEL_STATUS.CONNECTED,
          lastActiveAt: new Date()
        },
        update: {
          accessToken: longLivedToken,
          pageId: instagramAccountId,
          name: accountInfo.username || 'Instagram',
          status: CHANNEL_STATUS.CONNECTED,
          lastActiveAt: new Date()
        }
      });

      logger.info(`Instagram connected for company ${companyId}: @${accountInfo.username}`);

      return {
        ...channel,
        accountInfo
      };

    } catch (error) {
      logger.error('Failed to connect Instagram:', error);
      throw error;
    }
  }

  /**
   * Get Instagram account info
   */
  async getAccountInfo(accessToken, instagramAccountId) {
    try {
      const response = await axios.get(`${this.graphApiUrl}/${instagramAccountId}`, {
        params: {
          fields: 'id,username,name,profile_picture_url,followers_count,media_count',
          access_token: accessToken
        }
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to get Instagram account info:', error.response?.data || error.message);
      return null;
    }
  }

  /**
   * Get connection status
   */
  async getStatus(companyId) {
    try {
      const channel = await prisma.channel.findFirst({
        where: {
          companyId,
          type: CHANNEL_TYPES.INSTAGRAM
        }
      });

      if (!channel) {
        return { status: 'disconnected' };
      }

      // Verify token is still valid
      if (channel.accessToken && channel.pageId) {
        try {
          const accountInfo = await this.getAccountInfo(channel.accessToken, channel.pageId);
          if (accountInfo) {
            return {
              status: 'connected',
              username: accountInfo.username,
              name: accountInfo.name,
              profilePicture: accountInfo.profile_picture_url,
              followersCount: accountInfo.followers_count,
              pageId: channel.pageId
            };
          }
        } catch {
          // Token expired or invalid
          await prisma.channel.update({
            where: { id: channel.id },
            data: { status: CHANNEL_STATUS.ERROR }
          });
          return { status: 'error', message: 'Token expired' };
        }
      }

      return { status: channel.status?.toLowerCase() || 'disconnected' };

    } catch (error) {
      logger.error('Failed to get Instagram status:', error);
      return { status: 'error', message: error.message };
    }
  }

  /**
   * Disconnect Instagram
   */
  async disconnect(companyId) {
    try {
      await prisma.channel.updateMany({
        where: {
          companyId,
          type: CHANNEL_TYPES.INSTAGRAM
        },
        data: {
          status: CHANNEL_STATUS.DISCONNECTED,
          accessToken: null
        }
      });

      logger.info(`Instagram disconnected for company ${companyId}`);
      return { success: true };

    } catch (error) {
      logger.error('Failed to disconnect Instagram:', error);
      throw error;
    }
  }

  /**
   * Verify webhook
   */
  verifyWebhook(mode, token, challenge) {
    if (mode === 'subscribe' && token === this.verifyToken) {
      logger.info('Instagram webhook verified');
      return challenge;
    }
    throw new Error('Webhook verification failed');
  }

  /**
   * Handle incoming webhook
   */
  async handleWebhook(body) {
    try {
      logger.info('Instagram webhook received:', JSON.stringify(body, null, 2));

      // Instagram webhooks come through the same endpoint as Facebook
      if (body.object === 'instagram') {
        for (const entry of body.entry || []) {
          // Handle messaging events
          if (entry.messaging) {
            for (const event of entry.messaging) {
              await this.handleMessagingEvent(event);
            }
          }
        }
      }

    } catch (error) {
      logger.error('Failed to handle Instagram webhook:', error);
    }
  }

  /**
   * Handle messaging event
   */
  async handleMessagingEvent(event) {
    try {
      const senderId = event.sender?.id;
      const recipientId = event.recipient?.id;
      const message = event.message;

      if (!senderId || !message || message.is_echo) {
        return;
      }

      logger.info(`Instagram message from ${senderId}: ${message.text || '[media]'}`);

      // Find channel by Instagram account ID
      const channel = await prisma.channel.findFirst({
        where: {
          pageId: recipientId,
          type: CHANNEL_TYPES.INSTAGRAM
        },
        include: { company: true }
      });

      if (!channel) {
        logger.warn(`No Instagram channel found for account ${recipientId}`);
        return;
      }

      // Check if bot is enabled
      if (!channel.company.botEnabled) {
        logger.info(`Bot disabled for company ${channel.companyId}`);
        return;
      }

      // Get or create conversation
      let conversation = await prisma.conversation.findFirst({
        where: {
          companyId: channel.companyId,
          userIdentifier: senderId,
          channelType: CHANNEL_TYPES.INSTAGRAM,
          status: 'ACTIVE'
        }
      });

      if (!conversation) {
        // Get user profile
        const userProfile = await this.getUserProfile(channel.accessToken, senderId);
        
        conversation = await prisma.conversation.create({
          data: {
            companyId: channel.companyId,
            userIdentifier: senderId,
            userName: userProfile?.name || userProfile?.username || 'Instagram User',
            channelType: CHANNEL_TYPES.INSTAGRAM,
            channelId: channel.id,
            status: 'ACTIVE'
          }
        });
      }

      // Save user message
      const userMessage = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'USER',
          content: message.text || '[Media message]',
          metadata: JSON.stringify({
            instagramSenderId: senderId,
            messageId: message.mid,
            attachments: message.attachments
          })
        }
      });

      // Emit to dashboard
      if (this.io) {
        this.io.to(`company:${channel.companyId}`).emit('new_message', {
          conversationId: conversation.id,
          message: userMessage,
          channel: 'instagram'
        });
      }

      // Generate AI response
      let messageText = message.text || '';
      const attachments = message.attachments || [];
      
      // Process media attachments if present
      if (attachments.length > 0) {
        logger.info(`Instagram message has ${attachments.length} attachment(s)`);
        
        try {
          // Create download function for Instagram (similar to Facebook)
          const downloadAttachment = async (attachment) => {
            try {
              const attachmentUrl = attachment.payload?.url;
              
              if (!attachmentUrl) {
                logger.warn(`No URL found for Instagram attachment type: ${attachment.type}`);
                return null;
              }
              
              // Download attachment
              const response = await axios.get(attachmentUrl, {
                responseType: 'arraybuffer',
                headers: {
                  'Authorization': `Bearer ${channel.accessToken}`
                },
                timeout: 30000
              });
              
              if (attachment.type === 'image') {
                // Return as base64 data URL for image
                const contentType = response.headers['content-type'] || 'image/jpeg';
                const base64 = Buffer.from(response.data).toString('base64');
                return `data:${contentType};base64,${base64}`;
              }
              
              // Return as buffer for other types
              return Buffer.from(response.data);
            } catch (error) {
              logger.error(`Error downloading Instagram attachment:`, error);
              return null;
            }
          };
          
          // Process attachments
          const mediaResult = await mediaProcessorService.processAttachments({
            company: channel.company,
            attachments,
            messageText,
            channelType: CHANNEL_TYPES.INSTAGRAM,
            downloadAttachment
          });
          
          if (mediaResult.processedMessage) {
            messageText = mediaResult.processedMessage;
            logger.info(`Instagram media processed: hasMedia=${mediaResult.hasMedia}`);
          }
        } catch (mediaError) {
          logger.error(`Error processing Instagram media:`, mediaError);
          // Continue with original text
        }
      }
      
      if (messageText) {
        let aiResponse;
        try {
          aiResponse = await aiService.generateResponse({
            companyId: channel.companyId,
            conversationId: conversation.id,
            userIdentifier: senderId,
            message: messageText,
            channelType: 'INSTAGRAM'
          });
        } catch (aiError) {
          // If bot is disabled, don't send any message
          if (aiError.message === 'BOT_DISABLED') {
            logger.info(`Bot disabled for company ${channel.companyId} - not sending response to Instagram user ${senderId}`);
            return;
          }
          // Re-throw other errors
          throw aiError;
        }

        // Get AI response text
        const responseText = aiResponse.message || aiResponse.response || '';
        
        if (!responseText) {
          logger.warn(`Empty AI response for Instagram message from ${senderId}`);
          return;
        }

        // Save AI response
        const assistantMessage = await prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: 'ASSISTANT',
            content: responseText,
            tokens: aiResponse.tokens || aiResponse.tokensUsed || 0
          }
        });

        // Send response to Instagram
        await this.sendMessage(channel.accessToken, channel.pageId, senderId, responseText);

        // Emit to dashboard
        if (this.io) {
          this.io.to(`company:${channel.companyId}`).emit('new_message', {
            conversationId: conversation.id,
            message: assistantMessage,
            channel: 'instagram'
          });
        }
      }

      // Update conversation
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() }
      });

    } catch (error) {
      // If bot is disabled, don't send any error message
      if (error.message === 'BOT_DISABLED') {
        logger.info(`Bot disabled - not sending error message to Instagram user`);
        return;
      }
      logger.error('Failed to handle Instagram messaging event:', error);
    }
  }

  /**
   * Get user profile
   */
  async getUserProfile(accessToken, userId) {
    try {
      const response = await axios.get(`${this.graphApiUrl}/${userId}`, {
        params: {
          fields: 'id,name,username,profile_pic',
          access_token: accessToken
        }
      });
      return response.data;
    } catch (error) {
      logger.warn('Could not get Instagram user profile:', error.message);
      return null;
    }
  }

  /**
   * Send message to Instagram user
   * Uses the Instagram Graph API for sending messages
   * Updated to handle both new and old API formats with better error handling
   */
  async sendMessage(accessToken, instagramAccountId, recipientId, text) {
    try {
      if (!instagramAccountId) {
        throw new Error('Missing instagramAccountId (channel.pageId) for sendMessage');
      }
      if (!recipientId) {
        throw new Error('Missing recipientId for sendMessage');
      }
      if (!text || text.trim() === '') {
        throw new Error('Missing or empty text for sendMessage');
      }

      logger.info(`[Instagram] Attempting to send message to ${recipientId} via account ${instagramAccountId}`);
      logger.info(`[Instagram] Message length: ${text.length}, accessToken exists: ${!!accessToken}`);

      const methods = [
        // Method 1: Instagram Graph API with Human Agent tag (recommended for newer API)
        async () => {
          const url = `${this.graphApiUrl}/${instagramAccountId}/messages`;
          const payload = {
            recipient: { id: String(recipientId) },
            message: { text: String(text) },
            messaging_type: 'RESPONSE'
          };
          logger.info(`[Instagram Method 1] POST ${url}`);
          const response = await axios.post(url, payload, {
            params: { access_token: accessToken },
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000
          });
          return { response, method: 'Instagram Graph API (messaging_type)' };
        },
        
        // Method 2: Simple Instagram Graph API format
        async () => {
          const url = `${this.graphApiUrl}/${instagramAccountId}/messages`;
          const payload = {
            recipient: { id: String(recipientId) },
            message: { text: String(text) }
          };
          logger.info(`[Instagram Method 2] POST ${url}`);
          const response = await axios.post(url, payload, {
            params: { access_token: accessToken },
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000
          });
          return { response, method: 'Instagram Graph API (simple)' };
        },
        
        // Method 3: Facebook Messenger-style /me/messages
        async () => {
          const url = `${this.graphApiUrl}/me/messages`;
          const payload = {
            recipient: { id: String(recipientId) },
            message: { text: String(text) }
          };
          logger.info(`[Instagram Method 3] POST ${url}`);
          const response = await axios.post(url, payload, {
            params: { access_token: accessToken },
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000
          });
          return { response, method: '/me/messages (Messenger style)' };
        },
        
        // Method 4: With page_id in URL (older format)
        async () => {
          const url = `${this.graphApiUrl}/${instagramAccountId}/messages`;
          const payload = {
            messaging_product: 'instagram',
            recipient: { id: String(recipientId) },
            message: { text: String(text) }
          };
          logger.info(`[Instagram Method 4] POST ${url} with messaging_product`);
          const response = await axios.post(url, payload, {
            params: { access_token: accessToken },
            headers: { 'Content-Type': 'application/json' },
            timeout: 30000
          });
          return { response, method: 'Instagram with messaging_product' };
        }
      ];

      let lastError = null;
      for (let i = 0; i < methods.length; i++) {
        try {
          const result = await methods[i]();
          logger.info(`[Instagram] ✅ Message sent successfully using ${result.method}`);
          logger.info(`[Instagram] Response:`, JSON.stringify(result.response.data, null, 2));
          return result.response.data;
        } catch (error) {
          const errCode = error.response?.data?.error?.code;
          const errMsg = error.response?.data?.error?.message || error.message;
          logger.warn(`[Instagram Method ${i + 1}] Failed: code=${errCode}, message=${errMsg?.substring(0, 100)}`);
          lastError = error;
          
          // If it's an auth error, don't try other methods
          if (errCode === 190 || errCode === 10 || errCode === 200) {
            logger.error(`[Instagram] Auth/permission error detected, stopping retry attempts`);
            break;
          }
        }
      }

      // All methods failed
      const errorDetails = {
        message: lastError?.message,
        status: lastError?.response?.status,
        instagramAccountId,
        recipientId,
        errorCode: lastError?.response?.data?.error?.code,
        errorType: lastError?.response?.data?.error?.type,
        errorMessage: lastError?.response?.data?.error?.message,
        errorSubcode: lastError?.response?.data?.error?.error_subcode,
        fbTraceId: lastError?.response?.data?.error?.fbtrace_id,
      };
      
      logger.error('[Instagram] ❌ All send methods failed:', JSON.stringify(errorDetails, null, 2));
      
      // Provide specific guidance based on error codes
      const errorCode = lastError?.response?.data?.error?.code;
      if (errorCode === 10 || errorCode === 200) {
        logger.error('[Instagram] ⚠️ Permission error - ensure instagram_manage_messages permission is approved');
      } else if (errorCode === 190) {
        logger.error('[Instagram] ⚠️ Access token is invalid or expired - user needs to reconnect Instagram');
      } else if (errorCode === 100) {
        logger.error('[Instagram] ⚠️ Invalid parameter - check recipientId format');
      }
      
      throw lastError;
    } catch (error) {
      logger.error('[Instagram] sendMessage exception:', error.message);
      throw error;
    }
  }

  /**
   * Send message with quick replies
   */
  async sendQuickReplies(accessToken, instagramAccountId, recipientId, text, quickReplies) {
    try {
      if (!instagramAccountId) {
        throw new Error('Missing instagramAccountId (channel.pageId) for sendQuickReplies');
      }
      const response = await axios.post(
        `${this.graphApiUrl}/${instagramAccountId}/messages`,
        {
          messaging_product: 'instagram',
          recipient: { id: recipientId },
          message: {
            text,
            quick_replies: quickReplies.map(qr => ({
              content_type: 'text',
              title: qr.title,
              payload: qr.payload
            }))
          }
        },
        {
          params: { access_token: accessToken }
        }
      );

      return response.data;

    } catch (error) {
      logger.error('Failed to send Instagram quick replies:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      throw error;
    }
  }

  /**
   * Send image message
   */
  async sendImage(accessToken, instagramAccountId, recipientId, imageUrl) {
    try {
      if (!instagramAccountId) {
        throw new Error('Missing instagramAccountId (channel.pageId) for sendImage');
      }
      const response = await axios.post(
        `${this.graphApiUrl}/${instagramAccountId}/messages`,
        {
          messaging_product: 'instagram',
          recipient: { id: recipientId },
          message: {
            attachment: {
              type: 'image',
              payload: { url: imageUrl }
            }
          }
        },
        {
          params: { access_token: accessToken }
        }
      );

      return response.data;

    } catch (error) {
      logger.error('Failed to send Instagram image:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      });
      throw error;
    }
  }
}

export const instagramService = new InstagramService();




