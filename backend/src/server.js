/**
 * ===========================================
 * SaaS AI Chatbot Platform - Main Server
 * ===========================================
 * Production-grade Express.js server with Socket.io
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/** Subdomain suffix for store sites: {slug}.{STORE_SUBDOMAIN_SUFFIX} — must match frontend NEXT_PUBLIC_STORE_SUBDOMAIN_SUFFIX */
const STORE_SUBDOMAIN_SUFFIX = process.env.STORE_SUBDOMAIN_SUFFIX || 'e.anmka.com';

function originAllowed(origin) {
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    if (
      hostname.includes('workflow.anmka.com') ||
      hostname.includes('builder.anmka.com') ||
      hostname.includes('nova.anmka.com') ||
      hostname.endsWith(`.${STORE_SUBDOMAIN_SUFFIX}`) ||
      hostname.includes('localhost') ||
      hostname === '127.0.0.1'
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return true;
}

// Import modules
import { logger } from './config/logger.js';
import { prisma } from './config/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFoundHandler.js';
import { requestLogger } from './middleware/requestLogger.js';

// Import routes
import authRoutes from './routes/auth.routes.js';
import companyRoutes from './routes/company.routes.js';
import knowledgeBaseRoutes from './routes/knowledgeBase.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import channelRoutes from './routes/channel.routes.js';
import productRoutes from './routes/product.routes.js';
import aiRoutes from './routes/ai.routes.js';
import webhookRoutes from './routes/webhook.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import subscriptionRoutes from './routes/subscription.routes.js';
import orderRoutes from './routes/order.routes.js';
import leadsRoutes from './routes/leads.routes.js';
import orderStatusMessagesRoutes from './routes/order-status-messages.routes.js';
import otpRoutes from './routes/otp.routes.js';
import ragRoutes from './routes/rag.routes.js';
import voiceRoutes from './routes/voice.routes.js';
import adminRoutes from './routes/admin.routes.js';
import searchRoutes from './routes/search.routes.js';
import pushRoutes from './routes/push.routes.js';
import welcomeMessageRoutes from './routes/welcomeMessage.routes.js';
import telegramRoutes from './routes/telegram.routes.js';
import visitorRoutes from './routes/visitor.routes.js';
import websiteRoutes from './routes/website.routes.js';
import commentAutomationRoutes from './routes/comment-automation.routes.js';
import paymobRoutes from './routes/paymob.routes.js';
import voiceCallRoutes from './routes/voice-call.routes.js';

// Import socket handlers
import { initializeSocket } from './socket/index.js';

// Import services for scheduled tasks
import { paymentService } from './services/payment.service.js';
import { smsService } from './services/sms.service.js';
import { ragService } from './services/rag.service.js';
import { facebookService } from './services/facebook.service.js';
import { whatsappService } from './services/whatsapp.service.js';
import { pushService } from './services/push.service.js';

// Initialize Express app
const app = express();

// Trust proxy for rate limiting behind reverse proxy (nginx)
app.set('trust proxy', 1);

const httpServer = createServer(app);

// Initialize Socket.io with enhanced configuration
// When behind proxy (workflow.anmka.com/chatbot-api), proxy forwards to localhost:5050/chatbot-api/socket.io/
// Backend MUST listen on /chatbot-api/socket.io/ so WebSocket upgrade succeeds
const SOCKET_IO_PATH = process.env.SOCKET_IO_PATH || (process.env.NODE_ENV === 'production' ? '/chatbot-api/socket.io/' : '/socket.io/');

const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      callback(null, originAllowed(origin));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  transports: ['websocket', 'polling'],
  allowUpgrades: true,
  path: SOCKET_IO_PATH,
  // Add connection state recovery for better reliability
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  },
});

logger.info(`Socket.io configured on path: ${SOCKET_IO_PATH}`);

// Make io available globally
app.set('io', io);

// ===========================================
// Middleware Configuration
// ===========================================

// Security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin: (origin, callback) => {
    callback(null, originAllowed(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Company-ID'],
}));

// Compression
app.use(compression());

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Cookie parser
app.use(cookieParser());

// Request logging
app.use(requestLogger);

// Visitor tracking (for public pages only, applied before API routes)
import { trackVisitor } from './middleware/visitorTracker.js';
app.use(trackVisitor);

// Rate limiting - General API limiter (more lenient)
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 200, // Increased from 100
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many requests, please try again later.',
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use IP from proxy headers if available, otherwise use connection IP
    return req.ip || req.connection.remoteAddress || 'unknown';
  },
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health';
  },
});

// Apply rate limiting to API routes
// Note: Login endpoint has its own rate limiter in auth.routes.js
app.use('/api', limiter);

// Static files - serve uploads directory
// This makes files accessible at /uploads/voices/... etc.
app.use('/uploads', express.static('uploads', {
  setHeaders: (res, path) => {
    // Set proper content type for audio files
    if (path.endsWith('.mp3')) {
      res.setHeader('Content-Type', 'audio/mpeg');
    } else if (path.endsWith('.wav')) {
      res.setHeader('Content-Type', 'audio/wav');
    } else if (path.endsWith('.ogg')) {
      res.setHeader('Content-Type', 'audio/ogg');
    }
    // Allow CORS for audio files (needed for Facebook)
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
}));

// ===========================================
// API Routes
// ===========================================

// Health check
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'SaaS Chatbot API is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// API version prefix
const API_PREFIX = '/api/v1';

// Mount routes
app.use(`${API_PREFIX}/auth`, authRoutes);
app.use(`${API_PREFIX}/companies`, companyRoutes);
app.use(`${API_PREFIX}/knowledge-base`, knowledgeBaseRoutes);
app.use(`${API_PREFIX}/welcome-message`, welcomeMessageRoutes);
app.use(`${API_PREFIX}/conversations`, conversationRoutes);
app.use(`${API_PREFIX}/channels`, channelRoutes);
app.use(`${API_PREFIX}/products`, productRoutes);
app.use(`${API_PREFIX}/ai`, aiRoutes);
app.use(`${API_PREFIX}/webhooks`, webhookRoutes);
app.use(`${API_PREFIX}/dashboard`, dashboardRoutes);
app.use(`${API_PREFIX}/subscriptions`, subscriptionRoutes);
app.use(`${API_PREFIX}/orders`, orderRoutes);
app.use(`${API_PREFIX}/leads`, leadsRoutes);
app.use(`${API_PREFIX}/order-status-messages`, orderStatusMessagesRoutes);
app.use(`${API_PREFIX}/otp`, otpRoutes);
app.use(`${API_PREFIX}/rag`, ragRoutes);
app.use(`${API_PREFIX}/voice`, voiceRoutes);
app.use(`${API_PREFIX}/admin`, adminRoutes);
app.use(`${API_PREFIX}/search`, searchRoutes);
app.use(`${API_PREFIX}/push`, pushRoutes);
app.use(`${API_PREFIX}/telegram`, telegramRoutes);
app.use(`${API_PREFIX}/visitors`, visitorRoutes);
app.use(`${API_PREFIX}/website`, websiteRoutes);
app.use(`${API_PREFIX}/comment-automation`, commentAutomationRoutes);
app.use(`${API_PREFIX}/paymob`, paymobRoutes);
app.use(`${API_PREFIX}/voice-call`, voiceCallRoutes);

// Facebook/Instagram Webhook verification (must be outside rate limiter)
app.get('/webhook/facebook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  // Verify token - accept Facebook/Instagram verify tokens (Meta may call the same endpoint)
  const FACEBOOK_VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'anmka_fb_verify_2024';
  const INSTAGRAM_VERIFY_TOKEN = process.env.INSTAGRAM_VERIFY_TOKEN || 'anmka_instagram_verify_2024';
  const VERIFY_TOKEN_FALLBACK = 'anmka_instagram_verify_2024';

  logger.info('Webhook verification request (Facebook/Instagram):', { 
    mode, 
    token: token ? '***' : null, 
    challenge,
    tokenMatches: token === FACEBOOK_VERIFY_TOKEN || token === INSTAGRAM_VERIFY_TOKEN || token === VERIFY_TOKEN_FALLBACK
  });

  if (mode && token) {
    const tokenMatches =
      token === FACEBOOK_VERIFY_TOKEN ||
      token === INSTAGRAM_VERIFY_TOKEN ||
      token === VERIFY_TOKEN_FALLBACK ||
      (!FACEBOOK_VERIFY_TOKEN && !INSTAGRAM_VERIFY_TOKEN && token === '12345');

    if (mode === 'subscribe' && tokenMatches) {
      logger.info('Webhook verified successfully (token matched)');
      res.status(200).send(challenge);
    } else {
      logger.error('Webhook verification failed - token mismatch:', {
        providedToken: token,
        expectedFacebook: FACEBOOK_VERIFY_TOKEN,
        expectedInstagram: INSTAGRAM_VERIFY_TOKEN,
        fallback: VERIFY_TOKEN_FALLBACK
      });
      res.sendStatus(403);
    }
  } else {
    logger.error('Webhook verification failed - missing params:', { mode, hasToken: !!token, hasChallenge: !!challenge });
    res.sendStatus(400);
  }
});

// Facebook Webhook events
app.post('/webhook/facebook', express.json(), async (req, res) => {
  try {
    const body = req.body;
    
    // Log EVERYTHING that comes from Facebook
    logger.info('=== FACEBOOK WEBHOOK RAW ===');
    logger.info('Object type:', body.object);
    logger.info('Full body:', JSON.stringify(body, null, 2));
    
    if (body.entry) {
      for (const entry of body.entry) {
        logger.info('Entry ID:', entry.id);
        logger.info('Entry messaging:', entry.messaging ? entry.messaging.length : 0);
        logger.info('Entry changes:', entry.changes ? entry.changes.length : 0);
        if (entry.changes) {
          logger.info('Changes content:', JSON.stringify(entry.changes, null, 2));
        }
      }
    }
    logger.info('=== END FACEBOOK WEBHOOK RAW ===');
    
    if (body.object === 'page') {
      // Respond immediately to Facebook (Pages/Messenger)
      res.status(200).send('EVENT_RECEIVED');
      
      // Handle the complete webhook body in background
      const { facebookService } = await import('./services/facebook.service.js');
      await facebookService.handleWebhook(body);
      
      // Also handle comment automation (if any comments in the webhook)
      try {
        const { commentAutomationService } = await import('./services/comment-automation.service.js');
        await commentAutomationService.handleWebhook(body);
      } catch (commentError) {
        logger.error('Comment automation webhook error:', commentError.message);
      }
    } else if (body.object === 'instagram') {
      // Respond immediately to Instagram (IG Messaging via Meta Webhooks)
      res.status(200).send('EVENT_RECEIVED');

      const { instagramService } = await import('./services/instagram.service.js');
      await instagramService.handleWebhook(body);
    } else {
      logger.warn('Facebook webhook: Unknown object type:', body.object);
      res.sendStatus(404);
    }
  } catch (error) {
    logger.error('Facebook webhook error:', error);
    res.sendStatus(500);
  }
});

// ===========================================
// Error Handling
// ===========================================

app.use(notFoundHandler);
app.use(errorHandler);

// ===========================================
// Socket.io Initialization
// ===========================================

initializeSocket(io);

// ===========================================
// Scheduled Tasks
// ===========================================

// Check expired subscriptions every hour
const checkSubscriptions = async () => {
  try {
    const expired = await paymentService.checkExpiredSubscriptions();
    const expiring = await paymentService.checkExpiringSubscriptions();
    const trials = await paymentService.checkTrialExpiration();
    
    if (expired > 0 || expiring > 0 || trials > 0) {
      logger.info(`Subscription check: ${expired} expired, ${expiring} expiring, ${trials} trials ended`);
    }
  } catch (error) {
    logger.error('Subscription check error:', error);
  }
};

// Run subscription check every hour
setInterval(checkSubscriptions, 60 * 60 * 1000);

// Run initial check on startup (after 1 minute)
setTimeout(checkSubscriptions, 60 * 1000);

// Clear expired RAG cache every 6 hours
const clearExpiredCache = async () => {
  try {
    const deleted = await ragService.clearExpiredCache();
    if (deleted > 0) {
      logger.info(`RAG cache cleanup: ${deleted} expired entries removed`);
    }
  } catch (error) {
    logger.error('RAG cache cleanup error:', error);
  }
};

// Run cache cleanup every 6 hours
setInterval(clearExpiredCache, 6 * 60 * 60 * 1000);

// Run initial cache cleanup on startup (after 2 minutes)
setTimeout(clearExpiredCache, 2 * 60 * 1000);

// Check and refresh Facebook tokens every 6 hours
const checkFacebookTokens = async () => {
  try {
    await facebookService.refreshExpiredTokens();
  } catch (error) {
    logger.error('Facebook token check error:', error);
  }
};

// Run Facebook token check every 6 hours
setInterval(checkFacebookTokens, 6 * 60 * 60 * 1000);

// Run initial check on startup (after 5 minutes)
setTimeout(checkFacebookTokens, 5 * 60 * 1000);

// Check and fix pending invoices that might have been paid
// This runs every 15 minutes to catch missed webhooks
const checkPendingInvoices = async () => {
  try {
    // Get pending invoices with paymentId that are older than 3 minutes
    // (give webhook time to arrive first, but check more frequently)
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000);
    
    const pendingInvoices = await prisma.invoice.findMany({
      where: {
        status: 'PENDING',
        paymentId: { not: null },
        createdAt: { lt: threeMinutesAgo }
      },
      take: 20, // Process more invoices at a time
      orderBy: { createdAt: 'desc' }
    });

    if (pendingInvoices.length > 0) {
      logger.info(`🔍 Checking ${pendingInvoices.length} pending invoices for payment status...`);
      let fixedCount = 0;
      
      for (const invoice of pendingInvoices) {
        try {
          // Since Fawaterak API doesn't work, assume if invoice is older than 10 minutes and still pending,
          // it might have been paid (webhook missed). Mark as paid if user confirmed payment.
          // For now, we'll try to verify from API first, then mark as paid if API fails
          // (this is a fallback - webhook should handle it normally)
          
          const invoiceAge = (Date.now() - new Date(invoice.createdAt)) / 1000 / 60; // minutes
          
          // Don't auto-mark as paid - let user verify manually or through redirect
          // Only check via API for newer invoices
          if (invoiceAge <= 30) {
            // Try to verify from Fawaterak API for newer invoices
            try {
              const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);
              
              if (verification.success) {
                const fawaterakStatus = verification.paymentStatus?.toLowerCase();
                
                if ((fawaterakStatus === 'paid' || fawaterakStatus === 'success' || fawaterakStatus === 'completed') 
                    && invoice.status === 'PENDING') {
                  logger.info(`Found paid invoice ${invoice.invoiceNumber} that's still pending, fixing...`);
                  
                  const webhookData = {
                    invoice_id: invoice.paymentId,
                    invoiceId: invoice.paymentId,
                    payment_status: 'paid',
                    status: 'paid',
                    paymentStatus: 'paid',
                    payment_method: verification.paymentMethod || invoice.paymentMethod || 'card',
                    payLoad: {
                      invoiceId: invoice.id,
                      companyId: invoice.companyId
                    }
                  };
                  
                  await paymentService.processWebhook(webhookData);
                  fixedCount++;
                  logger.info(`Fixed invoice ${invoice.invoiceNumber} - marked as PAID`);
                }
              }
            } catch (apiError) {
              // API failed, skip this invoice
              logger.debug(`Could not verify invoice ${invoice.invoiceNumber} from API`);
            }
          }
        } catch (error) {
          logger.warn(`Failed to check invoice ${invoice.invoiceNumber}:`, error.message);
          // Continue with next invoice
        }
      }
      
      if (fixedCount > 0) {
        logger.info(`✅ Fixed ${fixedCount} pending invoice(s) automatically`);
      }
    }
  } catch (error) {
    logger.error('Pending invoices check error:', error);
  }
};

// Run pending invoices check every 15 minutes (more frequent)
setInterval(checkPendingInvoices, 15 * 60 * 1000);

// Run initial check on startup (after 5 minutes)
setTimeout(checkPendingInvoices, 5 * 60 * 1000);

// ===========================================
// Server Startup
// ===========================================

const PORT = process.env.PORT || 5050;

const startServer = async () => {
  try {
    // Test database connection
    await prisma.$connect();
    logger.info('✅ Database connected successfully');

    // Initialize Push Notifications
    try {
      pushService.initializeWebPush();
      logger.info('✅ Push notifications initialized');
    } catch (pushError) {
      logger.warn('⚠️ Push notifications initialization failed:', pushError.message);
    }

    // Start HTTP server
    httpServer.listen(PORT, () => {
      logger.info(`🚀 Server running on port ${PORT}`);
      logger.info(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`🔗 Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`);
      logger.info(`🔌 WebSocket ready on path: ${SOCKET_IO_PATH}`);
      
      // Restore WhatsApp sessions after server is ready (delay to ensure everything is initialized)
      setTimeout(async () => {
        try {
          logger.info('Restoring WhatsApp sessions...');
          await whatsappService.restoreSessions();
          logger.info('✅ WhatsApp sessions restoration completed');
        } catch (error) {
          logger.error('❌ Failed to restore WhatsApp sessions:', error);
        }
      }, 5000); // Wait 5 seconds after server start
    });

    // Handle server errors (e.g., port already in use)
    httpServer.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        logger.error(`❌ Port ${PORT} is already in use. Please stop the process using this port or change the PORT in .env`);
        logger.error(`   To find and kill the process: fuser -k ${PORT}/tcp or lsof -ti:${PORT} | xargs kill -9`);
        process.exit(1);
      } else {
        logger.error('❌ Server error:', error);
        process.exit(1);
      }
    });
  } catch (error) {
    logger.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  logger.info(`\n${signal} received. Shutting down gracefully...`);
  
  try {
    // Shutdown WhatsApp clients first (this closes Chrome processes)
    logger.info('Closing WhatsApp clients and Chrome processes...');
    await whatsappService.shutdownAll();
    
    // Close Socket.io connections
    if (io) {
      logger.info('Closing Socket.io connections...');
      io.close();
    }
    
    // Disconnect database
    await prisma.$disconnect();
    logger.info('Database disconnected');
    
    // Close HTTP server
    httpServer.close(() => {
      logger.info('HTTP server closed');
      process.exit(0);
    });
    
    // Force exit after 30 seconds if graceful shutdown takes too long
    setTimeout(() => {
      logger.error('Graceful shutdown timeout. Forcing exit...');
      process.exit(1);
    }, 30000);
    
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Start the server
startServer();

export { app, io };
