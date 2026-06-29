/**
 * ===========================================
 * Telegram Bot Service
 * ===========================================
 * Handles Telegram bot integration using webhook
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { aiService } from './ai.service.js';
import { mediaProcessorService } from './media-processor.service.js';
import { conversationStateManager } from './conversationState.service.js';
import { messageDeliveryService, MESSAGE_TYPE } from './messageDelivery.service.js';
import { CHANNEL_STATUS, CHANNEL_TYPES } from '../config/constants.js';

class TelegramService {
  constructor() {
    this.io = null;
    this.bots = new Map(); // companyId -> bot instance
  }

  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Initialize Telegram bot for a company
   */
  async initializeBot(companyId, botToken) {
    try {
      // Telegram bots are stateless - we use webhooks instead of polling
      // The bot token is stored in the channel configuration
      logger.info(`Telegram bot initialized for company ${companyId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error initializing Telegram bot for company ${companyId}:`, error);
      throw error;
    }
  }

  /**
   * Handle incoming Telegram webhook update
   */
  async handleWebhookUpdate(companyId, update) {
    try {
      // Telegram sends updates via webhook
      if (!update.message && !update.callback_query) {
        return;
      }

      const message = update.message || update.callback_query.message;
      const chatId = message.chat.id;
      const userId = message.from.id.toString();
      const userName = message.from.first_name + (message.from.last_name ? ` ${message.from.last_name}` : '');
      const messageText = message.text || (update.callback_query ? update.callback_query.data : '');

      logger.info(`Telegram message from ${userId} (${userName}) in company ${companyId}: ${messageText?.substring(0, 50) || '(media)'}`);

      // Get company and channel
      const channel = await prisma.channel.findFirst({
        where: {
          companyId,
          type: CHANNEL_TYPES.TELEGRAM,
          status: CHANNEL_STATUS.CONNECTED,
        },
        include: { company: true },
      });

      if (!channel) {
        logger.warn(`No active Telegram channel found for company ${companyId}`);
        return;
      }

      const company = channel.company;

      if (!company.botEnabled) {
        logger.warn(`Bot disabled for company ${companyId}`);
        return;
      }

      // Get or create conversation
      let conversation = await prisma.conversation.findFirst({
        where: {
          companyId,
          userIdentifier: userId,
          channelType: CHANNEL_TYPES.TELEGRAM,
          status: 'ACTIVE',
        },
      });

      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: {
            companyId,
            userIdentifier: userId,
            userName,
            channelType: CHANNEL_TYPES.TELEGRAM,
          },
        });
      }

      // Get or create conversation state
      const conversationState = await conversationStateManager.getOrCreateState(
        companyId,
        conversation.id,
        userId,
        CHANNEL_TYPES.TELEGRAM
      );

      // Process message and media using universal media processor
      let processedMessage = messageText || '';
      let imageUrls = [];
      let hasMedia = false;

      // Handle media attachments (photos, voice, audio, video, documents)
      const attachments = [];
      
      // Handle photos
      if (message.photo && message.photo.length > 0) {
        const photo = message.photo[message.photo.length - 1]; // Get largest photo
        const fileId = photo.file_id;
        const fileUrl = await this.getFileUrl(channel.accessToken, fileId);
        if (fileUrl) {
          attachments.push({
            type: 'image',
            url: fileUrl,
            fileId,
            mimetype: 'image/jpeg',
          });
          imageUrls.push(fileUrl);
          hasMedia = true;
        }
      }

      // Handle voice messages
      if (message.voice) {
        const fileId = message.voice.file_id;
        const fileUrl = await this.getFileUrl(channel.accessToken, fileId);
        if (fileUrl) {
          attachments.push({
            type: 'audio',
            url: fileUrl,
            fileId,
            mimetype: message.voice.mime_type || 'audio/ogg',
            duration: message.voice.duration,
          });
          hasMedia = true;
        }
      }

      // Handle audio files
      if (message.audio) {
        const fileId = message.audio.file_id;
        const fileUrl = await this.getFileUrl(channel.accessToken, fileId);
        if (fileUrl) {
          attachments.push({
            type: 'audio',
            url: fileUrl,
            fileId,
            mimetype: message.audio.mime_type || 'audio/mpeg',
            duration: message.audio.duration,
          });
          hasMedia = true;
        }
      }

      // Handle video
      if (message.video) {
        const fileId = message.video.file_id;
        const fileUrl = await this.getFileUrl(channel.accessToken, fileId);
        if (fileUrl) {
          attachments.push({
            type: 'video',
            url: fileUrl,
            fileId,
            mimetype: message.video.mime_type || 'video/mp4',
          });
          hasMedia = true;
        }
      }

      // Handle documents
      if (message.document) {
        const fileId = message.document.file_id;
        const mimeType = message.document.mime_type || '';
        if (mimeType.startsWith('image/')) {
          const fileUrl = await this.getFileUrl(channel.accessToken, fileId);
          if (fileUrl) {
            attachments.push({
              type: 'image',
              url: fileUrl,
              fileId,
              mimetype: mimeType,
            });
            imageUrls.push(fileUrl);
            hasMedia = true;
          }
        }
      }

      // Process media using universal media processor
      if (hasMedia && attachments.length > 0) {
        try {
          const downloadAttachment = async (attachment) => {
            // Download file from Telegram
            const response = await fetch(attachment.url);
            if (!response.ok) throw new Error('Failed to download file');
            return await response.arrayBuffer();
          };

          for (const attachment of attachments) {
            if (attachment.type === 'image') {
              const mediaResult = await mediaProcessorService.processImage({
                company,
                attachment: {
                  url: attachment.url,
                  mimetype: attachment.mimetype,
                },
                messageText: processedMessage,
                downloadAttachment,
                channelType: CHANNEL_TYPES.TELEGRAM,
              });

              if (mediaResult.processedMessage) {
                processedMessage = mediaResult.processedMessage;
              }
            } else if (attachment.type === 'audio') {
              const mediaResult = await mediaProcessorService.processAudio({
                company,
                attachment: {
                  url: attachment.url,
                  mimetype: attachment.mimetype,
                },
                messageText: processedMessage,
                downloadAttachment,
                channelType: CHANNEL_TYPES.TELEGRAM,
              });

              if (mediaResult.processedMessage) {
                processedMessage = mediaResult.processedMessage;
              }
            }
          }
        } catch (error) {
          logger.error('Error processing Telegram media:', error);
        }
      }

      // Save user message
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'USER',
          content: processedMessage || '[رسالة وسائط]',
          metadata: JSON.stringify({
            telegramChatId: chatId,
            telegramUserId: userId,
            hasMedia: imageUrls.length > 0,
          }),
        },
      });

      // Emit to dashboard
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('new_message', {
          conversationId: conversation.id,
          channel: 'telegram',
        });
      }

      // Generate AI response
      if (processedMessage || imageUrls.length > 0 || hasMedia) {
        const response = await aiService.generateResponse({
          companyId,
          conversationId: conversation.id,
          userIdentifier: userId,
          message: processedMessage,
          channelType: CHANNEL_TYPES.TELEGRAM,
          conversationState,
          customerImages: imageUrls,
        });

        // Check for knowledge base images to send
        let kbImagesSent = false;
        try {
          // Get all active knowledge base entries with images that should be sent
          const kbEntriesWithImages = await prisma.knowledgeBase.findMany({
            where: {
              companyId,
              isActive: true,
              sendImageToUsers: true,
              imageUrl: { not: null },
            },
          });

          // Check if response message references any KB entry
          for (const kbEntry of kbEntriesWithImages) {
            // Check if the response mentions the KB entry title or key content
            const titleMatch = kbEntry.title && response.message.toLowerCase().includes(kbEntry.title.toLowerCase());
            const contentMatch = kbEntry.content && 
              response.message.toLowerCase().includes(kbEntry.content.substring(0, 100).toLowerCase());
            
            if (titleMatch || contentMatch) {
              try {
                const fullImageUrl = kbEntry.imageUrl.startsWith('http') 
                  ? kbEntry.imageUrl 
                  : `${process.env.BACKEND_URL || 'http://localhost:5000'}${kbEntry.imageUrl}`;
                await this.sendImage(channel.accessToken, chatId, fullImageUrl);
                kbImagesSent = true;
                logger.info(`KB image sent to Telegram chat ${chatId} for entry: ${kbEntry.title}`);
                // Only send first matching image to avoid spam
                break;
              } catch (error) {
                logger.error(`Failed to send KB image:`, error);
              }
            }
          }
        } catch (error) {
          logger.error('Error processing KB images:', error);
        }

        // Send welcome image if exists
        let welcomeImageSent = false;
        // Send welcome message (with image if exists)
        if (response.welcomeMessage) {
          if (response.imageUrl) {
            try {
              const fullImageUrl = response.imageUrl.startsWith('http') 
                ? response.imageUrl 
                : `${process.env.BACKEND_URL || process.env.API_URL || 'https://workflow.anmka.com/chatbot-api'}${response.imageUrl}`;
              await this.sendImage(channel.accessToken, chatId, fullImageUrl, response.message);
              welcomeImageSent = true;
              logger.info(`✅ Welcome message with image sent to Telegram chat ${chatId}`);
              // Don't send text message separately since it's already in the image caption
              return;
            } catch (error) {
              logger.error(`Failed to send welcome image, falling back to text only:`, error);
              // Fall through to send text message only
            }
          }
          
          // Send welcome message as text (if no image or image failed)
          logger.info(`Sending welcome message (text only) to Telegram chat ${chatId}`);
          await this.sendMessage(channel.accessToken, chatId, response.message);
          logger.info(`✅ Welcome message sent successfully to Telegram chat ${chatId}`);
          return;
        }

        // Send voice message if available
        if (response.voiceUrl) {
          try {
            const fullVoiceUrl = response.voiceUrl.startsWith('http') 
              ? response.voiceUrl 
              : `${process.env.BACKEND_URL || 'http://localhost:5000'}${response.voiceUrl}`;
            await this.sendAudio(channel.accessToken, chatId, fullVoiceUrl, response.message);
            logger.info(`Voice message sent to Telegram chat ${chatId}`);
          } catch (error) {
            logger.error(`Failed to send voice message:`, error);
            // Fallback to text message
            if (!welcomeImageSent && !kbImagesSent) {
              await this.sendMessage(channel.accessToken, chatId, response.message);
            }
          }
        } else if (!welcomeImageSent && !kbImagesSent) {
          // Send text response if no image or voice
          await this.sendMessage(channel.accessToken, chatId, response.message);
        } else if (!welcomeImageSent && kbImagesSent) {
          // Send text message after KB images
          await this.sendMessage(channel.accessToken, chatId, response.message);
        }

        // Save assistant message
        await prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: 'ASSISTANT',
            content: response.message,
            tokens: response.tokens,
          },
        });

        // Update conversation
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { lastMessageAt: new Date() },
        });
      }
    } catch (error) {
      // If bot is disabled, don't send any error message
      if (error.message === 'BOT_DISABLED') {
        logger.info(`Bot disabled for company ${companyId} - not sending error message`);
        return;
      }
      logger.error('Error handling Telegram webhook update:', error);
      throw error;
    }
  }

  /**
   * Send message via Telegram
   */
  async sendMessage(botToken, chatId, message) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: 'HTML',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.description || 'Failed to send Telegram message');
      }

      logger.info(`Telegram message sent to chat ${chatId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Telegram message:`, error);
      throw error;
    }
  }

  /**
   * Get file URL from Telegram
   */
  async getFileUrl(botToken, fileId) {
    try {
      const fileUrl = `https://api.telegram.org/bot${botToken}/getFile?file_id=${fileId}`;
      const response = await fetch(fileUrl);
      const data = await response.json();
      
      if (data.ok) {
        return `https://api.telegram.org/file/bot${botToken}/${data.result.file_path}`;
      }
      return null;
    } catch (error) {
      logger.error('Error getting Telegram file URL:', error);
      return null;
    }
  }

  /**
   * Send image via Telegram
   */
  async sendImage(botToken, chatId, imageUrl, caption = '') {
    try {
      // If imageUrl is a local path, convert to full URL
      const fullImageUrl = imageUrl.startsWith('http') 
        ? imageUrl 
        : `${process.env.BACKEND_URL || 'http://localhost:5000'}${imageUrl}`;

      const url = `https://api.telegram.org/bot${botToken}/sendPhoto`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          photo: fullImageUrl,
          caption: caption || undefined,
          parse_mode: 'HTML',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.description || 'Failed to send Telegram image');
      }

      logger.info(`Telegram image sent to chat ${chatId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Telegram image:`, error);
      throw error;
    }
  }

  /**
   * Send audio/voice via Telegram
   */
  async sendAudio(botToken, chatId, audioUrl, caption = '') {
    try {
      const fullAudioUrl = audioUrl.startsWith('http') 
        ? audioUrl 
        : `${process.env.BACKEND_URL || 'http://localhost:5000'}${audioUrl}`;

      const url = `https://api.telegram.org/bot${botToken}/sendAudio`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          audio: fullAudioUrl,
          caption: caption || undefined,
          parse_mode: 'HTML',
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.description || 'Failed to send Telegram audio');
      }

      logger.info(`Telegram audio sent to chat ${chatId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Telegram audio:`, error);
      throw error;
    }
  }

  /**
   * Set webhook for Telegram bot
   */
  async setWebhook(botToken, webhookUrl) {
    try {
      const url = `https://api.telegram.org/bot${botToken}/setWebhook`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: webhookUrl,
        }),
      });

      const data = await response.json();
      
      if (data.ok) {
        logger.info(`Telegram webhook set successfully`);
        return { success: true };
      } else {
        throw new Error(data.description || 'Failed to set webhook');
      }
    } catch (error) {
      logger.error('Error setting Telegram webhook:', error);
      throw error;
    }
  }
}

export const telegramService = new TelegramService();

