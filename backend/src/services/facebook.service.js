/**
 * ===========================================
 * Facebook Messenger Integration Service
 * ===========================================
 * Handles Facebook Messenger webhook and API
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { aiService } from './ai.service.js';
import { mediaProcessorService } from './media-processor.service.js';
import { conversationStateManager, ORDER_FLOW_STATUS } from './conversationState.service.js';
import { messageDeliveryService, DELIVERY_STATUS, MESSAGE_TYPE } from './messageDelivery.service.js';
import { CHANNEL_STATUS, CHANNEL_TYPES } from '../config/constants.js';

class FacebookService {
  constructor() {
    this.io = null;
    // Message deduplication cache - prevents processing same message twice
    this.processedMessages = new Map();
    this.MESSAGE_CACHE_TTL = 5 * 60 * 1000; // 5 minutes TTL
    this.MESSAGE_CACHE_MAX_SIZE = 1000; // Max cached messages
    
    // Clean up old messages periodically
    setInterval(() => this.cleanupMessageCache(), 60 * 1000);
  }

  /**
   * Check if message was already processed (deduplication)
   */
  isMessageProcessed(messageId) {
    if (!messageId) return false;
    
    const cached = this.processedMessages.get(messageId);
    if (cached) {
      const age = Date.now() - cached;
      if (age < this.MESSAGE_CACHE_TTL) {
        return true; // Message was recently processed
      }
      // Expired, remove it
      this.processedMessages.delete(messageId);
    }
    return false;
  }

  /**
   * Mark message as processed
   */
  markMessageProcessed(messageId) {
    if (!messageId) return;
    
    // Enforce max size
    if (this.processedMessages.size >= this.MESSAGE_CACHE_MAX_SIZE) {
      // Remove oldest entries
      const entries = Array.from(this.processedMessages.entries());
      entries.sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < 100; i++) { // Remove 100 oldest
        this.processedMessages.delete(entries[i][0]);
      }
    }
    
    this.processedMessages.set(messageId, Date.now());
  }

  /**
   * Clean up old message cache entries
   */
  cleanupMessageCache() {
    const now = Date.now();
    for (const [messageId, timestamp] of this.processedMessages.entries()) {
      if (now - timestamp > this.MESSAGE_CACHE_TTL) {
        this.processedMessages.delete(messageId);
      }
    }
  }

  /**
   * Set Socket.io instance
   */
  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Verify webhook
   */
  verifyWebhook(mode, token, challenge) {
    const verifyToken = process.env.FACEBOOK_VERIFY_TOKEN;

    if (mode === 'subscribe' && token === verifyToken) {
      logger.info('Facebook webhook verified');
      return challenge;
    }

    throw new Error('Webhook verification failed');
  }

  /**
   * Handle incoming webhook event
   */
  async handleWebhook(body) {
    logger.info('Facebook handleWebhook called with body:', JSON.stringify(body, null, 2));
    
    if (body.object !== 'page') {
      logger.warn('Facebook webhook: Not a page object, ignoring');
      return;
    }

    if (!body.entry || body.entry.length === 0) {
      logger.warn('Facebook webhook: No entries found');
      return;
    }

    for (const entry of body.entry) {
      const pageId = entry.id;
      const messaging = entry.messaging || [];
      const changes = entry.changes || [];
      
      logger.info(`Facebook webhook: Processing entry for page ${pageId}, ${messaging.length} messages, ${changes.length} changes`);

      // Handle messages (Messenger)
      for (const event of messaging) {
        logger.info('Facebook webhook event:', JSON.stringify(event, null, 2));
        
        if (event.message) {
          try {
            await this.handleMessage(pageId, event);
          } catch (error) {
            logger.error('Error handling Facebook message:', error);
          }
        } else {
          logger.info('Facebook webhook: Event has no message, skipping');
        }
      }

      // Handle feed changes (Comments on posts)
      for (const change of changes) {
        logger.info('Facebook webhook change:', JSON.stringify(change, null, 2));
        
        if (change.field === 'feed' && change.value) {
          try {
            await this.handleFeedChange(pageId, change.value);
          } catch (error) {
            logger.error('Error handling Facebook feed change:', error);
          }
        }
      }
    }
  }

  /**
   * Handle feed changes (comments on posts)
   */
  async handleFeedChange(pageId, feedData) {
    logger.info(`Facebook feed change for page ${pageId}:`, JSON.stringify(feedData, null, 2));

    // Only handle comments (not likes, shares, etc.)
    if (feedData.item !== 'comment') {
      logger.info(`Facebook: Ignoring feed item type: ${feedData.item}`);
      return;
    }

    // Ignore comments from the page itself
    if (feedData.from?.id === pageId) {
      logger.info('Facebook: Ignoring comment from page itself');
      return;
    }

    // Find channel by page ID
    const channel = await prisma.channel.findFirst({
      where: {
        pageId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: CHANNEL_STATUS.CONNECTED,
      },
      include: { company: true },
    });

    if (!channel) {
      logger.warn(`No active Facebook channel found for page ${pageId}`);
      return;
    }

    const companyId = channel.companyId;
    const company = channel.company;

    // Check if this is a service-sales company (auto-reply to comments)
    if (company.businessType !== 'services' || company.botGoalType !== 'sales') {
      logger.info(`Company ${companyId} is not service-sales, skipping comment auto-reply`);
      return;
    }

    const commentId = feedData.comment_id;
    const commentMessage = feedData.message || '';
    const senderId = feedData.from?.id;
    const senderName = feedData.from?.name || 'عميل';
    const postId = feedData.post_id;

    logger.info(`Facebook comment received: "${commentMessage}" from ${senderName} (${senderId}) on post ${postId}`);

    try {
      // Step 1: Reply to the comment with "تم التواصل مع حضرتك"
      await this.replyToComment(channel.accessToken, commentId, 'تم التواصل مع حضرتك ✅');
      logger.info(`Replied to comment ${commentId}`);

      // Step 2: Send a private message to the user
      const privateMessage = `أهلاً بيك ${senderName}! 😊

شكراً لتعليقك على صفحتنا!

معاك مساعد أنمكا الذكي. 

🎥 تقدر تشوف الفيديو ده فيه كل التفاصيل:
https://youtu.be/ZaDD_4WtdDs

🚀 او تقدر تجرب بنفسك مجاناً ليومين من هنا:
https://workflow.anmka.com

لو عندك أي استفسار قولي وأنا هساعدك! 📞`;

      await this.sendPrivateReply(channel.accessToken, commentId, senderId, privateMessage);
      logger.info(`Sent private message to ${senderId} from comment ${commentId}`);

      // Step 3: Create/update conversation and save the interaction
      let conversation = await prisma.conversation.findFirst({
        where: {
          companyId,
          userIdentifier: senderId,
          channelType: CHANNEL_TYPES.FACEBOOK,
          status: 'ACTIVE',
        },
      });

      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: {
            companyId,
            userIdentifier: senderId,
            userName: senderName,
            channelType: CHANNEL_TYPES.FACEBOOK,
          },
        });
      }

      // Save the comment as a message
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'USER',
          content: `[تعليق على بوست] ${commentMessage}`,
          metadata: JSON.stringify({
            type: 'facebook_comment',
            commentId,
            postId,
            senderName
          })
        }
      });

      // Save the bot's response
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          content: privateMessage,
          metadata: JSON.stringify({
            type: 'comment_auto_reply',
            commentId,
            postId
          })
        }
      });

      // Emit to dashboard
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('new_comment', {
          conversationId: conversation.id,
          commentId,
          postId,
          message: commentMessage,
          senderName,
          senderId
        });
      }

      logger.info(`Facebook comment handled successfully for conversation ${conversation.id}`);

    } catch (error) {
      logger.error('Error handling Facebook comment:', error);
    }
  }

  /**
   * Reply to a Facebook comment
   */
  async replyToComment(accessToken, commentId, message) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${commentId}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            access_token: accessToken
          })
        }
      );

      const data = await response.json();
      
      if (data.error) {
        logger.error('Error replying to comment:', data.error);
        throw new Error(data.error.message);
      }

      return data;
    } catch (error) {
      logger.error('Failed to reply to comment:', error);
      throw error;
    }
  }

  /**
   * Send private reply to a comment (message to the user)
   */
  async sendPrivateReply(accessToken, commentId, userId, message) {
    try {
      // First try: Use private_replies API (preferred method)
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${commentId}/private_replies`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message,
            access_token: accessToken
          })
        }
      );

      const data = await response.json();
      
      if (data.error) {
        // If private_replies fails, try sending direct message
        logger.warn('Private reply failed, trying direct message:', data.error);
        return await this.sendMessage(accessToken, userId, message);
      }

      logger.info(`Private reply sent successfully to comment ${commentId}`);
      return data;
    } catch (error) {
      logger.error('Failed to send private reply:', error);
      // Fallback: Try sending direct message
      try {
        return await this.sendMessage(accessToken, userId, message);
      } catch (msgError) {
        logger.error('Fallback direct message also failed:', msgError);
        throw msgError;
      }
    }
  }

  /**
   * Handle incoming message
   */
  async handleMessage(pageId, event) {
    const senderId = event.sender.id;
    const messageText = event.message?.text;
    const attachments = event.message?.attachments || [];
    const messageId = event.message?.mid; // Facebook message ID

    // DEDUPLICATION: Check if this message was already processed
    if (messageId && this.isMessageProcessed(messageId)) {
      logger.info(`Facebook: Skipping duplicate message ${messageId} from ${senderId}`);
      return;
    }
    
    // Mark message as processed immediately to prevent race conditions
    if (messageId) {
      this.markMessageProcessed(messageId);
    }

    logger.info(`Facebook handleMessage called - PageID: ${pageId}, SenderID: ${senderId}, MessageID: ${messageId}, Message: ${messageText || '(no text)'}, Attachments: ${attachments.length}`);

    // Find channel by page ID first (needed for access token)
    logger.info(`Facebook: Looking for channel with pageId: ${pageId}`);
    
    const channel = await prisma.channel.findFirst({
      where: {
        pageId,
        type: CHANNEL_TYPES.FACEBOOK,
        status: CHANNEL_STATUS.CONNECTED,
      },
      include: { company: true },
    });

    if (!channel) {
      logger.warn(`No active Facebook channel found for page ${pageId}`);
      
      // Debug: List all Facebook channels
      const allChannels = await prisma.channel.findMany({
        where: { type: CHANNEL_TYPES.FACEBOOK },
        select: { pageId: true, status: true, companyId: true }
      });
      logger.info('All Facebook channels in DB:', JSON.stringify(allChannels, null, 2));
      
      return;
    }
    
    logger.info(`Facebook: Found channel for company ${channel.companyId}`);

    const companyId = channel.companyId;
    const company = channel.company;

    // Check if bot is enabled - if disabled, don't process or send anything
    if (!company.botEnabled) {
      logger.info(`Bot disabled for company ${companyId} - ignoring message from ${senderId}`);
      return;
    }

    // Get or create conversation
    let conversation = await prisma.conversation.findFirst({
      where: {
        companyId,
        userIdentifier: senderId,
        channelType: CHANNEL_TYPES.FACEBOOK,
        status: 'ACTIVE',
      },
    });

    if (!conversation) {
      conversation = await prisma.conversation.create({
        data: {
          companyId,
          userIdentifier: senderId,
          channelType: CHANNEL_TYPES.FACEBOOK,
        },
      });
    }

    // Get or create conversation state for order tracking
    const conversationState = await conversationStateManager.getOrCreateState(
      companyId,
      conversation.id,
      senderId,
      CHANNEL_TYPES.FACEBOOK
    );

    try {
      let processedMessage = messageText || '';
      let hasMedia = false;
      let imageUrls = [];

      // Process attachments using universal media processor
      if (attachments.length > 0) {
        logger.info(`Processing ${attachments.length} attachment(s) from Facebook using universal media processor`);
        
        // Create download function for Facebook
        const downloadAttachment = async (attachment) => {
          try {
            // Get attachment URL - Facebook may send URL directly or attachment ID
            let attachmentUrl = attachment.payload?.url;
            
            // If no URL but has attachment_id, fetch from Graph API
            if (!attachmentUrl && attachment.payload?.attachment_id) {
              attachmentUrl = await this.getAttachmentUrl(channel.accessToken, attachment.payload.attachment_id);
            }
            
            if (!attachmentUrl) {
              logger.warn(`No URL found for attachment type: ${attachment.type}`);
              return null;
            }

            // Download attachment based on type
            if (attachment.type === 'image') {
              const imageData = await this.downloadFacebookAttachment(channel.accessToken, attachmentUrl);
              if (imageData) {
                imageUrls.push(imageData); // Store the data URL
              }
              return imageData;
            } else if (attachment.type === 'audio' || attachment.type === 'voice') {
              return await this.downloadFacebookAttachmentAsBuffer(channel.accessToken, attachmentUrl);
            } else if (attachment.type === 'file' || attachment.type === 'document') {
              // Handle document files (PDF, Word, etc.)
              logger.info(`Downloading Facebook document attachment: ${attachment.type}`);
              return await this.downloadFacebookAttachmentAsBuffer(channel.accessToken, attachmentUrl);
            }
            
            // Fallback for unknown types - try to download as buffer
            logger.info(`Unknown attachment type "${attachment.type}", attempting buffer download`);
            return await this.downloadFacebookAttachmentAsBuffer(channel.accessToken, attachmentUrl);
          } catch (error) {
            logger.error(`Error downloading Facebook attachment:`, error);
            throw error;
          }
        };

        // Process attachments using universal media processor
        const mediaResult = await mediaProcessorService.processAttachments({
          company,
          attachments,
          messageText: messageText || '',
          channelType: CHANNEL_TYPES.FACEBOOK,
          downloadAttachment,
        });

        if (mediaResult.processedMessage) {
          processedMessage = mediaResult.processedMessage;
          hasMedia = mediaResult.hasMedia;
          
          // Store image URL if available
          if (mediaResult.mediaInfo?.images?.length > 0) {
            mediaResult.mediaInfo.images.forEach(img => {
              if (img.url && !imageUrls.includes(img.url)) {
                imageUrls.push(img.url);
              }
            });
            global.lastImageUrl = mediaResult.mediaInfo.images[0].url;
          }
          
          logger.info(`Media processed successfully via universal processor`);
        }
      }

      // Store images in conversation state for order tracking
      if (imageUrls.length > 0 && conversationStateManager.isInOrderFlow(conversationState)) {
        for (const imgUrl of imageUrls) {
          await conversationStateManager.addImageToOrder(conversationState.id, imgUrl, 'product');
        }
        logger.info(`Added ${imageUrls.length} images to order state for user ${senderId}`);
      }

      // Check for incomplete order and prompt user
      if (!conversationStateManager.isInOrderFlow(conversationState)) {
        const incompleteCheck = await conversationStateManager.hasIncompleteOrder(
          companyId, 
          senderId, 
          CHANNEL_TYPES.FACEBOOK
        );
        
        if (incompleteCheck.hasIncomplete) {
          // Check if user is responding to incomplete order prompt
          const userChoice = conversationStateManager.detectOrderChoice(messageText || '');
          
          if (userChoice === 'continue') {
            logger.info(`User ${senderId} chose to continue previous order`);
          } else if (userChoice === 'new') {
            logger.info(`User ${senderId} chose to start new order`);
            await conversationStateManager.startNewOrder(conversationState.id);
          } else if (!incompleteCheck.state.pendingConfirmation) {
            // First time seeing incomplete order, ask user what to do
            const promptMessage = conversationStateManager.getIncompleteOrderMessage('ar');
            await this.sendMessageWithDeliveryTracking(
              companyId,
              conversation.id,
              channel.accessToken,
              senderId,
              promptMessage,
              MESSAGE_TYPE.TEXT
            );
            return; // Wait for user response
          }
        }
      }

      // If no text and no media processed, skip
      if (!processedMessage || !processedMessage.trim()) {
        logger.info('Facebook: No message to process (no text and no media)');
        return;
      }

      logger.info(`Facebook message processed: ${processedMessage.substring(0, 100)}...`);

      // Generate AI response
      const response = await aiService.generateResponse({
        companyId,
        conversationId: conversation.id,
        userIdentifier: senderId,
        message: processedMessage.trim(),
        channelType: CHANNEL_TYPES.FACEBOOK,
        conversationState, // Pass state for order flow management
        customerImages: imageUrls // Pass images for order
      });

      // Check if response is silent (off-topic message for service-sales companies)
      if (response.silent) {
        logger.info(`Silent response for Facebook message - not sending reply (reason: ${response.reason})`);
        return; // Don't send any response
      }

      // Send welcome message (with image if exists)
      let welcomeImageSent = false;
      if (response.welcomeMessage) {
        if (response.imageUrl) {
          // Send welcome message with image
          try {
            const fullImageUrl = response.imageUrl.startsWith('http') 
              ? response.imageUrl 
              : `${process.env.BACKEND_URL || process.env.API_URL || 'https://workflow.anmka.com/chatbot-api'}${response.imageUrl}`;
            await this.sendImage(channel.accessToken, senderId, fullImageUrl, response.message);
            welcomeImageSent = true;
            logger.info(`✅ Welcome message with image sent to ${senderId}`);
            // Don't send text message separately since it's already in the image caption
            return;
          } catch (error) {
            logger.error(`Failed to send welcome image, falling back to text only:`, error);
            // Fall through to send text message only
          }
        }
        
        // Send welcome message as text (if no image or image failed)
        logger.info(`Sending welcome message (text only) to ${senderId}`);
        await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          channel.accessToken,
          senderId,
          response.message,
          MESSAGE_TYPE.TEXT,
          null
        );
        logger.info(`✅ Welcome message sent successfully to ${senderId}`);
        return;
      }

      // Log if order was created
      if (response.orderCreated) {
        logger.info(`✅ Order created via Facebook: ${response.orderNumber} for conversation ${conversation.id}`);
        
        // Update state to completed
        await conversationStateManager.completeOrder(conversationState.id, response.orderId);
        
        // Store images in order if any
        if (imageUrls.length > 0 || conversationState.orderImages) {
          const allImages = [...imageUrls];
          try {
            const stateImages = JSON.parse(conversationState.orderImages || '[]');
            stateImages.forEach(img => {
              if (img.url && !allImages.includes(img.url)) {
                allImages.push(img.url);
              }
            });
          } catch (e) {}
          
          if (allImages.length > 0) {
            await prisma.order.update({
              where: { orderNumber: response.orderNumber },
              data: { customerImages: JSON.stringify(allImages) }
            });
            logger.info(`Stored ${allImages.length} customer images in order ${response.orderNumber}`);
          }
        }
      }

      // Send response via Facebook with delivery tracking
      if (!welcomeImageSent) {
        await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          channel.accessToken,
          senderId,
          response.message,
          response.orderCreated ? MESSAGE_TYPE.ORDER_CONFIRMATION : MESSAGE_TYPE.TEXT,
          response.voiceUrl
        );
      }

      // Emit to dashboard
      if (this.io) {
        this.io.to(`company:${companyId}`).emit('conversation:update', {
          conversationId: conversation.id,
          lastMessage: response.message,
          orderCreated: response.orderCreated,
          orderNumber: response.orderNumber
        });
      }
    } catch (error) {
      // Handle message limit error
      if (error.message === 'MESSAGE_LIMIT_REACHED') {
        await this.sendMessageWithDeliveryTracking(
          companyId,
          conversation.id,
          channel.accessToken,
          senderId,
          'عذراً، تم استهلاك الحد الأقصى للرسائل حسب الباقة. يرجى التواصل مع مزود الخدمة لترقية الباقة.\n\nSorry, the message limit has been reached. Please contact the service provider to upgrade the plan.',
          MESSAGE_TYPE.TEXT
        );
        logger.warn(`Message limit reached for company ${companyId}`);
      } else if (error.message === 'BOT_DISABLED') {
        // Bot is disabled - don't send any message, just log and return
        logger.info(`Bot disabled for company ${companyId} - not sending response to ${senderId}`);
        return;
      } else {
        logger.error('Error handling Facebook message:', error);
        // Only send error message if bot is enabled (not disabled)
        if (company.botEnabled) {
          try {
            await this.sendMessage(
              channel.accessToken,
              senderId,
              'عذراً، حدث خطأ في معالجة رسالتك. يرجى المحاولة مرة أخرى.'
            );
          } catch (sendError) {
            logger.error('Failed to send error message:', sendError);
          }
        }
      }
    }
  }

  /**
   * Send message with delivery tracking and retry
   */
  async sendMessageWithDeliveryTracking(companyId, conversationId, accessToken, recipientId, message, messageType = MESSAGE_TYPE.TEXT, voiceUrl = null) {
    try {
      const result = await messageDeliveryService.sendWithRetry({
        companyId,
        conversationId,
        channelType: CHANNEL_TYPES.FACEBOOK,
        recipientId,
        messageContent: message,
        messageType,
        sendFunction: async () => {
          // Handle voice message if available
          if (voiceUrl) {
            try {
              const path = await import('path');
              const fs = await import('fs/promises');
              
              const audioPath = path.default.join(
                process.cwd(),
                voiceUrl.replace(/^\//, '')
              );
              
              await fs.default.access(audioPath);
              
              const baseUrl = process.env.FRONTEND_URL || process.env.API_URL || 'https://workflow.anmka.com';
              const voicePath = voiceUrl.startsWith('/') ? voiceUrl : `/${voiceUrl}`;
              const publicAudioUrl = `${baseUrl}${voicePath}`;
              
              // Try to send audio
              const audioResponse = await fetch(`https://graph.facebook.com/v18.0/me/messages`, {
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
              });

              if (audioResponse.ok) {
                logger.info(`Voice message sent via Facebook to ${recipientId}`);
              }
            } catch (audioError) {
              logger.warn(`Audio sending failed, will send text only`);
            }
          }
          
          // Always send text message
          await this.sendMessage(accessToken, recipientId, message);
        },
        metadata: { voiceUrl }
      });

      return result;
    } catch (error) {
      logger.error(`Failed to send Facebook message to ${recipientId}:`, error);
      
      // Log the failed delivery
      await messageDeliveryService.logDelivery({
        companyId,
        conversationId,
        channelType: CHANNEL_TYPES.FACEBOOK,
        recipientId,
        messageContent: message,
        messageType,
        status: DELIVERY_STATUS.FAILED,
        errorMessage: error.message
      });
      
      throw error;
    }
  }

  /**
   * Get attachment URL from Facebook Graph API using attachment ID
   */
  async getAttachmentUrl(accessToken, attachmentId) {
    try {
      const url = `https://graph.facebook.com/v18.0/${attachmentId}?access_token=${accessToken}`;
      logger.info(`Fetching attachment URL from Graph API for ID: ${attachmentId}`);
      
      const response = await fetch(url);
      
      if (!response.ok) {
        const error = await response.json();
        logger.error(`Failed to get attachment URL: ${error.error?.message || 'Unknown error'}`);
        return null;
      }
      
      const data = await response.json();
      return data.url || data.data?.url || null;
    } catch (error) {
      logger.error('Error getting attachment URL from Graph API:', error);
      return null;
    }
  }

  /**
   * Download Facebook attachment and convert to base64 data URL
   * Facebook attachments come with a URL that may need access token
   */
  async downloadFacebookAttachment(accessToken, attachmentUrl) {
    try {
      if (!attachmentUrl) {
        logger.warn('No attachment URL provided');
        return null;
      }

      // Facebook attachment URLs from webhook may already include access_token
      // If not, we need to add it
      let url = attachmentUrl;
      if (!url.includes('access_token')) {
        url = `${url}${url.includes('?') ? '&' : '?'}access_token=${accessToken}`;
      }

      logger.info(`Downloading Facebook attachment (URL length: ${url.length})`);

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        logger.error(`Failed to download attachment: ${response.status} ${response.statusText} - ${errorText.substring(0, 200)}`);
        return null;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      const base64 = buffer.toString('base64');
      
      logger.info(`Successfully downloaded attachment: ${buffer.length} bytes, type: ${contentType}`);
      return `data:${contentType};base64,${base64}`;
    } catch (error) {
      logger.error('Error downloading Facebook attachment:', error);
      return null;
    }
  }

  /**
   * Download Facebook attachment as buffer (for audio files)
   */
  async downloadFacebookAttachmentAsBuffer(accessToken, attachmentUrl) {
    try {
      if (!attachmentUrl) {
        logger.warn('No attachment URL provided');
        return null;
      }

      // Facebook attachment URLs from webhook may already include access_token
      let url = attachmentUrl;
      if (!url.includes('access_token')) {
        url = `${url}${url.includes('?') ? '&' : '?'}access_token=${accessToken}`;
      }

      logger.info(`Downloading Facebook attachment as buffer (URL length: ${url.length})`);

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
        },
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        logger.error(`Failed to download attachment: ${response.status} ${response.statusText} - ${errorText.substring(0, 200)}`);
        return null;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      logger.info(`Successfully downloaded attachment as buffer: ${buffer.length} bytes`);
      return buffer;
    } catch (error) {
      logger.error('Error downloading Facebook attachment as buffer:', error);
      return null;
    }
  }

  /**
   * Send audio message via Facebook Messenger
   */
  async sendAudioMessage(accessToken, recipientId, audioBuffer, caption = '') {
    try {
      // Facebook Messenger requires audio to be sent as an attachment
      // We need to upload the file first, then send it
      // For now, we'll send the text message and log that audio should be sent
      // In production, you would need to upload the file to a public URL first
      
      // Option 1: Send text message with note about audio
      // (Facebook Messenger API requires audio files to be hosted on a public URL)
      if (caption) {
        await this.sendMessage(accessToken, recipientId, caption);
      }
      
      // Log that audio was generated (for future implementation)
      logger.info(`Audio generated for Facebook message to ${recipientId} (text sent as fallback)`);
      logger.warn('Facebook audio messages require file hosting - sending text only for now');
      
      // TODO: Implement file upload to public URL for Facebook audio messages
      // This would require:
      // 1. Upload audio file to a public storage (S3, CDN, etc.)
      // 2. Get public URL
      // 3. Send audio attachment using that URL
      
      return true;
    } catch (error) {
      logger.error('Error sending audio message via Facebook:', error);
      // Fallback to text message
      if (caption) {
        await this.sendMessage(accessToken, recipientId, caption);
      }
      return false;
    }
  }

  /**
   * Send image via Facebook Messenger
   */
  async sendImage(accessToken, recipientId, imageUrl, caption = '') {
    try {
      const url = `https://graph.facebook.com/v18.0/me/messages`;
      const fullImageUrl = imageUrl.startsWith('http') 
        ? imageUrl 
        : `${process.env.BACKEND_URL || 'http://localhost:5000'}${imageUrl}`;

      // Send image
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: {
            attachment: {
              type: 'image',
              payload: { url: fullImageUrl, is_reusable: false },
            },
          },
          access_token: accessToken,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Failed to send image');
      }

      // Send caption as separate message if provided
      if (caption) {
        await this.sendMessage(accessToken, recipientId, caption);
      }

      logger.info(`Facebook image sent to ${recipientId}`);
      return { success: true };
    } catch (error) {
      logger.error(`Error sending Facebook image:`, error);
      throw error;
    }
  }

  /**
   * Send message via Facebook Messenger
   */
  async sendMessage(accessToken, recipientId, message) {
    const url = `https://graph.facebook.com/v18.0/me/messages`;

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
      
      // Check if token expired
      if (errorMessage.includes('expired') || errorMessage.includes('Session has expired') || error.error?.code === 190) {
        logger.warn(`Facebook token expired, attempting to refresh...`);
        
        // Find channel by access token and mark as disconnected
        const channel = await prisma.channel.findFirst({
          where: {
            accessToken,
            type: CHANNEL_TYPES.FACEBOOK,
          },
        });
        
        if (channel) {
          await prisma.channel.update({
            where: { id: channel.id },
            data: {
              status: CHANNEL_STATUS.DISCONNECTED,
            },
          });
          
          logger.warn(`Marked Facebook channel ${channel.id} as disconnected due to expired token`);
        }
      }
      
      logger.error('Facebook API error:', error);
      throw new Error(`Facebook API error: ${errorMessage}`);
    }

    return response.json();
  }

  /**
   * Exchange short-lived token for long-lived token (60 days)
   */
  async exchangeForLongLivedToken(shortLivedToken) {
    try {
      const appId = process.env.FACEBOOK_APP_ID;
      const appSecret = process.env.FACEBOOK_APP_SECRET;

      if (!appId || !appSecret) {
        logger.warn('Facebook App ID or Secret not configured, using token as-is');
        return shortLivedToken;
      }

      const url = `https://graph.facebook.com/v18.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${appSecret}&fb_exchange_token=${shortLivedToken}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        const error = await response.json();
        logger.error('Failed to exchange for long-lived token:', error);
        // Return original token if exchange fails
        return shortLivedToken;
      }

      const data = await response.json();
      const longLivedToken = data.access_token;
      const expiresIn = data.expires_in || 5184000; // Default 60 days in seconds

      logger.info(`Successfully exchanged token, expires in ${expiresIn} seconds (${Math.floor(expiresIn / 86400)} days)`);
      
      return longLivedToken;
    } catch (error) {
      logger.error('Error exchanging token:', error);
      // Return original token if exchange fails
      return shortLivedToken;
    }
  }

  /**
   * Get page access token (never expires if page is connected)
   */
  async getPageAccessToken(userAccessToken, pageId) {
    try {
      const url = `https://graph.facebook.com/v18.0/${pageId}?fields=access_token&access_token=${userAccessToken}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to get page access token: ${error.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      return data.access_token;
    } catch (error) {
      logger.error('Error getting page access token:', error);
      throw error;
    }
  }

  /**
   * Get Instagram Business Account linked to a Facebook Page
   * @param {string} pageAccessToken - Page access token
   * @param {string} pageId - Facebook Page ID
   * @returns {Promise<Object|null>} Instagram account info or null if not linked
   */
  async getInstagramAccountForPage(pageAccessToken, pageId) {
    try {
      const url = `https://graph.facebook.com/v18.0/${pageId}?fields=instagram_business_account&access_token=${pageAccessToken}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        const error = await response.json();
        // If page doesn't have Instagram, that's okay - return null
        if (error.error?.code === 100 || error.error?.message?.includes('does not have')) {
          logger.info(`Page ${pageId} does not have an Instagram Business account linked`);
          return null;
        }
        logger.warn(`Error checking Instagram for page ${pageId}:`, error.error?.message);
        return null;
      }

      const data = await response.json();
      
      if (!data.instagram_business_account) {
        return null;
      }

      const instagramAccountId = data.instagram_business_account.id;
      
      // Get Instagram account details using page access token
      const instagramUrl = `https://graph.facebook.com/v18.0/${instagramAccountId}?fields=id,username,name,profile_picture_url&access_token=${pageAccessToken}`;
      const instagramResponse = await fetch(instagramUrl);
      
      if (!instagramResponse.ok) {
        logger.warn(`Failed to get Instagram account details for ${instagramAccountId}`);
        return {
          id: instagramAccountId,
          linked: true,
          username: null,
          name: null,
          profilePicture: null
        };
      }

      const instagramData = await instagramResponse.json();
      
      return {
        id: instagramData.id,
        linked: true,
        username: instagramData.username,
        name: instagramData.name,
        profilePicture: instagramData.profile_picture_url
      };
    } catch (error) {
      logger.error('Error getting Instagram account for page:', error);
      return null;
    }
  }

  /**
   * Get all pages with their linked Instagram accounts
   * @param {string} userAccessToken - User access token
   * @returns {Promise<Array>} Array of pages with Instagram info
   */
  async getPagesWithInstagram(userAccessToken) {
    try {
      // Get all pages
      const pagesUrl = `https://graph.facebook.com/v18.0/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&access_token=${userAccessToken}`;
      const pagesResponse = await fetch(pagesUrl);
      
      if (!pagesResponse.ok) {
        const error = await pagesResponse.json();
        throw new Error(`Failed to get pages: ${error.error?.message || 'Unknown error'}`);
      }

      const pagesData = await pagesResponse.json();
      const pages = pagesData.data || [];

      // Check Instagram for each page
      const pagesWithInstagram = await Promise.all(
        pages.map(async (page) => {
          const instagramAccount = await this.getInstagramAccountForPage(page.access_token, page.id);
          
          return {
            id: page.id,
            name: page.name,
            access_token: page.access_token,
            instagram: instagramAccount || { linked: false }
          };
        })
      );

      return pagesWithInstagram;
    } catch (error) {
      logger.error('Error getting pages with Instagram:', error);
      throw error;
    }
  }

  /**
   * Connect Facebook page
   * @param {string} companyId - Company ID
   * @param {string} accessToken - Page Access Token from /me/accounts
   * @param {string} pageId - Facebook Page ID
   * @param {string} userAccessToken - Optional User Access Token for getting never-expiring page token
   */
  async connectPage(companyId, accessToken, pageId, userAccessToken = null) {
    // Verify the page access token first
    const verified = await this.verifyAccessToken(accessToken);
    
    if (!verified) {
      throw new Error('Invalid access token');
    }

    let pageAccessToken = accessToken;

    // If we have a User Access Token, use it to get a proper page access token
    // This ensures we get the most reliable token format
    if (userAccessToken) {
      try {
        logger.info('Getting page access token using user token...');
        const freshPageToken = await this.getPageAccessToken(userAccessToken, pageId);
        
        // Verify the fresh token
        const freshVerified = await this.verifyAccessToken(freshPageToken);
        if (freshVerified) {
          pageAccessToken = freshPageToken;
          logger.info('Using fresh page access token from user token');
        }
      } catch (e) {
        logger.warn('Could not get fresh page token from user token, using provided token:', e.message);
        // Fall back to the provided token
      }
    }

    // Verify final page access token
    const pageTokenVerified = await this.verifyAccessToken(pageAccessToken);
    if (!pageTokenVerified) {
      throw new Error('Failed to get valid page access token');
    }

    // Get page info using page access token
    const pageInfo = await this.getPageInfo(pageAccessToken, pageId);

    // Subscribe to webhooks using page access token
    await this.subscribeToWebhooks(pageAccessToken, pageId);

    // Update or create channel with page access token (never expires)
    const channel = await prisma.channel.upsert({
      where: {
        companyId_type: {
          companyId,
          type: CHANNEL_TYPES.FACEBOOK,
        },
      },
      update: {
        accessToken: pageAccessToken, // Use page access token (never expires)
        pageId,
        name: pageInfo.name,
        status: CHANNEL_STATUS.CONNECTED,
        lastActiveAt: new Date(),
      },
      create: {
        companyId,
        type: CHANNEL_TYPES.FACEBOOK,
        name: pageInfo.name,
        accessToken: pageAccessToken, // Use page access token (never expires)
        pageId,
        status: CHANNEL_STATUS.CONNECTED,
      },
    });

    logger.info(`Facebook page ${pageInfo.name} connected successfully with never-expiring page access token`);

    return channel;
  }

  /**
   * Verify access token and get token info
   */
  async verifyAccessToken(accessToken) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/debug_token?input_token=${accessToken}&access_token=${accessToken}`
      );
      
      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      const tokenInfo = data.data;
      
      // Check if token is valid and not expired
      if (tokenInfo.is_valid && !tokenInfo.error) {
        return true;
      }
      
      return false;
    } catch (error) {
      logger.error('Error verifying access token:', error);
      return false;
    }
  }

  /**
   * Check and refresh expired Facebook tokens
   * NOTE: This function is now less aggressive to avoid disconnecting valid channels
   * Page Access Tokens should never expire as long as the page is connected to the app
   * We only log warnings instead of disconnecting - actual disconnection happens when send fails
   */
  async refreshExpiredTokens() {
    try {
      const connectedChannels = await prisma.channel.findMany({
        where: {
          type: CHANNEL_TYPES.FACEBOOK,
          status: CHANNEL_STATUS.CONNECTED,
        },
      });

      logger.info(`[Facebook Token Check] Checking ${connectedChannels.length} connected Facebook channels...`);

      for (const channel of connectedChannels) {
        try {
          const isValid = await this.verifyAccessToken(channel.accessToken);
          
          if (!isValid) {
            // DON'T immediately disconnect - just log a warning
            // The channel will be disconnected when an actual send/receive fails
            // This prevents false positives when the same Facebook user connects multiple pages
            logger.warn(`[Facebook Token Check] Token verification failed for channel ${channel.id}, company ${channel.companyId}, page: ${channel.name}`);
            logger.warn(`[Facebook Token Check] NOT disconnecting - will only disconnect on actual API failure`);
            
            // Update lastActiveAt to track when we last checked (but keep status as CONNECTED)
            // The channel will be properly disconnected when sendMessage or handleMessage fails
          } else {
            logger.info(`[Facebook Token Check] Token valid for channel ${channel.id}, page: ${channel.name}`);
          }
        } catch (error) {
          logger.error(`[Facebook Token Check] Error checking token for channel ${channel.id}:`, error.message);
          // Don't disconnect on error - might be temporary network issue
        }
      }
      
      logger.info(`[Facebook Token Check] Completed token check for ${connectedChannels.length} channels`);
    } catch (error) {
      logger.error('[Facebook Token Check] Error in refreshExpiredTokens:', error);
    }
  }

  /**
   * Get page info
   */
  async getPageInfo(accessToken, pageId) {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${pageId}?fields=name,picture&access_token=${accessToken}`
    );

    if (!response.ok) {
      throw new Error('Failed to get page info');
    }

    return response.json();
  }

  /**
   * Subscribe to webhooks
   * Always subscribe to 'feed' for comment automation support
   */
  async subscribeToWebhooks(accessToken, pageId) {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${pageId}/subscribed_apps`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subscribed_fields: ['feed', 'messages', 'messaging_postbacks'],
          access_token: accessToken,
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      logger.error('Failed to subscribe to webhooks:', error);
    } else {
      logger.info(`Subscribed to webhooks for page ${pageId} (feed, messages, messaging_postbacks)`);
    }
  }

  /**
   * Disconnect Facebook page
   */
  async disconnect(companyId) {
    await prisma.channel.updateMany({
      where: {
        companyId,
        type: CHANNEL_TYPES.FACEBOOK,
      },
      data: {
        status: CHANNEL_STATUS.DISCONNECTED,
        accessToken: null,
      },
    });

    return { success: true };
  }

  /**
   * Get connection status
   */
  async getStatus(companyId) {
    const channel = await prisma.channel.findFirst({
      where: {
        companyId,
        type: CHANNEL_TYPES.FACEBOOK,
      },
    });

    if (!channel) {
      return { status: 'not_configured' };
    }

    return {
      status: channel.status.toLowerCase(),
      pageId: channel.pageId,
      name: channel.name,
      lastActiveAt: channel.lastActiveAt,
    };
  }
}

export const facebookService = new FacebookService();


