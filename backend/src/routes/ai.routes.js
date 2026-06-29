/**
 * ===========================================
 * AI Routes
 * ===========================================
 */

import { Router } from 'express';
import multer from 'multer';
import { aiService } from '../services/ai.service.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validate, aiMessageValidation, body } from '../middleware/validate.js';
import { AI_MODELS } from '../config/constants.js';

const router = Router();

// Configure multer for audio/image uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB max
  },
  fileFilter: (req, file, cb) => {
    // Allow audio and image files
    if (file.mimetype.startsWith('audio/') || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only audio and image files are allowed'));
    }
  }
});

/**
 * POST /api/v1/ai/respond
 * Generate AI response (main endpoint)
 */
router.post('/respond', optionalAuth, aiMessageValidation, validate, async (req, res, next) => {
  try {
    const { companyId, conversationId, userIdentifier, message, channelType } = req.body;

    // Use authenticated user's company or provided companyId
    const targetCompanyId = req.user?.companyId || companyId;

    if (!targetCompanyId) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_COMPANY',
          message: 'Company ID is required',
        },
      });
    }

    const result = await aiService.generateResponse({
      companyId: targetCompanyId,
      conversationId,
      userIdentifier: userIdentifier || req.user?.id || `anon_${Date.now()}`,
      message,
      channelType: channelType || 'API',
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/ai/preview
 * Preview chat (for testing in dashboard)
 */
router.post('/preview', authenticate, [
  body('message').trim().notEmpty().withMessage('Message is required'),
  body('history').optional().isArray().withMessage('History must be an array'),
], validate, async (req, res, next) => {
  try {
    const { message, history } = req.body;

    const result = await aiService.previewChat({
      companyId: req.user.companyId,
      message,
      history: history || [],
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/ai/models
 * Get available AI models
 */
router.get('/models', authenticate, (req, res) => {
  res.json({
    success: true,
    data: AI_MODELS,
  });
});

/**
 * POST /api/v1/ai/test-key
 * Test OpenAI API key
 */
router.post('/test-key', authenticate, [
  body('apiKey').notEmpty().withMessage('API key is required'),
], validate, async (req, res, next) => {
  try {
    const { default: OpenAI } = await import('openai');
    
    const client = new OpenAI({ apiKey: req.body.apiKey });

    // Test the API key with a simple request
    await client.models.list();

    res.json({
      success: true,
      message: 'API key is valid',
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_API_KEY',
        message: 'Invalid or expired API key',
      },
    });
  }
});

/**
 * POST /api/v1/ai/generate-prompt
 * Generate system prompt preview
 */
router.post('/generate-prompt', authenticate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    const prompt = await aiService.buildSystemPrompt(company);

    res.json({
      success: true,
      data: { prompt },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/ai/generate-personality
 * Generate AI personality prompt based on company settings
 */
router.post('/generate-personality', authenticate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: {
        knowledgeBase: { where: { isActive: true } },
        products: { where: { inStock: true }, take: 20 }
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    // Generate personality based on company configuration
    const personality = generatePersonality(company);

    // Update company with generated system prompt
    await prisma.company.update({
      where: { id: req.user.companyId },
      data: { systemPrompt: personality }
    });

    res.json({
      success: true,
      data: { personality },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Helper function to generate AI personality
 */
function generatePersonality(company) {
  const languages = company.botLanguages || ['ar'];
  const languagesList = Array.isArray(languages) ? languages : JSON.parse(languages);
  
  const languageNames = {
    ar: 'العربية',
    en: 'English',
    fr: 'Français',
    de: 'Deutsch'
  };

  const purposeText = {
    sales: 'مساعدة العملاء في عملية الشراء وتقديم المنتجات والخدمات',
    support: 'دعم العملاء والإجابة على استفساراتهم وحل مشاكلهم',
    both: 'مساعدة العملاء في عملية الشراء ودعمهم في حل أي مشاكل'
  };

  const styleText = {
    formal: 'استخدم اللغة العربية الفصحى بشكل احترافي',
    colloquial: 'استخدم اللهجة العامية المصرية بشكل ودود',
    mixed: 'امزج بين الفصحى والعامية حسب السياق'
  };

  let prompt = `# ${company.botName || 'مساعد أنمكا'}

أنت مساعد ذكي لشركة "${company.name}".

## الهوية والشخصية
- اسمك: ${company.botName || 'مساعد أنمكا'}
- شخصيتك: ودود، محترف، ومتعاون
- ${styleText[company.botLanguageStyle] || styleText.colloquial}

## اللغات المدعومة
${languagesList.map(l => `- ${languageNames[l] || l}`).join('\n')}

## مهمتك الأساسية
${purposeText[company.botPurpose] || purposeText.both}

## معلومات الشركة
- الاسم: ${company.name}
${company.industry ? `- المجال: ${company.industry}` : ''}
${company.description ? `- الوصف: ${company.description}` : ''}
${company.phone ? `- رقم الهاتف: ${company.phone}` : ''}
${company.email ? `- البريد الإلكتروني: ${company.email}` : ''}
${company.website ? `- الموقع: ${company.website}` : ''}
${company.address ? `- العنوان: ${company.address}` : ''}

## قواعد مهمة
1. كن دائماً مهذباً ومحترفاً
2. إذا لم تعرف الإجابة، اعترف بذلك واقترح التواصل مع فريق الدعم
3. لا تخترع معلومات غير موجودة في قاعدة المعرفة
4. ساعد العملاء في إتمام عمليات الشراء
5. احرص على الرد بشكل مختصر ومفيد

## ردك الافتراضي
ابدأ دائماً بتحية ودية وقدم المساعدة بشكل فعال.
`;

  // Add products if available
  if (company.products && company.products.length > 0) {
    prompt += `\n## المنتجات المتاحة
${company.products.map(p => `- ${p.title}: ${p.price} ${p.currency}`).join('\n')}
`;
  }

  // Add knowledge base context
  if (company.knowledgeBase && company.knowledgeBase.length > 0) {
    prompt += `\n## معلومات إضافية من قاعدة المعرفة
${company.knowledgeBase.map(kb => `### ${kb.title}\n${kb.content.substring(0, 500)}...`).join('\n\n')}
`;
  }

  return prompt;
}

// ===========================================
// Public Widget Endpoint
// ===========================================

/**
 * POST /api/v1/ai/widget/:companySlug
 * Public chat widget endpoint - supports text, audio, and images
 */
router.post('/widget/:companySlug', upload.single('media'), async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { logger } = await import('../config/logger.js');
    
    // Log request details for debugging
    logger.info(`Widget request received:`, {
      companySlug: req.params.companySlug,
      hasFile: !!req.file,
      fileInfo: req.file ? {
        mimetype: req.file.mimetype,
        size: req.file.size,
        fieldname: req.file.fieldname,
        originalname: req.file.originalname
      } : null,
      bodyMessage: req.body.message,
      bodyKeys: Object.keys(req.body),
      contentType: req.headers['content-type']
    });
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug: req.params.companySlug },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    if (!company.isActive) {
      return res.status(403).json({
        success: false,
        error: { code: 'INACTIVE', message: 'Company is not active' },
      });
    }

    let message = req.body.message || '';
    let mediaInfo = null;
    
    // Handle file upload (audio or image)
    if (req.file) {
      const file = req.file;
      logger.info(`Received file: ${file.mimetype}, size: ${file.size}`);
      
      if (file.mimetype.startsWith('audio/')) {
        // Transcribe audio using Whisper
        try {
          message = await aiService.transcribeAudio(company, file.buffer, file.originalname || 'audio.webm');
          mediaInfo = { type: 'audio', transcription: message };
          logger.info(`Audio transcribed: ${message.substring(0, 100)}...`);
        } catch (err) {
          logger.error('Audio transcription failed:', err);
          return res.status(400).json({
            success: false,
            error: { code: 'TRANSCRIPTION_FAILED', message: 'فشل في تحويل الصوت إلى نص' },
          });
        }
      } else if (file.mimetype.startsWith('image/')) {
        // Convert image to base64 and analyze with vision
        try {
          logger.info(`Processing image: ${file.mimetype}, size: ${file.size} bytes`);
          const base64Image = file.buffer.toString('base64');
          const imageUrl = `data:${file.mimetype};base64,${base64Image}`;
          
          logger.info(`Analyzing image for company ${company.id}...`);
          
          // Analyze image and use as context
          const userPrompt = message || 'ما هذه الصورة؟ صف ما تراه بالتفصيل وأجب على أي أسئلة متعلقة بها.';
          const imageAnalysis = await aiService.analyzeImage(company, imageUrl, userPrompt);
          
          logger.info(`Image analysis completed: ${imageAnalysis.substring(0, 100)}...`);
          
          // Add image context to the message - make it clear this is about an image
          if (message && message.trim()) {
            message = `${message}\n\n[الصورة المرسلة تُظهر: ${imageAnalysis}]`;
          } else {
            message = `العميل أرسل صورة. ${imageAnalysis}`;
          }
          
          mediaInfo = { type: 'image', analysis: imageAnalysis };
          logger.info(`Image processed successfully, message prepared: ${message.substring(0, 100)}...`);
        } catch (err) {
          logger.error('Image analysis failed:', err);
          logger.error('Error details:', {
            message: err.message,
            stack: err.stack,
            companyId: company.id
          });
          
          // Don't fail completely - still try to respond with a generic message
          message = message || 'العميل أرسل صورة لكن لم أتمكن من تحليلها. كيف يمكنني مساعدتك؟';
          mediaInfo = { type: 'image', analysis: null, error: err.message };
          logger.warn('Continuing with fallback message after image analysis failure');
        }
      }
    }
    
    // Validate that we have a message
    if (!message || !message.trim()) {
      logger.warn(`Widget request with no message: companySlug=${req.params.companySlug}, hasFile=${!!req.file}`);
      return res.status(400).json({
        success: false,
        error: { code: 'EMPTY_MESSAGE', message: 'الرسالة مطلوبة' },
      });
    }

    logger.info(`Processing widget message for company ${company.id}, message length: ${message.length}`);

    try {
      const result = await aiService.generateResponse({
        companyId: company.id,
        userIdentifier: req.body.sessionId || `widget_${Date.now()}`,
        message: message.trim(),
        channelType: 'WEB',
      });

      logger.info(`Widget response generated successfully for company ${company.id}`);

      // Build response data
      const responseData = {
        conversationId: result.conversationId,
        message: result.message,
        mediaInfo, // Include media processing info
      };

      // Add welcome message image if available
      if (result.welcomeMessage && result.imageUrl) {
        const baseUrl = process.env.BACKEND_URL || process.env.FRONTEND_URL || 'https://workflow.anmka.com/chatbot-api';
        const fullImageUrl = result.imageUrl.startsWith('http') 
          ? result.imageUrl 
          : `${baseUrl}${result.imageUrl}`;
        responseData.welcomeMessage = true;
        responseData.imageUrl = fullImageUrl;
        logger.info(`Welcome message image included in widget HTTP: ${fullImageUrl}`);
      }

      // Add voice URL if available
      if (result.voiceUrl) {
        const baseUrl = process.env.BACKEND_URL || process.env.FRONTEND_URL || 'https://workflow.anmka.com/chatbot-api';
        const fullVoiceUrl = result.voiceUrl.startsWith('http') 
          ? result.voiceUrl 
          : `${baseUrl}${result.voiceUrl}`;
        
        responseData.voiceUrl = fullVoiceUrl;
        responseData.voiceDuration = result.voiceDuration;
        
        logger.info(`Voice response included in widget HTTP: ${fullVoiceUrl}`);
      }

      // Add order info if available
      if (result.orderCreated) {
        responseData.orderCreated = true;
        responseData.orderNumber = result.orderNumber;
        responseData.orderId = result.orderId;
        logger.info(`Order created via widget HTTP: ${result.orderNumber}`);
      }

      if (result.orderIncomplete) {
        responseData.orderIncomplete = true;
        responseData.missingFields = result.missingFields;
        logger.info(`Order incomplete via widget HTTP. Missing: ${result.missingFields?.join(', ')}`);
      }

      res.json({
        success: true,
        data: responseData,
      });
    } catch (responseError) {
      logger.error(`Error generating response for widget:`, {
        error: responseError.message,
        stack: responseError.stack,
        companyId: company.id
      });
      throw responseError; // Re-throw to be handled by error middleware
    }
  } catch (error) {
    logger.error('Widget endpoint error:', {
      error: error.message,
      stack: error.stack,
      companySlug: req.params.companySlug
    });
    next(error);
  }
});

/**
 * POST /api/v1/ai/transcribe
 * Transcribe audio to text (authenticated)
 */
router.post('/transcribe', authenticate, upload.single('audio'), async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_AUDIO', message: 'Audio file is required' },
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    const transcription = await aiService.transcribeAudio(company, req.file.buffer, req.file.originalname);

    res.json({
      success: true,
      data: { transcription },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/ai/analyze-image
 * Analyze image (authenticated)
 */
router.post('/analyze-image', authenticate, upload.single('image'), async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { code: 'NO_IMAGE', message: 'Image file is required' },
      });
    }

    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    const base64Image = req.file.buffer.toString('base64');
    const imageUrl = `data:${req.file.mimetype};base64,${base64Image}`;
    
    const analysis = await aiService.analyzeImage(company, imageUrl, req.body.prompt);

    res.json({
      success: true,
      data: { analysis },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/ai/generate-website-content
 * Generate AI-powered website homepage content based on company knowledge base and products
 */
router.post('/generate-website-content', authenticate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { logger } = await import('../config/logger.js');
    
    logger.info(`Generating website content for company: ${req.user.companyId}`);
    
    // Fetch company with knowledge base and products
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      include: {
        knowledgeBase: { where: { isActive: true }, take: 20 },
        products: { where: { inStock: true }, take: 30 },
        websiteSettings: true
      }
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Company not found' },
      });
    }

    // Get business description from request body or company data
    const businessDescription = req.body.businessDescription || company.botDescription || company.description || '';
    
    // Check if user has enough data (business description OR knowledge base entries OR products)
    const kbCount = company.knowledgeBase?.length || 0;
    const productCount = company.products?.length || 0;
    const hasBusinessDescription = businessDescription && businessDescription.trim().length > 10;
    
    if (!hasBusinessDescription && kbCount < 2 && productCount < 2) {
      return res.status(400).json({
        success: false,
        error: { 
          code: 'INSUFFICIENT_DATA', 
          message: 'يجب أن يكون لديك وصف للبيزنس أو على الأقل 2 بيانات في قاعدة المعرفة أو المنتجات لاستخدام هذه الميزة',
          messageEn: 'You need a business description or at least 2 entries in knowledge base or products to use this feature'
        },
      });
    }

    // Build context from knowledge base
    const kbContext = company.knowledgeBase.map(kb => 
      `${kb.title}: ${kb.content?.substring(0, 300) || ''}`
    ).join('\n');
    
    // Build products context
    const productsContext = company.products.map(p => 
      `- ${p.title}: ${p.price} ${p.currency}${p.description ? ` - ${p.description.substring(0, 100)}` : ''}`
    ).join('\n');

    // Get first 5 product names for features
    const productNames = company.products.slice(0, 5).map(p => p.title);

    // Build the prompt for AI content generation
    const prompt = `أنت كاتب محتوى محترف. اكتب محتوى للصفحة الرئيسية لموقع "${company.name}".

معلومات الشركة:
- الاسم: ${company.name}
- المجال: ${company.industry || 'متجر إلكتروني'}
- الوصف الأساسي: ${businessDescription || company.description || 'متجر إلكتروني متميز'}

${hasBusinessDescription ? `وصف البيزنس التفصيلي:\n${businessDescription}\n\n` : ''}

قاعدة المعرفة:
${kbContext || 'لا توجد معلومات إضافية'}

المنتجات المتاحة:
${productsContext || 'لا توجد منتجات'}

المطلوب:
اكتب محتوى الصفحة الرئيسية بالتنسيق التالي (JSON):
{
  "heroTitleAr": "عنوان ترحيبي جذاب بالعربية (أقل من 50 حرف)",
  "heroTitleEn": "Catchy welcome title in English (less than 50 chars)",
  "heroSubtitleAr": "وصف مختصر للشركة بالعربية (أقل من 150 حرف)",
  "heroSubtitleEn": "Short company description in English (less than 150 chars)",
  "heroButtonTextAr": "نص زر الترحيب بالعربية (أقل من 20 حرف)",
  "heroButtonTextEn": "Welcome button text in English (less than 20 chars)",
  "aboutTitleAr": "عنوان قسم من نحن بالعربية",
  "aboutTitleEn": "About section title in English",
  "aboutTextAr": "نص قسم من نحن بالعربية (100-200 كلمة)",
  "aboutTextEn": "About section text in English (100-200 words)",
  "ctaTitleAr": "عنوان قسم الدعوة للعمل بالعربية",
  "ctaTitleEn": "CTA section title in English",
  "ctaTextAr": "نص قسم الدعوة للعمل بالعربية",
  "ctaTextEn": "CTA section text in English",
  "ctaButtonTextAr": "نص زر الدعوة للعمل بالعربية",
  "ctaButtonTextEn": "CTA button text in English",
  "features": [
    {
      "icon": "🚚",
      "titleAr": "عنوان الميزة 1 بالعربية",
      "titleEn": "Feature 1 title in English",
      "descriptionAr": "وصف الميزة 1 بالعربية",
      "descriptionEn": "Feature 1 description in English"
    },
    {
      "icon": "⭐",
      "titleAr": "عنوان الميزة 2 بالعربية",
      "titleEn": "Feature 2 title in English",
      "descriptionAr": "وصف الميزة 2 بالعربية",
      "descriptionEn": "Feature 2 description in English"
    },
    {
      "icon": "🛡️",
      "titleAr": "عنوان الميزة 3 بالعربية",
      "titleEn": "Feature 3 title in English",
      "descriptionAr": "وصف الميزة 3 بالعربية",
      "descriptionEn": "Feature 3 description in English"
    }
  ]
}

قواعد مهمة:
1. اجعل المحتوى مناسب لنوع البيزنس
2. استخدم المعلومات من قاعدة المعرفة والمنتجات
3. لا تتجاوز الحدود المذكورة للأحرف
4. اجعل المحتوى جذاب ومحترف
5. المميزات يجب أن تكون مناسبة لنوع البيزنس

أرجع JSON فقط بدون أي نص إضافي.`;

    // Call OpenAI API
    const { default: OpenAI } = await import('openai');
    const apiKey = company.openaiApiKey || process.env.OPENAI_API_KEY;
    
    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: { 
          code: 'NO_API_KEY', 
          message: 'مفتاح OpenAI API غير متوفر',
          messageEn: 'OpenAI API key is not available'
        },
      });
    }

    const openai = new OpenAI({ apiKey });
    
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'أنت كاتب محتوى محترف. أرجع JSON فقط.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 2000, // Keep under 10k tokens total
      temperature: 0.7,
      response_format: { type: 'json_object' }
    });

    const responseText = completion.choices[0]?.message?.content || '{}';
    
    let generatedContent;
    try {
      generatedContent = JSON.parse(responseText);
    } catch (parseError) {
      logger.error('Failed to parse AI response:', parseError);
      return res.status(500).json({
        success: false,
        error: { code: 'PARSE_ERROR', message: 'فشل في تحليل رد الذكاء الاصطناعي' },
      });
    }

    // Add IDs to features
    if (generatedContent.features && Array.isArray(generatedContent.features)) {
      generatedContent.features = generatedContent.features.map((f, index) => ({
        ...f,
        id: `ai_${Date.now()}_${index}`
      }));
    }

    logger.info(`Successfully generated website content for company: ${req.user.companyId}`);

    res.json({
      success: true,
      data: {
        content: generatedContent,
        tokensUsed: completion.usage?.total_tokens || 0
      },
    });
  } catch (error) {
    logger.error('Error generating website content:', error);
    next(error);
  }
});

// ===========================================
// Public Chat Endpoint for Website Chatbot
// ===========================================

/**
 * POST /api/v1/ai/chat/public
 * Public chat endpoint for website embedded chatbot
 */
router.post('/chat/public', [
  body('companySlug').notEmpty().withMessage('Company slug is required'),
  body('message').notEmpty().withMessage('Message is required'),
  body('sessionId').optional().isString(),
], validate, async (req, res, next) => {
  try {
    const { prisma } = await import('../config/database.js');
    const { logger } = await import('../config/logger.js');
    
    const { companySlug, message, sessionId, channelType = 'WEB' } = req.body;
    
    logger.info(`Public chat request from ${companySlug}:`, { message: message.substring(0, 50), sessionId });
    
    // Find company by slug
    const company = await prisma.company.findUnique({
      where: { slug: companySlug },
    });

    if (!company) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Store not found' },
      });
    }

    if (!company.isActive) {
      return res.status(403).json({
        success: false,
        error: { code: 'INACTIVE', message: 'Store is not active' },
      });
    }

    // Check subscription or trial status
    const subscription = await prisma.subscription.findFirst({
      where: { 
        companyId: company.id,
        status: 'ACTIVE'
      }
    });

    // Also check if company is on trial (plan type TRIAL)
    const isOnTrial = company.plan === 'TRIAL' && company.trialEndDate && new Date(company.trialEndDate) > new Date();

    if (!subscription && !isOnTrial) {
      return res.status(403).json({
        success: false,
        error: { code: 'NO_SUBSCRIPTION', message: 'No active subscription' },
      });
    }

    // Generate AI response
    const result = await aiService.generateResponse({
      companyId: company.id,
      conversationId: sessionId || `web_${Date.now()}`,
      userIdentifier: sessionId || `web_visitor_${Date.now()}`,
      message,
      channelType,
    });

    res.json({
      success: true,
      data: {
        response: result.message,
        conversationId: result.conversationId,
      },
    });
  } catch (error) {
    const { logger } = await import('../config/logger.js');
    logger.error('Public chat error:', error);
    next(error);
  }
});

// ===========================================
// Support Chat Endpoint (for Dashboard)
// ===========================================

/**
 * POST /api/v1/ai/support-chat
 * Support chatbot for platform users
 */
router.post('/support-chat', authenticate, async (req, res, next) => {
  try {
    const { message, systemPrompt, userContext, conversationHistory } = req.body;

    if (!message) {
      return res.status(400).json({
        success: false,
        error: { code: 'MISSING_MESSAGE', message: 'Message is required' }
      });
    }

    // Use platform's OpenAI key for support chat
    const openaiKey = process.env.OPENAI_API_KEY;
    if (!openaiKey) {
      return res.status(500).json({
        success: false,
        error: { code: 'NO_API_KEY', message: 'Support chat is not configured' }
      });
    }

    // Import OpenAI dynamically
    const { default: OpenAI } = await import('openai');
    const openai = new OpenAI({ apiKey: openaiKey });

    // Build messages array
    const messages = [
      {
        role: 'system',
        content: `${systemPrompt}\n\n--- معلومات المستخدم الحالي ---\n${userContext}`
      }
    ];

    // Add conversation history
    if (conversationHistory && Array.isArray(conversationHistory)) {
      for (const msg of conversationHistory) {
        messages.push({
          role: msg.role,
          content: msg.content
        });
      }
    }

    // Add current message
    messages.push({
      role: 'user',
      content: message
    });

    // Generate response
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages,
      temperature: 0.7,
      max_tokens: 1024,
    });

    const response = completion.choices[0]?.message?.content || 'عذراً، لم أستطع الرد.';

    res.json({
      success: true,
      data: {
        response,
        tokensUsed: completion.usage?.total_tokens || 0
      }
    });
  } catch (error) {
    logger.error('Support chat error:', error);
    next(error);
  }
});

export default router;

