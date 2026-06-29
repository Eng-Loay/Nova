/**
 * ===========================================
 * Socket.io Real-time Communication
 * ===========================================
 */

import jwt from 'jsonwebtoken';
import { logger } from '../config/logger.js';
import { aiService } from '../services/ai.service.js';
import { whatsappService } from '../services/whatsapp.service.js';
import { facebookService } from '../services/facebook.service.js';
import { prisma } from '../config/database.js';

/**
 * Initialize Socket.io handlers
 */
export const initializeSocket = (io) => {
  // Set io instance for services
  whatsappService.setSocketIO(io);
  facebookService.setSocketIO(io);

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;

      if (!token) {
        // Allow unauthenticated connections for public chat widgets
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      socket.userId = decoded.userId;
      
      next();
    } catch (error) {
      logger.warn('Socket authentication failed:', error.message);
      // Allow connection but mark as unauthenticated
      socket.user = null;
      next();
    }
  });

  // Connection handler
  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.id}${socket.userId ? ` (User: ${socket.userId})` : ''}`);

    // Join company room for authenticated users
    socket.on('join:company', async (companyId) => {
      // Allow joining even without full authentication for QR code events
      // The actual operations will still require proper auth
      if (!companyId) {
        socket.emit('error', { message: 'Company ID required' });
        return;
      }

      socket.join(`company:${companyId}`);
      logger.info(`Socket ${socket.id} joined company:${companyId}${socket.user ? ' (authenticated)' : ' (unauthenticated)'}`);
      
      // Emit current WhatsApp status if available
      try {
        const status = await whatsappService.getStatus(companyId);
        if (status) {
          socket.emit('whatsapp:status', status);
        }
      } catch (err) {
        logger.warn(`Could not get initial WhatsApp status for ${companyId}: ${err.message}`);
      }
    });

    // Leave company room
    socket.on('leave:company', (companyId) => {
      socket.leave(`company:${companyId}`);
    });

    // Preview chat handler
    socket.on('preview:message', async (data) => {
      const { companyId, message, history } = data;

      if (!companyId || !message) {
        socket.emit('preview:error', { message: 'Company ID and message are required' });
        return;
      }

      try {
        // Emit typing indicator
        socket.emit('preview:typing', { isTyping: true });

        // Generate AI response
        const response = await aiService.previewChat({
          companyId,
          message,
          history: history || [],
        });

        // Send response
        socket.emit('preview:response', {
          message: response.message,
          tokens: response.tokens,
        });
      } catch (error) {
        logger.error('Preview chat error:', error);
        socket.emit('preview:error', { message: error.message });
      } finally {
        socket.emit('preview:typing', { isTyping: false });
      }
    });

    // Public widget chat handler - supports text, images (base64), and audio (base64)
    socket.on('widget:message', async (data) => {
      const { companyId, message, sessionId, userInfo, media, mediaType } = data;

      if (!companyId) {
        socket.emit('widget:error', { message: 'Company ID is required' });
        return;
      }

      // Must have either message or media
      if (!message && !media) {
        socket.emit('widget:error', { message: 'Message or media is required' });
        return;
      }

      try {
        socket.emit('widget:typing', { isTyping: true });

        let processedMessage = message || '';
        let mediaInfo = null;

        // Handle media (image or audio) sent as base64
        if (media && mediaType) {
          try {
            if (mediaType.startsWith('image/')) {
              // Process image
              const imageUrl = `data:${mediaType};base64,${media}`;
              const company = await prisma.company.findUnique({ where: { id: companyId } });
              
              if (company) {
                const userPrompt = message || 'ما هذه الصورة؟ صف ما تراه بالتفصيل وأجب على أي أسئلة متعلقة بها.';
                const imageAnalysis = await aiService.analyzeImage(company, imageUrl, userPrompt);
                
                if (message && message.trim()) {
                  processedMessage = `${message}\n\n[الصورة المرسلة تُظهر: ${imageAnalysis}]`;
                } else {
                  processedMessage = `العميل أرسل صورة. ${imageAnalysis}`;
                }
                
                mediaInfo = { type: 'image', analysis: imageAnalysis };
                logger.info(`Image processed via socket for company ${companyId}`);
              }
            } else if (mediaType.startsWith('audio/')) {
              // Process audio
              const audioBuffer = Buffer.from(media, 'base64');
              const company = await prisma.company.findUnique({ where: { id: companyId } });
              
              if (company) {
                const transcription = await aiService.transcribeAudio(company, audioBuffer, 'audio.webm');
                processedMessage = transcription;
                mediaInfo = { type: 'audio', transcription };
                logger.info(`Audio transcribed via socket for company ${companyId}`);
              }
            }
          } catch (mediaError) {
            logger.error('Media processing error in socket:', mediaError);
            // Continue with text message if media processing fails
            if (!processedMessage) {
              processedMessage = message || 'عذراً، لم أتمكن من معالجة الملف المرسل. يرجى المحاولة مرة أخرى.';
            }
            mediaInfo = { type: mediaType, error: mediaError.message };
          }
        }

        if (!processedMessage || !processedMessage.trim()) {
          socket.emit('widget:error', { message: 'No message to process' });
          return;
        }

        const response = await aiService.generateResponse({
          companyId,
          userIdentifier: sessionId || `widget_${socket.id}`,
          message: processedMessage.trim(),
          channelType: 'WEB',
        });

        // Build response object with voice support
        const responseData = {
          conversationId: response.conversationId,
          message: response.message,
          mediaInfo, // Include media processing info
        };

        // Add welcome message (with image if available)
        if (response.welcomeMessage) {
          responseData.welcomeMessage = true;
          if (response.imageUrl) {
            const baseUrl = process.env.BACKEND_URL || process.env.FRONTEND_URL || 'https://workflow.anmka.com/chatbot-api';
            const fullImageUrl = response.imageUrl.startsWith('http') 
              ? response.imageUrl 
              : `${baseUrl}${response.imageUrl}`;
            
            responseData.imageUrl = fullImageUrl;
            logger.info(`Welcome message with image included in widget: ${fullImageUrl}`);
          } else {
            logger.info(`Welcome message (text only) included in widget`);
          }
        }

        // Add voice URL if available
        if (response.voiceUrl) {
          const baseUrl = process.env.BACKEND_URL || process.env.FRONTEND_URL || 'https://workflow.anmka.com/chatbot-api';
          const fullVoiceUrl = response.voiceUrl.startsWith('http') 
            ? response.voiceUrl 
            : `${baseUrl}${response.voiceUrl}`;
          
          responseData.voiceUrl = fullVoiceUrl;
          responseData.voiceDuration = response.voiceDuration;
          
          logger.info(`Voice response included in widget: ${fullVoiceUrl}`);
        }

        // Add order info if available
        if (response.orderCreated) {
          responseData.orderCreated = true;
          responseData.orderNumber = response.orderNumber;
          responseData.orderId = response.orderId;
          logger.info(`Order created via web widget: ${response.orderNumber}`);
        }

        if (response.orderIncomplete) {
          responseData.orderIncomplete = true;
          responseData.missingFields = response.missingFields;
          logger.info(`Order incomplete via web widget. Missing: ${response.missingFields?.join(', ')}`);
        }

        socket.emit('widget:response', responseData);

        // Notify dashboard
        io.to(`company:${companyId}`).emit('conversation:new-message', {
          conversationId: response.conversationId,
          message: response.message,
          channel: 'WEB',
        });
      } catch (error) {
        logger.error('Widget chat error:', error);
        socket.emit('widget:error', { message: error.message });
      } finally {
        socket.emit('widget:typing', { isTyping: false });
      }
    });

    // Join conversation room
    socket.on('join:conversation', (conversationId) => {
      socket.join(`conversation:${conversationId}`);
    });

    // Leave conversation room
    socket.on('leave:conversation', (conversationId) => {
      socket.leave(`conversation:${conversationId}`);
    });

    // WhatsApp status check
    socket.on('whatsapp:status', async (companyId) => {
      const status = whatsappService.getStatus(companyId);
      socket.emit('whatsapp:status', status);
    });

    // WhatsApp connect
    socket.on('whatsapp:connect', async (companyId) => {
      if (!socket.user) {
        socket.emit('whatsapp:error', { message: 'Authentication required' });
        return;
      }

      try {
        await whatsappService.initializeClient(companyId);
        socket.emit('whatsapp:connecting', {});
      } catch (error) {
        socket.emit('whatsapp:error', { message: error.message });
      }
    });

    // WhatsApp disconnect
    socket.on('whatsapp:disconnect', async (companyId) => {
      if (!socket.user) {
        socket.emit('whatsapp:error', { message: 'Authentication required' });
        return;
      }

      try {
        await whatsappService.disconnect(companyId);
        socket.emit('whatsapp:disconnected', {});
      } catch (error) {
        socket.emit('whatsapp:error', { message: error.message });
      }
    });

    // Ping/Pong for connection health
    socket.on('ping', () => {
      socket.emit('pong');
    });

    // Disconnect handler
    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (${reason})`);
    });

    // Error handler
    socket.on('error', (error) => {
      logger.error(`Socket error: ${socket.id}`, error);
    });
  });

  logger.info('Socket.io initialized');
};

/**
 * Emit event to company room
 */
export const emitToCompany = (io, companyId, event, data) => {
  io.to(`company:${companyId}`).emit(event, data);
};

/**
 * Emit event to conversation room
 */
export const emitToConversation = (io, conversationId, event, data) => {
  io.to(`conversation:${conversationId}`).emit(event, data);
};






