/**
 * ===========================================
 * Channel Routes (WhatsApp, Facebook)
 * ===========================================
 */

import { Router } from 'express';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { whatsappService } from '../services/whatsapp.service.js';
import { facebookService } from '../services/facebook.service.js';
import { instagramService } from '../services/instagram.service.js';
import { telegramService } from '../services/telegram.service.js';
import { authenticate } from '../middleware/auth.js';
import { validate, channelValidation, idParam, body } from '../middleware/validate.js';
import { CHANNEL_TYPES } from '../config/constants.js';

const router = Router();

/**
 * Middleware to validate companyId exists
 */
const requireCompanyId = (req, res, next) => {
  if (!req.user.companyId) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'COMPANY_REQUIRED',
        message: 'Company ID is required. Please ensure your account is associated with a company.',
      },
    });
  }
  next();
};

/**
 * GET /api/v1/channels
 * List all channels for company
 */
router.get('/', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const channels = await prisma.channel.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: channels,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels
 * Create a new channel
 */
router.post('/', authenticate, requireCompanyId, channelValidation, validate, async (req, res, next) => {
  try {
    const channel = await prisma.channel.create({
      data: {
        companyId: req.user.companyId,
        type: req.body.type,
        name: req.body.name,
        status: 'DISCONNECTED',
      },
    });

    res.status(201).json({
      success: true,
      message: 'Channel created',
      data: channel,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/:id
 * Get channel by ID
 */
router.get('/:id', authenticate, requireCompanyId, idParam, validate, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!channel) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Channel not found' },
      });
    }

    res.json({
      success: true,
      data: channel,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/v1/channels/:id
 * Delete channel
 */
router.delete('/:id', authenticate, requireCompanyId, idParam, validate, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId,
      },
    });

    if (!channel) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Channel not found' },
      });
    }

    // Disconnect if connected
    if (channel.type === CHANNEL_TYPES.WHATSAPP) {
      await whatsappService.disconnect(req.user.companyId);
    }

    await prisma.channel.delete({
      where: { id: req.params.id },
    });

    res.json({
      success: true,
      message: 'Channel deleted',
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// WhatsApp Routes
// ===========================================

/**
 * GET /api/v1/channels/whatsapp/status
 * Get WhatsApp connection status
 */
router.get('/whatsapp/status', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const status = await whatsappService.getStatus(req.user.companyId);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/whatsapp/connect
 * Initialize WhatsApp connection
 */
router.post('/whatsapp/connect', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const companyId = req.user.companyId;
    
    logger.info(`WhatsApp connect requested for company ${companyId}`);
    
    // Validate companyId exists in database
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'COMPANY_NOT_FOUND',
          message: 'Company not found. Please contact support.',
        },
      });
    }

    // Clear old QR code and update status to CONNECTING
    // This ensures we don't return stale QR codes
    await prisma.channel.upsert({
      where: {
        companyId_type: {
          companyId: companyId,
          type: CHANNEL_TYPES.WHATSAPP,
        },
      },
      create: {
        companyId: companyId,
        type: CHANNEL_TYPES.WHATSAPP,
        name: 'WhatsApp',
        status: 'CONNECTING',
        qrCode: null, // Clear any old QR code
      },
      update: {
        status: 'CONNECTING',
        qrCode: null, // Clear any old QR code - new one will be generated
      },
    });
    
    logger.info(`WhatsApp channel updated to CONNECTING, old QR cleared for company ${companyId}`);

    const result = await whatsappService.initializeClient(companyId);

    res.json({
      success: true,
      message: 'WhatsApp connection initiated',
      data: result,
    });
  } catch (error) {
    logger.error(`WhatsApp connect error for company ${req.user.companyId}:`, error);
    next(error);
  }
});

/**
 * POST /api/v1/channels/whatsapp/disconnect
 * Disconnect WhatsApp
 */
router.post('/whatsapp/disconnect', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    await whatsappService.disconnect(req.user.companyId);

    res.json({
      success: true,
      message: 'WhatsApp disconnected',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/whatsapp/qr
 * Get current QR code
 */
router.get('/whatsapp/qr', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const qr = whatsappService.getQRCode(req.user.companyId);

    res.json({
      success: true,
      data: { qr },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/whatsapp/send
 * Send WhatsApp message
 */
router.post('/whatsapp/send', authenticate, requireCompanyId, [
  body('phoneNumber').notEmpty().withMessage('Phone number is required'),
  body('message').notEmpty().withMessage('Message is required'),
], validate, async (req, res, next) => {
  try {
    await whatsappService.sendMessage(
      req.user.companyId,
      req.body.phoneNumber,
      req.body.message
    );

    res.json({
      success: true,
      message: 'Message sent',
    });
  } catch (error) {
    next(error);
  }
});

// ===========================================
// Facebook Routes
// ===========================================

/**
 * GET /api/v1/channels/facebook/status
 * Get Facebook connection status
 */
router.get('/facebook/status', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const status = await facebookService.getStatus(req.user.companyId);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/facebook/connect
 * Connect Facebook page
 */
router.post('/facebook/connect', authenticate, requireCompanyId, [
  body('accessToken').notEmpty().withMessage('Access token is required'),
  body('pageId').notEmpty().withMessage('Page ID is required'),
  body('appId').optional().isString(),
  body('appSecret').optional().isString(),
], validate, async (req, res, next) => {
  try {
    const { accessToken, pageId, appId, appSecret } = req.body;
    
    const channel = await facebookService.connectPage(
      req.user.companyId,
      accessToken,
      pageId,
      appId,    // Custom app ID (optional)
      appSecret // Custom app secret (optional)
    );

    res.json({
      success: true,
      message: 'Facebook page connected',
      data: channel,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/facebook/disconnect
 * Disconnect Facebook page
 */
router.post('/facebook/disconnect', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    await facebookService.disconnect(req.user.companyId);

    res.json({
      success: true,
      message: 'Facebook disconnected',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/facebook/oauth
 * Get Facebook OAuth URL for automatic connection using platform's app
 */
router.get('/facebook/oauth', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const appId = process.env.FACEBOOK_APP_ID;
    const redirectUri = `${process.env.API_URL || 'https://workflow.anmka.com/chatbot-api'}/api/v1/channels/facebook/oauth/callback`;
    
    if (!appId) {
      return res.status(400).json({
        success: false,
        error: { message: 'Facebook App ID not configured on the platform' }
      });
    }

    // Generate state token with company ID for security
    const state = Buffer.from(JSON.stringify({
      companyId: req.user.companyId,
      userId: req.user.id,
      timestamp: Date.now()
    })).toString('base64');

    // Store state in sessionData for verification
    await prisma.channel.upsert({
      where: {
        companyId_type: {
          companyId: req.user.companyId,
          type: 'FACEBOOK'
        }
      },
      update: {
        sessionData: JSON.stringify({ oauthState: state, oauthTimestamp: Date.now() })
      },
      create: {
        companyId: req.user.companyId,
        type: 'FACEBOOK',
        name: 'Facebook Messenger',
        status: 'DISCONNECTED',
        sessionData: JSON.stringify({ oauthState: state, oauthTimestamp: Date.now() })
      }
    });

    // Facebook OAuth URL with required permissions (including Instagram)
    const scopes = [
      'pages_messaging',
      'pages_show_list', 
      'pages_manage_metadata',
      'pages_read_engagement',
      'instagram_basic',
      'instagram_manage_messages',
      'public_profile'
    ].join(',');

    const oauthUrl = `https://www.facebook.com/v18.0/dialog/oauth?` +
      `client_id=${appId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&state=${encodeURIComponent(state)}` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&response_type=code`;

    res.json({
      success: true,
      data: { 
        oauthUrl,
        appId,
        redirectUri 
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/facebook/oauth/callback
 * Handle Facebook OAuth callback
 */
router.get('/facebook/oauth/callback', async (req, res, next) => {
  try {
    const { code, state, error: oauthError, error_description } = req.query;

    // Handle OAuth errors
    if (oauthError) {
      logger.error('Facebook OAuth error:', oauthError, error_description);
      const isRedirectUriError = error_description?.toLowerCase().includes('redirect') || 
                                 error_description?.toLowerCase().includes('whitelist');
      
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>خطأ في تسجيل الدخول</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #e74c3c;">❌ فشل تسجيل الدخول</h2>
            <p style="margin: 20px 0;">${error_description || oauthError}</p>
            ${isRedirectUriError ? `
            <div style="background: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 20px; margin: 20px 0; text-align: right; direction: rtl;">
              <h3 style="color: #856404; margin-top: 0;">🔧 الحل:</h3>
              <p style="color: #856404; margin: 10px 0;">يجب إضافة عنوان URL التالي في إعدادات تطبيق Facebook:</p>
              <code style="background: #fff; padding: 10px; border-radius: 4px; display: block; margin: 10px 0; direction: ltr; text-align: left; word-break: break-all;">
                https://workflow.anmka.com/chatbot-api/api/v1/channels/facebook/oauth/callback
              </code>
              <p style="color: #856404; margin: 10px 0; font-size: 14px;">
                <strong>الخطوات:</strong><br>
                1. اذهب إلى <a href="https://developers.facebook.com/apps" target="_blank" style="color: #0066cc;">Meta Developers</a><br>
                2. اختر تطبيقك<br>
                3. Settings > Basic<br>
                4. أضف العنوان أعلاه في "Valid OAuth Redirect URIs"<br>
                5. احفظ التغييرات وأعد المحاولة
              </p>
            </div>
            ` : ''}
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: '${oauthError}',
                description: '${error_description || ''}'
              }, '*');
            }
            setTimeout(() => window.close(), ${isRedirectUriError ? 10000 : 2000});
          </script>
        </body>
        </html>
      `);
    }

    if (!code || !state) {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>خطأ</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ خطأ في المعاملات</h2>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'missing_params'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    // Decode and verify state
    let stateData;
    try {
      stateData = JSON.parse(Buffer.from(state, 'base64').toString());
    } catch (e) {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>خطأ</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ حالة غير صالحة</h2>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'invalid_state'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    const { companyId, userId, timestamp } = stateData;

    // Check state expiry (15 minutes)
    if (Date.now() - timestamp > 15 * 60 * 1000) {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>انتهت الصلاحية</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ انتهت صلاحية الجلسة</h2>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'state_expired'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    // Verify state matches stored state
    const channel = await prisma.channel.findFirst({
      where: { companyId, type: 'FACEBOOK' }
    });

    if (channel?.sessionData) {
      try {
        const sessionData = JSON.parse(channel.sessionData);
        if (sessionData.oauthState !== state) {
          return res.send(`
            <!DOCTYPE html>
            <html>
            <head>
              <title>خطأ</title>
              <meta charset="utf-8">
            </head>
            <body>
              <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
                <h2 style="color: #e74c3c;">❌ عدم تطابق الحالة</h2>
                <p style="color: #666;">جاري إغلاق النافذة...</p>
              </div>
              <script>
                if (window.opener) {
                  window.opener.postMessage({
                    type: 'FACEBOOK_OAUTH_ERROR',
                    error: 'state_mismatch'
                  }, '*');
                }
                setTimeout(() => window.close(), 2000);
              </script>
            </body>
            </html>
          `);
        }
      } catch (e) {
        // Continue if sessionData parsing fails
      }
    }

    // Exchange code for access token
    const appId = process.env.FACEBOOK_APP_ID;
    const appSecret = process.env.FACEBOOK_APP_SECRET;
    const redirectUri = `${process.env.API_URL || 'https://workflow.anmka.com/chatbot-api'}/api/v1/channels/facebook/oauth/callback`;

    const tokenResponse = await fetch(
      `https://graph.facebook.com/v18.0/oauth/access_token?` +
      `client_id=${appId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&client_secret=${appSecret}` +
      `&code=${code}`
    );

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      logger.error('Failed to exchange code for token:', errorData);
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>خطأ</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ فشل استبدال الرمز</h2>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'token_exchange_failed'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    const tokenData = await tokenResponse.json();
    let userAccessToken = tokenData.access_token;

    // Exchange for long-lived user token (60 days) - required for page tokens with full permissions
    try {
      const longLivedResponse = await fetch(
        `https://graph.facebook.com/v18.0/oauth/access_token?` +
        `grant_type=fb_exchange_token` +
        `&client_id=${appId}` +
        `&client_secret=${appSecret}` +
        `&fb_exchange_token=${userAccessToken}`
      );
      if (longLivedResponse.ok) {
        const longLivedData = await longLivedResponse.json();
        userAccessToken = longLivedData.access_token;
        logger.info('Exchanged for long-lived user token');
      }
    } catch (e) {
      logger.warn('Could not get long-lived token, using short-lived:', e.message);
    }

    // Get user's pages with Instagram business account (fields ensure proper token scope)
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v18.0/me/accounts?` +
      `fields=id,name,access_token,instagram_business_account{id,username}&` +
      `access_token=${userAccessToken}`
    );

    if (!pagesResponse.ok) {
      const errorData = await pagesResponse.json();
      logger.error('Failed to get pages:', errorData);
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>خطأ</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ فشل جلب الصفحات</h2>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'pages_fetch_failed'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    const pagesData = await pagesResponse.json();

    if (!pagesData.data || pagesData.data.length === 0) {
      return res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>لا توجد صفحات</title>
          <meta charset="utf-8">
        </head>
        <body>
          <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
            <h2 style="color: #e74c3c;">❌ لا توجد صفحات</h2>
            <p>لا توجد صفحات فيسبوك مرتبطة بحسابك</p>
            <p style="color: #666;">جاري إغلاق النافذة...</p>
          </div>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'FACEBOOK_OAUTH_ERROR',
                error: 'no_pages'
              }, '*');
            }
            setTimeout(() => window.close(), 2000);
          </script>
        </body>
        </html>
      `);
    }

    // Build pages with Instagram (use instagram_business_account from response if available)
    logger.info(`Processing ${pagesData.data.length} pages with Instagram...`);
    const pagesWithInstagram = await Promise.all(
      pagesData.data.map(async (page) => {
        let instagram = { linked: false };
        if (page.instagram_business_account?.id) {
          instagram = {
            linked: true,
            id: page.instagram_business_account.id,
            username: page.instagram_business_account.username
          };
        } else {
          try {
            const igAccount = await facebookService.getInstagramAccountForPage(
              page.access_token,
              page.id
            );
            instagram = igAccount || instagram;
          } catch (error) {
            logger.warn(`Error checking Instagram for page ${page.id}:`, error.message);
          }
        }
        return {
          id: page.id,
          name: page.name,
          access_token: page.access_token,
          instagram
        };
      })
    );

    // ============================================
    // IMPORTANT: Update tokens for ALL pages this Facebook user manages
    // that are already connected in the system (for different companies)
    // This prevents pages from being disconnected when the same FB user
    // connects a different page to a different company
    // ============================================
    try {
      const pageIds = pagesWithInstagram.map(p => p.id);
      
      // Find all existing Facebook channels with these page IDs (across all companies)
      const existingChannels = await prisma.channel.findMany({
        where: {
          type: 'FACEBOOK',
          pageId: { in: pageIds },
          companyId: { not: companyId } // Don't include current company
        }
      });

      if (existingChannels.length > 0) {
        logger.info(`[Facebook OAuth] Found ${existingChannels.length} existing pages from same FB user in other companies`);
        
        // Update each existing channel with fresh token
        for (const existingChannel of existingChannels) {
          const freshPage = pagesWithInstagram.find(p => p.id === existingChannel.pageId);
          if (freshPage) {
            try {
              // Get a proper page access token (never-expiring)
              const pageAccessToken = await facebookService.getPageAccessToken(userAccessToken, freshPage.id);
              
              await prisma.channel.update({
                where: { id: existingChannel.id },
                data: {
                  accessToken: pageAccessToken,
                  status: 'CONNECTED',
                  lastActiveAt: new Date()
                }
              });
              
              // Re-subscribe to webhooks with fresh token
              await facebookService.subscribeToWebhooks(pageAccessToken, existingChannel.pageId);
              
              logger.info(`[Facebook OAuth] Refreshed token for page ${existingChannel.name} (company: ${existingChannel.companyId})`);
            } catch (refreshError) {
              logger.error(`[Facebook OAuth] Failed to refresh token for page ${existingChannel.name}:`, refreshError.message);
            }
          }
        }
      }
    } catch (refreshAllError) {
      // Don't fail the main OAuth flow if this fails
      logger.error('[Facebook OAuth] Error refreshing existing page tokens:', refreshAllError.message);
    }

    // If only one page, connect automatically
    if (pagesWithInstagram.length === 1) {
      const page = pagesWithInstagram[0];
      try {
        const connectedChannel = await facebookService.connectPage(companyId, page.access_token, page.id, userAccessToken);
        
        // If Instagram account is linked, connect it too
        if (page.instagram?.linked && page.instagram?.id) {
          try {
            await instagramService.connectAccount(
              companyId,
              page.access_token, // Use page access token for Instagram
              page.instagram.id
            );
            logger.info(`Instagram account @${page.instagram.username} connected for page ${page.name}`);
          } catch (igError) {
            logger.warn(`Failed to connect Instagram account for page ${page.name}:`, igError.message);
            // Continue even if Instagram connection fails
          }
        }
        
        // Return HTML page that closes popup and notifies parent
        const instagramInfo = page.instagram?.linked 
          ? `<p>Instagram: @${page.instagram.username || 'Connected'}</p>` 
          : '';
        
        return res.send(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>تم الربط بنجاح</title>
            <meta charset="utf-8">
          </head>
          <body>
            <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
              <h2 style="color: #25D366;">✅ تم ربط صفحة فيسبوك بنجاح!</h2>
              <p>الصفحة: ${page.name}</p>
              ${instagramInfo}
              <p style="color: #666;">جاري إغلاق النافذة...</p>
            </div>
            <script>
              // Notify parent window
              if (window.opener) {
                window.opener.postMessage({
                  type: 'FACEBOOK_OAUTH_SUCCESS',
                  pageName: '${page.name}',
                  instagramLinked: ${page.instagram?.linked || false}
                }, '*');
              }
              // Close popup after 1 second
              setTimeout(() => {
                window.close();
              }, 1000);
            </script>
          </body>
          </html>
        `);
      } catch (connectError) {
        logger.error('Failed to connect page:', connectError);
        return res.send(`
          <!DOCTYPE html>
          <html>
          <head>
            <title>فشل الربط</title>
            <meta charset="utf-8">
          </head>
          <body>
            <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
              <h2 style="color: #e74c3c;">❌ فشل ربط الصفحة</h2>
              <p style="color: #666;">جاري إغلاق النافذة...</p>
            </div>
            <script>
              if (window.opener) {
                window.opener.postMessage({
                  type: 'FACEBOOK_OAUTH_ERROR',
                  error: 'connection_failed'
                }, '*');
              }
              setTimeout(() => window.close(), 2000);
            </script>
          </body>
          </html>
        `);
      }
    }

    // If multiple pages, store them with Instagram info and redirect to page selection
    await prisma.channel.update({
      where: {
        companyId_type: {
          companyId,
          type: 'FACEBOOK'
        }
      },
      data: {
        sessionData: JSON.stringify({
          pendingPages: pagesWithInstagram.map(p => ({
            id: p.id,
            name: p.name,
            access_token: p.access_token,
            instagram: p.instagram
          })),
          userAccessToken,
          pendingTimestamp: Date.now()
        })
      }
    });

    // Return HTML page that closes popup and notifies parent to show page selection
    return res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>اختر الصفحة</title>
        <meta charset="utf-8">
      </head>
      <body>
        <div style="text-align: center; padding: 50px; font-family: Arial, sans-serif;">
          <h2 style="color: #1877F2;">تم تسجيل الدخول بنجاح!</h2>
          <p>تم العثور على ${pagesWithInstagram.length} صفحة</p>
          <p style="color: #666;">جاري إغلاق النافذة...</p>
        </div>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'FACEBOOK_OAUTH_PAGES',
              count: ${pagesWithInstagram.length}
            }, '*');
          }
          setTimeout(() => window.close(), 1000);
        </script>
      </body>
      </html>
    `);

  } catch (error) {
    logger.error('Facebook OAuth callback error:', error);
    return res.redirect(`${process.env.FRONTEND_URL || 'https://workflow.anmka.com'}/dashboard/channels?error=unknown`);
  }
});

/**
 * GET /api/v1/channels/facebook/pending-pages
 * Get pending pages for selection after OAuth
 */
router.get('/facebook/pending-pages', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: { companyId: req.user.companyId, type: 'FACEBOOK' }
    });

    if (!channel?.sessionData) {
      return res.json({ success: true, data: { pages: [] } });
    }

    try {
      const sessionData = JSON.parse(channel.sessionData);
      
      // Check if pending pages expired (15 minutes)
      if (sessionData.pendingTimestamp && Date.now() - sessionData.pendingTimestamp > 15 * 60 * 1000) {
        return res.json({ success: true, data: { pages: [], expired: true } });
      }

      return res.json({
        success: true,
        data: { 
          pages: sessionData.pendingPages || [],
          userAccessToken: sessionData.userAccessToken
        }
      });
    } catch (e) {
      return res.json({ success: true, data: { pages: [] } });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/facebook/select-page
 * Select a page from pending pages after OAuth
 */
router.post('/facebook/select-page', authenticate, requireCompanyId, [
  body('pageId').notEmpty().withMessage('Page ID is required'),
], validate, async (req, res, next) => {
  try {
    const { pageId } = req.body;
    
    const channel = await prisma.channel.findFirst({
      where: { companyId: req.user.companyId, type: 'FACEBOOK' }
    });

    if (!channel?.sessionData) {
      return res.status(400).json({
        success: false,
        error: { message: 'No pending pages found. Please start the OAuth flow again.' }
      });
    }

    const sessionData = JSON.parse(channel.sessionData);
    const selectedPage = sessionData.pendingPages?.find(p => p.id === pageId);

    if (!selectedPage) {
      return res.status(400).json({
        success: false,
        error: { message: 'Selected page not found in pending pages.' }
      });
    }

    // Connect the selected page (pass userAccessToken for getting reliable page token)
    const connectedChannel = await facebookService.connectPage(
      req.user.companyId,
      selectedPage.access_token,
      selectedPage.id,
      sessionData.userAccessToken // Pass user token for more reliable page token
    );

    // If Instagram account is linked, connect it too
    if (selectedPage.instagram?.linked && selectedPage.instagram?.id) {
      try {
        await instagramService.connectAccount(
          req.user.companyId,
          selectedPage.access_token, // Use page access token for Instagram
          selectedPage.instagram.id
        );
        logger.info(`Instagram account @${selectedPage.instagram.username} connected for page ${selectedPage.name}`);
      } catch (igError) {
        logger.warn(`Failed to connect Instagram account for page ${selectedPage.name}:`, igError.message);
        // Continue even if Instagram connection fails - Facebook page is still connected
      }
    }

    res.json({
      success: true,
      message: 'Facebook page connected successfully',
      data: {
        ...connectedChannel,
        instagramLinked: selectedPage.instagram?.linked || false,
        instagramUsername: selectedPage.instagram?.username || null
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/facebook/pages-with-instagram
 * Get all Facebook pages with their linked Instagram accounts
 * Requires user access token from OAuth flow
 */
router.get('/facebook/pages-with-instagram', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: { companyId: req.user.companyId, type: 'FACEBOOK' }
    });

    if (!channel?.sessionData) {
      return res.status(400).json({
        success: false,
        error: { message: 'No OAuth session found. Please start the OAuth flow first.' }
      });
    }

    const sessionData = JSON.parse(channel.sessionData);
    const userAccessToken = sessionData.userAccessToken;

    if (!userAccessToken) {
      return res.status(400).json({
        success: false,
        error: { message: 'No access token found. Please complete the OAuth flow.' }
      });
    }

    // Get pages with Instagram accounts
    const pagesWithInstagram = await facebookService.getPagesWithInstagram(userAccessToken);

    res.json({
      success: true,
      data: {
        pages: pagesWithInstagram
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/facebook/webhook
 * Facebook webhook verification
 */
router.get('/facebook/webhook', (req, res) => {
  try {
    const challenge = facebookService.verifyWebhook(
      req.query['hub.mode'],
      req.query['hub.verify_token'],
      req.query['hub.challenge']
    );

    res.status(200).send(challenge);
  } catch (error) {
    res.status(403).send('Forbidden');
  }
});

/**
 * POST /api/v1/channels/facebook/webhook
 * Facebook webhook handler
 */
router.post('/facebook/webhook', async (req, res) => {
  try {
    // Respond immediately to Facebook
    res.status(200).send('EVENT_RECEIVED');

    // Process webhook asynchronously
    await facebookService.handleWebhook(req.body);
  } catch (error) {
    console.error('Facebook webhook error:', error);
  }
});

// ===========================================
// Instagram Routes
// ===========================================

/**
 * GET /api/v1/channels/instagram/status
 * Get Instagram connection status
 */
router.get('/instagram/status', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const status = await instagramService.getStatus(req.user.companyId);

    res.json({
      success: true,
      data: status,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/instagram/connect
 * Connect Instagram Business Account
 */
router.post('/instagram/connect', authenticate, requireCompanyId, [
  body('accessToken').notEmpty().withMessage('Access token is required'),
  body('instagramAccountId').notEmpty().withMessage('Instagram Account ID is required'),
], validate, async (req, res, next) => {
  try {
    const channel = await instagramService.connectAccount(
      req.user.companyId,
      req.body.accessToken,
      req.body.instagramAccountId
    );

    res.json({
      success: true,
      message: 'Instagram account connected',
      data: channel,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/instagram/disconnect
 * Disconnect Instagram
 */
router.post('/instagram/disconnect', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    await instagramService.disconnect(req.user.companyId);

    res.json({
      success: true,
      message: 'Instagram disconnected',
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/channels/instagram/webhook
 * Instagram webhook verification (uses same endpoint as Facebook)
 */
router.get('/instagram/webhook', (req, res) => {
  try {
    const challenge = instagramService.verifyWebhook(
      req.query['hub.mode'],
      req.query['hub.verify_token'],
      req.query['hub.challenge']
    );

    res.status(200).send(challenge);
  } catch (error) {
    res.status(403).send('Forbidden');
  }
});

/**
 * POST /api/v1/channels/instagram/webhook
 * Instagram webhook handler
 */
router.post('/instagram/webhook', async (req, res) => {
  try {
    // Respond immediately to Instagram
    res.status(200).send('EVENT_RECEIVED');

    // Process webhook asynchronously
    await instagramService.handleWebhook(req.body);
  } catch (error) {
    console.error('Instagram webhook error:', error);
  }
});

/**
 * GET /api/v1/channels/telegram/status
 * Get Telegram channel status
 */
router.get('/telegram/status', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.TELEGRAM,
      },
    });

    if (!channel) {
      return res.json({
        success: true,
        data: {
          connected: false,
          status: 'DISCONNECTED',
        },
      });
    }

    res.json({
      success: true,
      data: {
        connected: channel.status === 'CONNECTED',
        status: channel.status,
        botUsername: channel.name,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/telegram/connect
 * Connect Telegram bot
 */
router.post('/telegram/connect', authenticate, requireCompanyId, [
  body('botToken').notEmpty().withMessage('Bot token is required'),
], validate, async (req, res, next) => {
  try {
    const { botToken } = req.body;

    // Verify bot token by getting bot info
    try {
      const botInfoUrl = `https://api.telegram.org/bot${botToken}/getMe`;
      const botInfoResponse = await fetch(botInfoUrl);
      const botInfo = await botInfoResponse.json();

      if (!botInfo.ok) {
        return res.status(400).json({
          success: false,
          error: { message: 'Invalid bot token' },
        });
      }

      const botUsername = botInfo.result.username;

      // Set webhook
      const webhookUrl = `${process.env.BACKEND_URL || 'https://workflow.anmka.com/chatbot-api'}/api/v1/telegram/webhook/${req.user.companyId}`;
      await telegramService.setWebhook(botToken, webhookUrl);

      // Create or update channel
      const channel = await prisma.channel.upsert({
        where: {
          companyId_type: {
            companyId: req.user.companyId,
            type: CHANNEL_TYPES.TELEGRAM,
          },
        },
        update: {
          accessToken: botToken,
          status: 'CONNECTED',
          name: botUsername,
        },
        create: {
          companyId: req.user.companyId,
          type: CHANNEL_TYPES.TELEGRAM,
          accessToken: botToken,
          status: 'CONNECTED',
          name: botUsername,
        },
      });

      res.json({
        success: true,
        message: 'Telegram bot connected successfully',
        messageAr: 'تم ربط بوت Telegram بنجاح',
        data: {
          botUsername,
          webhookUrl,
        },
      });
    } catch (error) {
      logger.error('Error connecting Telegram bot:', error);
      return res.status(400).json({
        success: false,
        error: { message: 'Failed to connect bot. Please check your bot token.' },
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/channels/telegram/disconnect
 * Disconnect Telegram bot
 */
router.post('/telegram/disconnect', authenticate, requireCompanyId, async (req, res, next) => {
  try {
    const channel = await prisma.channel.findFirst({
      where: {
        companyId: req.user.companyId,
        type: CHANNEL_TYPES.TELEGRAM,
      },
    });

    if (channel) {
      // Delete webhook
      if (channel.accessToken) {
        try {
          await telegramService.setWebhook(channel.accessToken, '');
        } catch (error) {
          logger.warn('Error deleting Telegram webhook:', error);
        }
      }

      // Update channel status
      await prisma.channel.update({
        where: { id: channel.id },
        data: { status: 'DISCONNECTED' },
      });
    }

    res.json({
      success: true,
      message: 'Telegram bot disconnected',
      messageAr: 'تم قطع الاتصال ببوت Telegram',
    });
  } catch (error) {
    next(error);
  }
});

export default router;
