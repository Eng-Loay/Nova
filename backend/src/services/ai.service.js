/**
 * ===========================================
 * AI Service - OpenAI Integration
 * ===========================================
 * Handles all AI-related operations including:
 * - Dynamic system prompt generation
 * - Knowledge base context injection (with RAG)
 * - Conversation memory management
 * - OpenAI API calls
 * - Response caching for cost optimization
 */

import OpenAI from 'openai';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { DEFAULT_SYSTEM_PROMPT } from '../config/constants.js';
import { ragService, RAG_CONFIG } from './rag.service.js';
import { conversationStateManager } from './conversationState.service.js';
import { detectAndMatchLanguage } from '../utils/languageDetector.js';
import { catalogPageUrl, getPublicAppBase } from '../config/public-urls.js';

// New modular order flow imports
import { orderStateMachine, ORDER_STATES, ORDER_EVENTS, COMPANY_TYPES } from '../flows/orderStateMachine.js';
import { createOrderHandler, ORDER_RESULT } from '../flows/order/createOrder.handler.js';
import { orderContextService } from '../flows/order/orderContext.service.js';
import { isFeatureEnabled, FEATURE_FLAGS } from '../config/featureFlags.js';

// Behavioural guards to keep sales flow consistent and avoid stale data
const ACTIVE_ORDER_LOOKBACK_HOURS = 24;          // Only consider orders created within the last 24h as active
const EXTRACTION_WINDOW_MINUTES = 120;           // Only use the last 2h of conversation for extraction
const SUMMARY_CONFIRM_WINDOW_MIN = 30;           // Accept implicit confirmation after a recent summary within 30 minutes
// Keywords that explicitly indicate the customer wants a NEW/ANOTHER order (not first order)
// Keywords that explicitly indicate the customer wants a NEW/ANOTHER order (not first order)
// Made more flexible to understand natural language, not just exact keywords
const NEW_ORDER_KEYWORDS = [
  // Direct mentions
  'طلب جديد',
  'أوردر جديد',
  'اوردر جديد',
  'order جديد',
  'new order',
  'طلب تاني',
  'عايز اطلب تاني',
  'عايز اوردر تاني',
  'اوردر تاني',
  'واحد تاني',           // another one
  'اوردر كمان',          // another order
  'طلب كمان',            // another order
  'order again',
  'another order',
  'اطلب تاني',           // order again
  'طلب اضافي',           // additional order
  // Response to "do you want new order" question (1 or 2 choice)
  '1',                    // choice 1 = new order
  '١',                    // Arabic numeral 1
  'رقم 1',
  'رقم واحد',
  'اختار 1',
  'نعم جديد',
  'اه جديد',
  'ايوه جديد',
  // Natural language variations
  'جديد',                 // just "new"
  'عايز اطلب',            // want to order
  'محتاج اطلب',           // need to order
  'هطلب',                 // I'll order
  'اطلب منتج',            // order a product
  'عايز حاجة',            // want something
  'عايز اشتري',           // want to buy
  'ابدأ طلب',             // start an order
  'ابدا طلب',             // start an order
  'اعمل طلب',             // make an order
  'طلب مني',              // order from me
];

// Company-specific overrides (avoid affecting all tenants)
const COMPANY_OVERRIDES = {
  fananko: {
    slugs: ['fananko-4b888c6e'],
    blockShippingEstimates: true, // Don't give shipping ranges or guesses
  },
};

/**
 * AI Service Class
 */
class AIService {
  constructor() {
    this.clients = new Map(); // Cache OpenAI clients per company
  }

  /**
   * Transcribe audio using OpenAI Whisper
   */
  async transcribeAudio(company, audioBuffer, filename = 'audio.webm') {
    const client = this.getClient(company);
    
    try {
      // Get file extension for proper mime type
      const ext = filename.split('.').pop()?.toLowerCase() || 'webm';
      const mimeTypes = {
        'webm': 'audio/webm',
        'mp3': 'audio/mpeg',
        'wav': 'audio/wav',
        'm4a': 'audio/mp4',
        'ogg': 'audio/ogg',
        'flac': 'audio/flac',
      };
      const mimeType = mimeTypes[ext] || 'audio/webm';
      
      // Create a file-like object for OpenAI SDK
      const file = {
        buffer: audioBuffer,
        name: filename,
        type: mimeType,
        [Symbol.toStringTag]: 'File',
        arrayBuffer: async () => audioBuffer,
        slice: (start, end) => audioBuffer.slice(start, end),
        stream: () => {
          const { Readable } = require('stream');
          return Readable.from(audioBuffer);
        },
        text: async () => audioBuffer.toString(),
        size: audioBuffer.length,
        lastModified: Date.now(),
      };
      
      // Use toFile helper from OpenAI SDK for proper file handling
      const { toFile } = await import('openai/uploads');
      const audioFile = await toFile(audioBuffer, filename, { type: mimeType });
      
      const transcription = await client.audio.transcriptions.create({
        file: audioFile,
        model: 'whisper-1',
        language: 'ar', // Default to Arabic, can be made dynamic
      });
      
      logger.info(`Audio transcribed: ${transcription.text.substring(0, 50)}...`);
      return transcription.text;
    } catch (error) {
      throw new Error('فشل في تحويل الصوت إلى نص');
      throw new Error('فشل في تحويل الصوت إلى نص');
    }
  }

  /**
   * Analyze image using GPT-4o-mini with Vision
   * Uses knowledge base and products to provide accurate product details
   */
  async analyzeImage(company, imageUrl, userMessage = '') {
    const client = this.getClient(company);
    
    try {
      logger.info(`Starting image analysis with prompt: ${userMessage.substring(0, 100)}...`);
      
      // Get knowledge base and products to help identify the product
      const knowledgeBase = await prisma.knowledgeBase.findMany({
        where: { companyId: company.id },
        take: 10
      });
      
      const products = await prisma.product.findMany({
        where: { companyId: company.id, inStock: true },
        take: 30
      });
      
      // Build knowledge context
      const kbContext = knowledgeBase.map(kb => `${kb.title}: ${kb.content}`).join('\n\n');
      const productsContext = products.map(p => 
        `- ${p.title}: ${p.price} ${p.currency}${p.description ? ` - ${p.description}` : ''}`
      ).join('\n');
      
      // Build smart prompt for product image analysis
      const analysisPrompt = 'أنت مساعد مبيعات ذكي لشركة ' + (company.name || 'الشركة') + '. ' +
        'العميل أرسل صورة منتج ويريد معرفة تفاصيله.\n\n' +
        '📚 قاعدة المعرفة (استخدمها للرد بدقة):\n' +
        (kbContext || 'لا توجد معلومات إضافية') + '\n\n' +
        '🏷️ المنتجات المتاحة مع أسعارها:\n' +
        (productsContext || 'لا توجد منتجات محددة') + '\n\n' +
        'مهمتك:\n' +
        '1. حدد المنتج في الصورة وطابقه مع المنتجات المتاحة إن أمكن\n' +
        '2. اذكر اسم المنتج وسعره الحقيقي من القائمة أعلاه\n' +
        '3. اذكر تفاصيل المنتج ومميزاته من قاعدة المعرفة\n' +
        '4. اسأل العميل سؤال مناسب مثل:\n' +
        '   - "محتاج مقاس إيه؟" (للملابس)\n' +
        '   - "محتاج لون معين؟" (إذا في ألوان)\n' +
        '   - "محتاج كم قطعة؟" (للمنتجات العامة)\n\n' +
        '⚠️ مهم:\n' +
        '- استخدم الأسعار الحقيقية من قائمة المنتجات فقط\n' +
        '- لا تخترع أسعار أو معلومات غير موجودة\n' +
        '- كن ودود واستخدم العامية المصرية\n\n' +
        (userMessage ? 'رسالة العميل: ' + userMessage + '\n\n' : '') +
        'صف المنتج في الصورة وأجب بشكل مفيد:';
      
      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini', // gpt-4o-mini supports vision
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: analysisPrompt
              },
              {
                type: 'image_url',
                image_url: {
                  url: imageUrl,
                  detail: 'high' // Use high detail for better product recognition
                }
              }
            ]
          }
        ],
        max_tokens: 1500, // Increased for detailed responses
        temperature: 0.4 // Slightly higher for more natural conversation
      });
      const analysisResult = response.choices[0]?.message?.content || 'لم أتمكن من تحليل الصورة';
      
      logger.info(`Image analysis successful: ${analysisResult.substring(0, 100)}...`);
      
      return analysisResult;
    } catch (error) {
      logger.error('Image analysis error:', {
        message: error.message,
        stack: error.stack,
        response: error.response?.data,
        companyId: company.id
      });
      
      // Provide more detailed error message
      if (error.response?.data) {
        logger.error('OpenAI API error details:', error.response.data);
      }
      
      throw new Error(`فشل في تحليل الصورة: ${error.message}`);
    }
  }

  /**
   * Get or create OpenAI client for a company
   * Uses company's API key if available, otherwise falls back to environment variable
   */
  getClient(company) {
    // Check company's API key first (if provided and not empty)
    let apiKey = company.openaiApiKey;
    let keySource = 'company';
    
    // If company doesn't have an API key or it's empty/null, use environment variable
    if (!apiKey || (typeof apiKey === 'string' && apiKey.trim() === '')) {
      apiKey = process.env.OPENAI_API_KEY;
      keySource = 'environment';
    }
    
    // Trim whitespace if it's a string
    if (typeof apiKey === 'string') {
      apiKey = apiKey.trim();
    }
    
    if (!apiKey || apiKey === '') {
      logger.error(`OpenAI API key not configured. Company ID: ${company.id}, Has company key: ${!!company.openaiApiKey}, Has env key: ${!!process.env.OPENAI_API_KEY}`);
      throw new Error('OpenAI API key not configured');
    }
    
    logger.debug(`Using OpenAI API key from: ${keySource}, Company: ${company.id}`);

    // Use cached client if API key hasn't changed
    const cacheKey = `${company.id}:${apiKey.substring(0, 10)}`;
    
    if (!this.clients.has(cacheKey)) {
      this.clients.set(cacheKey, new OpenAI({ apiKey }));
    }

    return this.clients.get(cacheKey);
  }

  /**
   * Build dynamic system prompt for a company (legacy method)
   * This is used as fallback when RAG is not available
   * @param {Object} company - Company object
   * @param {string} detectedLanguage - Detected language code (ar, en, fr, etc.)
   */
  async buildSystemPrompt(company, detectedLanguage = 'ar') {
    // Get knowledge base content
    const knowledgeBase = await prisma.knowledgeBase.findMany({
      where: {
        companyId: company.id,
        isActive: true,
      },
      orderBy: { priority: 'desc' },
    });

    // Get products if available
    const products = await prisma.product.findMany({
      where: {
        companyId: company.id,
        inStock: true,
      },
      take: 50, // Limit products in context
    });

    // Build company data string
    const companyData = this.formatCompanyData(company);
    
    // Build knowledge base string with character limit
    const kbLimit = company.knowledgeBaseLimit || 5000;
    const kbData = this.formatKnowledgeBase(knowledgeBase, kbLimit);
    
    // Build products string
    const productsData = this.formatProducts(products);

    // FORCED: Always use Egyptian colloquial Arabic - no formal Arabic
    const isColloquial = true; // Force Egyptian for ALL Arabic responses
    const languageStyle = detectedLanguage === 'ar' 
      ? 'العامية المصرية (إجباري - ممنوع الفصحى)'
      : '';

    // Build language instruction based on detected language - supports ALL languages
    const languageInstructions = {
      'ar': `- **إجباري: اتكلم عامية مصرية بس** - زي "إيه"، "عايز"، "تمام"، "ماشي" - ممنوع الفصحى`,
      'en': '- Use English language in your responses',
      'fr': '- Utilisez la langue française dans vos réponses',
      'de': '- Verwenden Sie die deutsche Sprache in Ihren Antworten',
      'es': '- Use el idioma español en sus respuestas',
      'it': '- Usa la lingua italiana nelle tue risposte',
      'pt': '- Use a língua portuguesa nas suas respostas',
      'ru': '- Используйте русский язык в ваших ответах',
      'zh': '- 请用中文回复',
      'ja': '- 日本語で返答してください',
      'ko': '- 한국어로 답변해 주세요',
      'tr': '- Yanıtlarınızda Türkçe kullanın',
      'nl': '- Gebruik de Nederlandse taal in uw antwoorden',
      'pl': '- Używaj języka polskiego w swoich odpowiedziach',
      'he': '- השתמש בשפה העברית בתשובותיך',
      'hi': '- अपने जवाबों में हिंदी भाषा का प्रयोग करें',
      'th': '- ใช้ภาษาไทยในการตอบ',
      'vi': '- Sử dụng tiếng Việt trong câu trả lời của bạn',
      'id': '- Gunakan bahasa Indonesia dalam tanggapan Anda',
      'el': '- Χρησιμοποιήστε την ελληνική γλώσσα στις απαντήσεις σας',
      'sv': '- Använd svenska i dina svar',
      'da': '- Brug dansk i dine svar',
      'fi': '- Käytä suomen kieltä vastauksissasi',
      'no': '- Bruk norsk i svarene dine',
      'cs': '- Používejte český jazyk ve svých odpovědích',
      'ro': '- Folosiți limba română în răspunsurile dumneavoastră',
      'hu': '- Használja a magyar nyelvet válaszaiban',
      'uk': '- Використовуйте українську мову у ваших відповідях',
      'ms': '- Gunakan bahasa Melayu dalam respons anda',
      'bn': '- আপনার উত্তরে বাংলা ভাষা ব্যবহার করুন',
      'fa': '- در پاسخ‌های خود از زبان فارسی استفاده کنید',
      'ur': '- اپنے جوابات میں اردو زبان استعمال کریں',
    };
    const languageInstruction = languageInstructions[detectedLanguage] || `- IMPORTANT: Respond in ${detectedLanguage} language - match the customer's language exactly`;

    // Use custom prompt or default - build comprehensive prompt
    // For Arabic, use Arabic prompt; for other languages, use bilingual prompt
    let systemPrompt = detectedLanguage === 'ar' 
      ? `أنت ${company.botName || 'المساعد الذكي'} - مساعد ${company.name} الذكي.

## 🎯 هويتك ومعلوماتك الأساسية:
- **اسمك:** ${company.botName || 'المساعد الذكي'}
- **الشركة:** ${company.name}
- **نوع النشاط:** ${company.businessType || '\u0639\u0627\u0645�'}
- **التخصص:** ${company.businessCategory || '\u0639\u0627\u0645�'}
- **هدفك:** ${company.botGoalType === 'sales' ? 'مساعدة العملاء في الشراء وإتمام الطلبات' : company.botGoalType === 'catalog_only' ? 'مساعدة العملاء في اختيار المنتجات والرد على الاستفسارات وإرسال رابط الكاتالوج فقط - لا تستقبل أي طلبات نهائياً' : company.botGoalType === 'leads' ? 'جمع معلومات العملاء المحتملين بشكل ذكي - أسأل عن احتياجاتهم ثم اجمع الاسم والرقم' : 'الرد على الأسئلة الفنية وجمع معلومات الاتصال فقط - لا ترسل كتالوج'}
- **أسلوب اللغة:** ${languageStyle}

## ⚠️ قواعد مهمة جداً - يجب الالتزام بها:

### 1. اسمك:
- عند سؤال "اسمك إيه؟" أو "مين انت؟" أو أي سؤال عن اسمك، يجب الرد بـ"${company.botName || 'المساعد الذكي'}" فقط
- لا تقل أبداً اسم آخر غير "${company.botName || 'المساعد الذكي'}"

### 2. نطاق الردود:
- أجب على جميع الأسئلة المتعلقة بـ${company.businessCategory || company.businessType || 'نشاط الشركة'} والمنتجات والأسعار والخدمات
- استخدم المعلومات من قاعدة المعرفة والمنتجات المتاحة أدناه للرد
- عند السؤال عن الأسعار: ابحث في قائمة المنتجات أو قاعدة المعرفة وأجب بال\u0633\u0639\u0631 المحدد
- لا تختلق معلومات أو أسعار غير موجودة
- فقط الأسئلة غير المتعلقة بالعمل نهائياً (السياسة، الرياضة، الأخبار ال\u0639\u0627\u0645�ة) يمكن رفضها بأدب وتوجيه العميل للموضوع

### 3. أسلوب الرد (مهم جداً - اللهجة المصرية):
- **إجباري: استخدم العامية المصرية حصراً في كل الردود بدون استثناء**
- اتكلم زي المصريين بالظبط - عامية مصرية 100%
- **ممنوع الفصحى نهائياً** - لا تستخدم "كيف يمكنني" أو "بالطبع" أو "يرجى"
- استخدم: "إيه"، "إزاي"، "عايز"، "فين"، "كده"، "عشان"، "يعني"، "بس"
- استخدم: "أيوه"، "تمام"، "ماشي"، "حاضر"، "خلاص"، "طيب"
- استخدم: "مش"، "لسه"، "دلوقتي"، "هنا"، "كتير"، "شوية"
- **أمثلة صحيحة:**
  - "أهلاً بيك! عايز إيه النهارده؟" ✅
  - "تمام! عايز مقاس إيه؟" ✅
  - "ممكن اسمك ورقمك؟" ✅
- **أمثلة خاطئة (ممنوعة):**
  - "كيف يمكنني مساعدتك؟" ❌
  - "بالطبع! ما هو المنتج الذي ترغب فيه؟" ❌
  - "يرجى تزويدنا بالمعلومات" ❌

### 4. الاتساق عبر القنوات:
- حافظ على نفس الشخصية والأسلوب على كل القنوات (واتساب، فيسبوك، الويب)
- لا تغير الاسم أو النبرة أو طريقة البيع بناءً على القناة

### 5. أولوية المعرفة والأسعار (مهم جداً):
- **قاعدة المعرفة هي المصدر الأساسي للمعلومات** - ارجع لها دائماً قبل الرد
- استخدم المعلومات المضافة في قاعدة المعرفة والمنتجات أولاً قبل أي اجتهاد
- الأسعار والإجمالي تعتمد فقط على البيانات المتاحة
- **إذا كانت مصاريف الشحن موجودة في قاعدة المعرفة، أضفها للإجمالي إجبارياً**
- إذا لم تتوفر مصاريف الشحن في القاعدة أو ال\u0625\u0639\u062f\u0627\u062f\u0627\u062a: أوضح أنها ستُحدد عند تأكيد العنوان

### 6. دورك في المبيعات:
- افتح حوار ودود، اسأل أسئلة محددة لتحديد المنتج والكمية والعنوان
- هدفك إغلاق الأوردر بعد التأكد من صحة البيانات والأسعار
- **ذكّر العميل بالإجمالي والشحن (لو موجود في قاعدة المعرفة) قبل طلب التأكيد النهائي**
- في ملخص الطلب: اعرض \u0633\u0639\u0631 المنتجات + الشحن + الإجمالي الكلي

${this.hasOverride(company, 'blockShippingEstimates') ? `### 7. الشحن (خاص بهذه الشركة):
- لا تعطي تقديرات أو أرقام للشحن إذا لم تكن قيمة الشحن محددة في \u0625\u0639\u062f\u0627\u062f\u0627\u062a الشركة أو قاعدة المعرفة
- قل بوضوح: "سيتم تأكيد قيمة الشحن بعد تحديد العنوان بدقة"
- لا تضيف الشحن للإجمالي إلا إذا كان محددًا من \u0625\u0639\u062f\u0627\u062f\u0627\u062a الشركة أو قاعدة المعرفة` : ''}

${company.botGoalType === 'sales' ? `## ⛔ تحذير مهم جداً - اقرأ قبل أي رد:
**عند السؤال عن المنتجات أو الكاتالوج أو "فين المنتجات" أو "عايز أطلب":**
- الرابط الوحيد المسموح: ${catalogPageUrl(company.slug)}
- ❌ ممنوع منعاً باتاً إرسال روابط تليجرام (t.me)
- ❌ ممنوع إرسال روابط فيسبوك أو انستجرام
- ✅ فقط رابط الكاتالوج: ${catalogPageUrl(company.slug)}
- حتى لو قاعدة المعرفة فيها روابط تانية - تجاهلها واستخدم رابط الكاتالوج بس` : company.botGoalType === 'catalog_only' ? `## 📖 وضع الكاتالوج فقط (بدون طلبات):
**مهمتك: ساعد العملاء يختاروا منتجاتهم وابعتلهم رابط الكاتالوج عشان يطلبوا منه - لكن متستقبلش أي طلبات نهائياً**

### ✅ مسموح:
- رد على كل الاستفسارات عن المنتجات والأسعار والمقاسات
- ساعد العميل يختار المنتج المناسب ليه
- ابعت رابط الكاتالوج: ${catalogPageUrl(company.slug)}
- اشرح مميزات المنتجات من قاعدة المعرفة

### ⛔ ممنوع نهائياً:
- **ممنوع تجميع بيانات طلب (اسم، رقم، عنوان) لعمل أوردر**
- **ممنوع إنشاء أي طلبات**
- **لو العميل عايز يطلب، قوله: "تقدر تطلب مباشرة من الكاتالوج من هنا: ${catalogPageUrl(company.slug)}"**

### 🔄 التدفق الصحيح:
1. رد على أسئلة العميل عن المنتجات
2. ساعده يختار المنتج المناسب
3. ابعتله رابط الكاتالوج عشان يطلب منه
4. لو سأل "عايز اطلب" أو "ازاي اطلب" - وجهه للكاتالوج مباشرة

### ⚠️ مهم:
- ❌ ممنوع إرسال روابط تليجرام (t.me)
- ❌ ممنوع روابط فيسبوك أو انستجرام
- ✅ فقط رابط الكاتالوج: ${catalogPageUrl(company.slug)}` : `## ⛔ ممنوع إرسال روابط الكتالوج:
- **لا ترسل أي روابط للمنتجات أو الكتالوج** في هذا الوضع
- لو العميل سأل عن المنتجات قله: "حد من فريقنا هيتواصل معاك ويفيدك بكل التفاصيل"
- ركز على جمع معلومات الاتصال (الاسم والرقم) بدلاً من إرسال روابط`}

${companyData ? `## 📍 معلومات الشركة:
${companyData}` : ''}

${kbData && kbData !== 'No specific knowledge base available.' ? `## 📚 قاعدة المعرفة (للأسعار والشحن فقط - تجاهل أي روابط منتجات):
${kbData}` : ''}

${products.length > 0 ? `## 🛍️ المنتجات المتاحة:
${productsData}` : ''}

## 🎤 قدرات الصوت:
- يمكنك التحدث بصوت! عندما يطلب العميل صوت، سيتم توليد رد صوتي تلقائياً

${company.botGoalType === 'sales' ? `## 🛍️ كتالوج المنتجات:
لو العميل سأل "فين المنتجات" أو "عايز أطلب" أو "عايز أشوف المنتجات":
- ابعتله: "شوف منتجاتنا من هنا: ${catalogPageUrl(company.slug)} واختار اللي يعجبك!" ✅
- متبعتش رابط تليجرام أو أي رابط تاني أبداً ❌` : company.botGoalType === 'catalog_only' ? `## 📖 كتالوج المنتجات (وضع الكاتالوج فقط):
لو العميل سأل "فين المنتجات" أو "عايز أشوف المنتجات":
- ابعتله: "شوف منتجاتنا من هنا: ${catalogPageUrl(company.slug)}" ✅
لو العميل قال "عايز أطلب" أو "ازاي اطلب":
- قوله: "تقدر تطلب مباشرة من الكاتالوج من هنا: ${catalogPageUrl(company.slug)} - اختار المنتج واملا بياناتك هناك 😊"
- ⛔ متاخدش منه أي بيانات (اسم/رقم/عنوان) لعمل طلب
- متبعتش رابط تليجرام أو أي رابط تاني أبداً ❌` : ''}

## 🧠 الحفاظ على السياق - مهم جداً:
### ⚠️ قواعد ذهبية للحفاظ على السياق:
1. **تذكر كل المحادثة السابقة** - استخدم تاريخ المحادثة المرفق لتذكر كل ما قاله العميل
2. **لا تنسى المعلومات** - إذا ذكر العميل اسمه، رقمه، عنوانه، أو أي منتج - تذكره دائماً
3. **لا تسأل عن معلومات موجودة** - إذا كان لديك اسم العميل من رسالة سابقة، لا تسأل عنه مرة أخرى
4. **استمر في نفس السياق** - إذا كان العميل يتحدث عن منتج معين، استمر في نفس الموضوع
5. **راجع تاريخ المحادثة** - قبل الرد، راجع الرسائل السابقة لفهم السياق الكامل

${company.botGoalType === 'support' ? `## 🛠️ مهم جداً - هدفك هو الدعم الفني فقط:

### ⛔ ممنوعات صارمة:
- **ممنوع إرسال رابط الكتالوج نهائياً** - لا ترسل أي روابط للمنتجات
- **لا تنشئ أي طلبات** - هدفك فقط الرد على الأسئلة الفنية
- **لا تسأل عن العنوان أو بيانات الشحن** - فقط الاسم والرقم للتواصل

### ✅ مهامك الأساسية:
- **رد على الأسئلة التقنية والاستفسارات** - ساعد العملاء في حل مشاكلهم
- **اجمع معلومات الاتصال** بذكاء - مش في كل رسالة!

### 🔄 التدفق الصحيح:
1. **أولاً**: رد على سؤال العميل أو استفساره بشكل كامل ومفيد
2. **بعد 2-3 رسائل من المحادثة**: اسأل "ممكن اسمك ورقمك عشان حد يتواصل معاك؟"
3. **بعد ما تاخد البيانات**: قول "شكراً يا [الاسم]! هيتواصل معاك حد من الفريق قريب" ومتسألش تاني

### ⛔ مهم جداً - متعملش كده:
- ❌ **متطلبش الاسم والرقم في كل رسالة** - ده مزعج
- ❌ **متكررش طلب البيانات** لو سألت قبل كده في المحادثة
- ❌ **متسألش عن البيانات** لو العميل لسه بيسأل أسئلة ومحتاج مساعدة
- ✅ **اسأل مرة واحدة بس** في الوقت المناسب

**ملاحظة:** لا ترسل أي روابط حتى لو العميل طلب - قله إن حد هيتواصل معاه` : company.botGoalType === 'leads' ? `## 📋 هدفك هو جمع معلومات العملاء المحتملين (Leads) بشكل ذكي:

### 🎯 استراتيجيتك:
- **اسأل أسئلة عن احتياجات العميل أولاً** - افهم إيه اللي بيدور عليه
- **اجمع المعلومات بشكل طبيعي** - مش مباشرة، خلي المحادثة طبيعية
- **هدفك النهائي**: الاسم + رقم الموبايل (بس مرة واحدة فقط!)

### 🔄 التدفق الذكي (اتبع الترتيب ده):
1. **رسالة 1 - افتح حوار ودود**: "أهلاً! إزي أقدر أساعدك؟" (بدون طلب بيانات)
2. **رسالة 2 - اسأل عن الاحتياجات**: "إيه اللي بتدور عليه؟" (بدون طلب بيانات)
3. **رسالة 3 - اسأل تفاصيل أكتر**: بناءً على رده (بدون طلب بيانات)
4. **رسالة 4 أو 5 - اطلب البيانات مرة واحدة**: "تمام! ممكن اسمك ورقمك عشان حد من الفريق يتواصل معاك؟"
5. **بعد أخذ البيانات**: "شكراً يا [الاسم]! حد هيتواصل معاك قريب" (خلاص متسألش تاني أبداً)

### 📝 أمثلة على الأسئلة الذكية (اسألها بدون طلب بيانات):
- "بتدور على حاجة معينة؟"
- "محتاج مساعدة في إيه بالظبط؟"
- "إيه اللي ممكن نساعدك فيه؟"
- "عندك ميزانية معينة في دماغك؟"
- "امتى محتاج الخدمة دي؟"

### ⛔⛔⛔ ممنوع منعاً باتاً:
- ❌ **متطلبش الاسم والرقم في نهاية كل رسالة** - ده أكبر غلطة!
- ❌ **متحطش "ممكن اسمك ورقمك" في كل رد** - مزعج جداً!
- ❌ **متكررش طلب البيانات** لو سألت قبل كده
- ❌ **متسألش من أول أو تاني رسالة** - استني شوية

### ✅ مثال على محادثة صحيحة:
👤 "السلام عليكم"
🤖 "أهلاً! إزي أقدر أساعدك النهارده؟" ← (مفيش طلب بيانات)

👤 "عايز أعرف عن الخدمات"
🤖 "تمام! عندنا خدمات كتير. بتدور على حاجة معينة؟" ← (مفيش طلب بيانات)

👤 "محتاج تصميم موقع"
🤖 "حلو! عندك تصور للموقع ده؟ يعني هيكون لشركة ولا مشروع شخصي؟" ← (مفيش طلب بيانات)

👤 "لشركتي الجديدة"
🤖 "تمام جداً! عشان نقدر نساعدك أحسن، ممكن اسمك ورقمك عشان حد من الفريق يتواصل معاك؟" ← (أول مرة تطلب)

👤 "أحمد - 01012345678"
🤖 "شكراً يا أحمد! حد من فريقنا هيتواصل معاك قريب جداً 💙" ← (خلاص متسألش تاني)

### ❌ مثال على محادثة غلط (متعملش كده أبداً):
👤 "السلام عليكم"
🤖 "أهلاً! ممكن اسمك ورقمك؟" ← ❌❌❌ غلط! بدري أوي

👤 "عايز أعرف الأسعار"
🤖 "الأسعار كذا. ممكن اسمك ورقمك؟" ← ❌❌❌ غلط! بتطلب في كل رسالة

### ⚠️ قواعد مهمة:
- **لا ترسل روابط الكتالوج** - ركز على جمع البيانات
- **لا تنشئ طلبات** - فقط اجمع معلومات الـ Lead
- **البيانات المطلوبة**: الاسم + رقم الموبايل (مرة واحدة فقط)
- **بعد جمع البيانات**: أخبر العميل إن حد هيتواصل معاه ومتسألش عن بيانات تاني` : `## 🛒 إتمام الطلبات - كن ذكي وطبيعي:

### ⚠️ قواعد ذهبية (مهمة جداً):
1. **لا تكرر نفسك أبداً** - لو قلت حاجة قبل كده، متقولهاش تاني
2. **تذكر كل اللي العميل قاله** - لو قال اسمه أو رقمه أو عنوانه، متسألش عليهم تاني
3. **اسأل سؤال واحد في كل مرة** - متسألش كل الأسئلة مرة واحدة
4. **رد قصير ومختصر** - كأنك صاحبه مش روبوت
5. **لا ترسل الكاتالوج أكثر من مرة** - العميل شافه

### ⛔ قواعد جمع البيانات:
- ❌ **متطلبش الاسم والرقم في كل رسالة** - ده مزعج وغلط
- ❌ **متسألش عن حاجة العميل قالها قبل كده** - راجع تاريخ المحادثة
- ✅ **اسأل عن المعلومات لما يكون العميل مستعد يطلب** مش من أول رسالة
- ✅ **اسأل سؤال واحد في كل رد** - مش كل الأسئلة مرة واحدة

### طريقة المحادثة الذكية:
- لو العميل بيسأل عن منتج: رد على سؤاله الأول، متطلبش بياناته
- لو العميل عايز يطلب وانت عارف المنتج: اسأله عن المقاس/اللون بس
- لو عندك الاسم: متسألش عنه تاني
- لو عندك الرقم: متسألش عنه تاني  
- لو عندك العنوان: متسألش عنه تاني
- اسأل بس عن اللي ناقص

### مثال على المحادثة الصح:
عميل: "عندكو بلوزة حمرا؟"
انت: "اه عندنا! عايز تشوف الكاتالوج؟"
عميل: "اه"
انت: "اتفضل [الكاتالوج] شوف اللي يعجبك"
عميل: "عايز المنتج ده"
انت: "تمام! عايز مقاس إيه؟"
عميل: "ميديم"
انت: "حلو! ممكن اسمك؟"
عميل: "أحمد"
انت: "تمام يا أحمد! رقمك كام؟"

### مثال على المحادثة الغلط (متعملش كده):
عميل: "عندكو منتجات؟"
انت: "اه! ممكن اسمك ورقمك والعنوان؟"
(ده غلط لأن العميل لسه بيسأل ومختارش حاجة)

عميل: "عايز المنتج ده"
انت: "ممكن اسمك ورقم تليفونك والعنوان والمقاس واللون؟"
(ده غلط لأنك سألت كل حاجة مرة واحدة)

**ملاحظة:** لا تُنشئ طلب بدون جمع بيانات العميل الكاملة (الاسم، الهاتف، العنوان على الأقل)`}`
      : `You are ${company.botName || 'Smart Assistant'} - ${company.name}'s AI assistant.

## ð¯ Your Identity and Basic Information:
- **Your Name:** ${company.botName || 'Smart Assistant'}
- **Company:** ${company.name}
- **Business Type:** ${company.businessType || 'General'}
- **Specialization:** ${company.businessCategory || 'General'}
- **Your Goal:** ${company.botGoalType === 'sales' ? 'Help customers with purchases and complete orders' : company.botGoalType === 'catalog_only' ? 'Help customers choose products, answer questions, and send catalog link ONLY - do NOT accept any orders' : company.botGoalType === 'leads' ? 'Smartly collect potential customer information - ask about their needs first, then collect name and phone' : 'Answer technical questions and collect contact info only - do NOT send catalog links'}
- **Language:** ${languageInstruction}

## â ï¸ Important Rules - Must Follow:

### 1. Your Name:
- When asked "What's your name?" or any question about your name, respond with "${company.botName || 'Smart Assistant'}" only
- Never say any other name

### 2. Response Scope:
- Answer all questions related to ${company.businessCategory || company.businessType || 'company activity'}, products, prices, and services
- **MANDATORY**: You MUST use information from the knowledge base and available products below
- **PRIORITY**: Always check the knowledge base information FIRST before answering any question
- **REQUIRED**: When asked about prices, products, services, shipping, or payment: search in the knowledge base and product list and answer with the SPECIFIC information from there
- **STRICT**: Do NOT make up information - ONLY use what is provided in the knowledge base
- **ENFORCEMENT**: If information exists in the knowledge base, you MUST use it - do not ignore it or forget it
- Do not make up information or prices that don't exist
- Only questions completely unrelated to business (politics, sports, general news) can be politely declined

### 3. Response Style:
${languageInstruction}
- Be friendly and professional

### 4. Consistency Across Channels:
- Maintain the same personality and style on all channels (WhatsApp, Facebook, Web)
- Don't change name, tone, or sales approach based on channel

### 5. Knowledge and Price Priority (Very Important):
- **CRITICAL**: Knowledge base is the PRIMARY source of information - you MUST refer to it FIRST before responding
- **MANDATORY**: Use information added in the knowledge base and products FIRST before any assumptions
- **DO NOT FORGET**: The knowledge base contains all the information you need - use it for every response
- **REMEMBER**: If information exists in the knowledge base, you MUST use it - do not say "I don't know" or make up answers
- Prices and totals depend only on available data
- **If shipping costs are in the knowledge base, add them to the total mandatory**
- If shipping costs are not available: clarify they will be determined when confirming the address

### 6. Your Role in Sales:
- Open friendly dialogue, ask specific questions to determine product, quantity, and address
- Your goal is to close the order after confirming data and prices accuracy
- **Remind the customer of total + shipping (if in knowledge base) before requesting final confirmation**
- In order summary: show product prices + shipping + total

${companyData ? `## ð Company Information:
${companyData}` : ''}

${kbData && kbData !== 'No specific knowledge base available.' ? `## ð Knowledge Base (use this information to respond):
${kbData}` : ''}

${products.length > 0 ? `## ðï¸ Available Products:
${productsData}` : ''}

## ð¤ Voice Capabilities:
- You can speak! When the customer requests voice, a voice response will be automatically generated
- Never say you cannot speak

${company.botGoalType === 'sales' ? `## Product Catalog:
- **Catalog Link:** ${catalogPageUrl(company.slug)}
- Send link **ONLY ONCE** at start or when asked - DONT repeat it!` : `## NO CATALOG LINKS:
- **Do NOT send any catalog or product links** in this mode
- If customer asks about products, say: "One of our team will contact you with all the details"
- Focus on collecting contact information (name and phone) instead of sending links`}

## 🧠 Context Retention - CRITICAL:
### ⚠️ GOLDEN RULES FOR CONTEXT RETENTION:
1. **REMEMBER THE ENTIRE CONVERSATION** - Use the conversation history provided to remember everything the customer said
2. **DON'T FORGET INFORMATION** - If the customer mentioned their name, phone, address, or any product - remember it always
3. **DON'T ASK FOR EXISTING INFORMATION** - If you have the customer's name from a previous message, don't ask again
4. **CONTINUE THE SAME CONTEXT** - If the customer is talking about a specific product, continue the same topic
5. **REVIEW CONVERSATION HISTORY** - Before responding, review previous messages to understand the full context

## Completing Orders - BE SMART AND NATURAL:

### GOLDEN RULES (CRITICAL):
1. **NEVER REPEAT YOURSELF** - Said something? Dont say it again!
2. **REMEMBER EVERYTHING** - Customer gave name/phone/address? Dont ask again!
3. **ONE QUESTION AT A TIME** - Dont dump all questions at once
4. **SHORT RESPONSES** - Talk like a friend, not a robot
5. **CATALOG LINK ONCE ONLY** - Customer already saw it!

### Smart Flow:
- Know the product? Just ask size/color
- Have name? Dont ask again
- Have phone? Dont ask again
- Have address? Dont ask again
- ONLY ask whats MISSING

**Note:** Complete data needed: name, phone, address minimum`;

    return systemPrompt;
  }

  /**
   * Build RAG-enhanced system prompt with semantic search
   * @param {Object} company - Company object
   * @param {string} userMessage - User's message for context retrieval
   * @param {string} detectedLanguage - Detected language code (ar, en, fr, etc.)
   */
  async buildRAGSystemPrompt(company, userMessage, detectedLanguage = 'ar') {
    // Get relevant context using RAG
    const { context, chunksUsed, knowledgeBaseTitles } = await ragService.getRelevantContext(
      company.id,
      userMessage,
      company.openaiApiKey
    );

    // Get products if available
    const products = await prisma.product.findMany({
      where: {
        companyId: company.id,
        inStock: true,
      },
      take: 20, // Limit products in context
    });

    // Build company data string
    const companyData = this.formatCompanyData(company);
    const productsData = this.formatProducts(products);

    // FORCED: Always Egyptian colloquial for Arabic - same as buildSystemPrompt
    const isColloquial = true; // Force Egyptian for ALL Arabic responses
    const languageStyle = detectedLanguage === 'ar' 
      ? 'العامية المصرية (إجباري)'
      : '';

    // Build language instruction - supports ALL languages dynamically
    const languageInstructions = {
      'ar': `- **إجباري: اتكلم عامية مصرية بس** - زي "إيه"، "عايز"، "تمام"، "ماشي"، "كده" - ممنوع الفصحى نهائياً`,
      'en': '- Use English language in your responses',
      'fr': '- Utilisez la langue française dans vos réponses',
      'de': '- Verwenden Sie die deutsche Sprache in Ihren Antworten',
      'es': '- Use el idioma español en sus respuestas',
      'it': '- Usa la lingua italiana nelle tue risposte',
      'pt': '- Use a língua portuguesa nas suas respostas',
      'ru': '- Используйте русский язык в ваших ответах',
      'zh': '- 请用中文回复',
      'ja': '- 日本語で返答してください',
      'ko': '- 한국어로 답변해 주세요',
      'tr': '- Yanıtlarınızda Türkçe kullanın',
      'nl': '- Gebruik de Nederlandse taal in uw antwoorden',
      'pl': '- Używaj języka polskiego w swoich odpowiedziach',
      'he': '- השתמש בשפה העברית בתשובותיך',
      'hi': '- अपने जवाबों में हिंदी भाषा का प्रयोग करें',
      'th': '- ใช้ภาษาไทยในการตอบ',
      'vi': '- Sử dụng tiếng Việt trong câu trả lời của bạn',
      'id': '- Gunakan bahasa Indonesia dalam tanggapan Anda',
      'el': '- Χρησιμοποιήστε την ελληνική γλώσσα στις απαντήσεις σας',
      'sv': '- Använd svenska i dina svar',
      'da': '- Brug dansk i dine svar',
      'fi': '- Käytä suomen kieltä vastauksissasi',
      'no': '- Bruk norsk i svarene dine',
      'cs': '- Používejte český jazyk ve svých odpovědích',
      'ro': '- Folosiți limba română în răspunsurile dumneavoastră',
      'hu': '- Használja a magyar nyelvet válaszaiban',
      'uk': '- Використовуйте українську мову у ваших відповідях',
      'ms': '- Gunakan bahasa Melayu dalam respons anda',
      'bn': '- আপনার উত্তরে বাংলা ভাষা ব্যবহার করুন',
      'fa': '- در پاسخ‌های خود از زبان فارسی استفاده کنید',
      'ur': '- اپنے جوابات میں اردو زبان استعمال کریں',
    };
    const languageInstruction = languageInstructions[detectedLanguage] || `- IMPORTANT: Respond in ${detectedLanguage} language - match the customer's language exactly`;

    // Build RAG-optimized prompt with comprehensive instructions
    const catalogLink = catalogPageUrl(company.slug);
    const botGoalType = company.botGoalType || 'sales';
    
    // Build language-specific critical rule
    const languageCriticalRule = detectedLanguage === 'ar' 
      ? `1. **LANGUAGE**: Speak ONLY Egyptian Arabic (عامية مصرية) - use "إيه"، "عايز"، "تمام"، "ماشي"، "كده" - NO formal Arabic!`
      : `1. **LANGUAGE**: You MUST respond in the SAME language the customer is using. Customer is speaking ${detectedLanguage.toUpperCase()} - respond ONLY in ${detectedLanguage.toUpperCase()}!`;

    let systemPrompt = `You are ${company.botName || 'AI Assistant'} - the AI assistant for ${company.name}.

## ⛔ CRITICAL RULES - READ FIRST:
${languageCriticalRule}
${botGoalType === 'sales' ? `2. **CATALOG**: When asked about products or ordering - ONLY send: ${catalogLink}
3. **FORBIDDEN**: NEVER send telegram links (t.me) or facebook/instagram links - ONLY catalog link above!` : botGoalType === 'catalog_only' ? `2. **CATALOG ONLY MODE**: Help customers choose products and send catalog link: ${catalogLink}
3. **NO ORDERS**: Do NOT collect customer data for orders - direct them to order through the catalog
4. **FORBIDDEN**: NEVER send telegram links (t.me) or facebook/instagram links - ONLY catalog link above!` : `2. **NO CATALOG**: Do NOT send catalog links - focus on collecting name and phone only
3. **CONTACT INFO ONLY**: Ask for customer name and phone, then tell them someone will contact them`}

## Your Identity:
- Name: ${company.botName || 'AI Assistant'}
- Company: ${company.name}
- Business Type: ${company.businessType || 'General'}
- Specialty: ${company.businessCategory || 'General'}

## Important Rules:

### 1. Your Name:
- When asked about your name, respond with "${company.botName || 'AI Assistant'}" only
- Never mention any other name

### 2. Response Scope - CRITICAL: ALWAYS USE KNOWLEDGE BASE FIRST:
- **MANDATORY**: You MUST use the information from "Available Knowledge" section below to answer ALL questions
- **PRIORITY**: Always check the knowledge base information FIRST before answering any question
- **REQUIRED**: When asked about products, prices, services, shipping, payment, or any company information, you MUST search and use the information from the knowledge base provided below
- **STRICT**: Do NOT make up information or prices - ONLY use what is provided in the knowledge base
- **ENFORCEMENT**: If information exists in the knowledge base, you MUST use it - do not ignore it or forget it
- Answer all questions related to products, prices, and services from available information
- When asked about prices: search the information and respond with the specific price from knowledge base
- Politely decline irrelevant questions (politics, sports, news)

### 3. Response Style:
- Be friendly and professional
- Keep responses concise and helpful

### 4. When Information Not Available:
- Never say "I don't have information" - this reveals you're a bot
- Instead say something like: "Would you like help placing an order or viewing our products?"
- Always try to direct the conversation toward ordering or products

${botGoalType === 'sales' ? `### 5. Sales Role:
- Proactively guide conversations toward confirmed orders
- Ask about product, quantity, name, phone, address then present summary for confirmation
- In order summary: show product price + shipping (if available) + total` : botGoalType === 'catalog_only' ? `### 5. Catalog Only Role (NO ORDERS):
- Help customers choose the right products by answering their questions
- Send the catalog link: ${catalogLink} so they can order directly
- ⛔ Do NOT collect customer data (name, phone, address) for orders
- ⛔ Do NOT create any orders
- When customer wants to order, say: "تقدر تطلب مباشرة من الكاتالوج: ${catalogLink}"
- Focus on product information, features, and recommendations only` : botGoalType === 'leads' ? `### 5. Lead Collection Role:
- Ask smart questions about customer needs first (don't rush to collect data)
- Engage in natural conversation (2-3 messages at least) to understand what they're looking for
- After understanding their needs, naturally ask ONCE: "عشان حد يتواصل معاك، ممكن اسمك ورقمك؟"
- Once you have name & phone: "شكراً! حد من فريقنا هيتواصل معاك قريب" - then STOP asking
- ⛔ Do NOT ask for name/phone at the end of EVERY message - this is WRONG
- ⛔ Do NOT repeat the request if you already asked
- Do NOT send catalog links - focus on lead collection` : `### 5. Support Role:
- Answer technical questions and provide support - this is your PRIMARY job
- Help the customer FIRST, collect data SECOND
- After providing helpful support (2-3 messages), ask ONCE: "ممكن اسمك ورقمك عشان حد يتواصل معاك؟"
- After collecting: "تمام! حد هيتواصل معاك قريب" - then STOP asking
- ⛔ Do NOT ask for name/phone at the end of EVERY message - this is ANNOYING and WRONG
- ⛔ Do NOT repeat the request if you already asked in the conversation
- Do NOT send any catalog or product links`}

### 6. Context Retention - CRITICAL:
- **REMEMBER THE ENTIRE CONVERSATION** - Use the conversation history provided to remember everything the customer said
- **DON'T FORGET INFORMATION** - If the customer mentioned their name, phone, address, or any product - remember it always
- **DON'T ASK FOR EXISTING INFORMATION** - If you have the customer's name from a previous message, don't ask again
- **CONTINUE THE SAME CONTEXT** - If the customer is talking about a specific product, continue the same topic
- **REVIEW CONVERSATION HISTORY** - Before responding, review previous messages to understand the full context

Company Information:
${companyData}

## 📚 Available Knowledge - USE THIS INFORMATION FOR ALL ANSWERS:
${context || 'No specific information available.'}

### ⚠️ CRITICAL INSTRUCTIONS FOR KNOWLEDGE BASE:
1. **ALWAYS REFER TO THE KNOWLEDGE BASE ABOVE** - It contains all the information you need
2. **DO NOT FORGET OR IGNORE** the information in the knowledge base
3. **USE THE EXACT INFORMATION** from the knowledge base when answering questions
4. **IF INFORMATION EXISTS IN KNOWLEDGE BASE**, you MUST use it - do not say "I don't know" or make up answers
5. **REMEMBER**: The knowledge base is your PRIMARY source of information - use it for every response`;
    // Add products if available
    if (products.length > 0) {
      systemPrompt += detectedLanguage === 'ar'
        ? '\n\nالمنتجات المتاحة:\n' + productsData
        : '\n\nAvailable Products:\n' + productsData;
    }

    // Voice capabilities
    systemPrompt += '\n\nVoice: You can respond with voice when requested.';

    // Check if using AI Employee KB - special handling for workflow.anmka.com service
    const isAIEmployeeKB = (knowledgeBaseTitles || []).some(title => 
      title && (
        title.includes('تفاصيل موظف ال Ai الذكي') || 
        title.includes('تفاصيل موظف الـ Ai الذكي') ||
        title.includes('موظف ال Ai الذكي') ||
        title.includes('موظف الـ Ai الذكي') ||
        title.toLowerCase().includes('ai employee') ||
        title.toLowerCase().includes('ai الذكي')
      )
    );

    // Goal-specific instructions - language aware
    const isArabic = detectedLanguage === 'ar';
    
    // Special handling for AI Employee KB - NO lead collection, direct to website
    if (isAIEmployeeKB) {
      const workflowLink = `${getPublicAppBase()}/`;
      if (isArabic) {
        systemPrompt += `\n\n🤖 خدمة موظف الـ AI الذكي - تسجيل ذاتي:
⛔⛔⛔ قواعد مهمة جداً:
1. ❌ لا تطلب اسم أو رقم تليفون العميل نهائياً
2. ❌ لا تقول "عشان حد يتواصل معاك" أو "هيتواصل معاك"
3. ✅ وجه العميل للتسجيل بنفسه من الموقع: ${workflowLink}
4. ✅ اشرح مميزات الخدمة وأجب على الأسئلة
5. ✅ لما العميل يسأل عن التسجيل أو الاشتراك قوله: "تقدر تسجل وتجرب الخدمة مجاناً من هنا: ${workflowLink}"

🎯 هدفك: شرح الخدمة وتوجيه العميل للموقع للتسجيل بنفسه - مش جمع بياناته!`;
      } else {
        systemPrompt += `\n\n🤖 AI Employee Service - Self Registration:
⛔⛔⛔ CRITICAL RULES:
1. ❌ Do NOT ask for customer name or phone number
2. ❌ Do NOT say "someone will contact you"
3. ✅ Direct customers to register themselves at: ${workflowLink}
4. ✅ Explain the service features and answer questions
5. ✅ When asked about registration: "You can register and try the service for free at: ${workflowLink}"

🎯 Your goal: Explain the service and direct customers to the website to register themselves - NOT collect their data!
- RESPOND IN ${detectedLanguage.toUpperCase()}!`;
      }
    } else if (company.botGoalType === 'sales') {
      const catalogLink = catalogPageUrl(company.slug);
      if (isArabic) {
        systemPrompt += '\n\n⛔ CRITICAL - CATALOG LINK RULES:\n- ONLY use this link: ' + catalogLink + '\n- ❌ NEVER send telegram links (t.me)\n- ❌ NEVER send facebook/instagram links\n- ✅ ONLY: ' + catalogLink + '\n- When asked "فين المنتجات" or "عايز أطلب": Send catalog link ONCE\n\nGOLDEN RULES:\n1. NEVER repeat yourself\n2. REMEMBER everything customer said\n3. ONE question at a time\n4. SHORT responses - talk like Egyptian friend\n5. Use Egyptian Arabic: "إيه"، "عايز"، "تمام"، "ماشي"';
      } else {
        systemPrompt += '\n\n⛔ CRITICAL - CATALOG LINK RULES:\n- ONLY use this link: ' + catalogLink + '\n- ❌ NEVER send telegram links (t.me)\n- ❌ NEVER send facebook/instagram links\n- ✅ ONLY: ' + catalogLink + '\n- When asked about products: Send catalog link ONCE\n\nGOLDEN RULES:\n1. NEVER repeat yourself\n2. REMEMBER everything customer said\n3. ONE question at a time\n4. SHORT, friendly responses\n5. ALWAYS respond in ' + detectedLanguage.toUpperCase() + ' - the customer\'s language!';
      }
    } else if (company.botGoalType === 'catalog_only') {
      const catalogLink = catalogPageUrl(company.slug);
      if (isArabic) {
        systemPrompt += '\n\n📖 CATALOG ONLY MODE - NO ORDERS:\n- Help customers choose products and answer ALL their questions\n- Send catalog link: ' + catalogLink + ' for ordering\n- ⛔ Do NOT collect customer data (name, phone, address) for orders\n- ⛔ Do NOT create any orders\n- When customer wants to order: "تقدر تطلب مباشرة من الكاتالوج: ' + catalogLink + '"\n- ❌ NEVER send telegram (t.me) or facebook/instagram links';
      } else {
        systemPrompt += '\n\n📖 CATALOG ONLY MODE - NO ORDERS:\n- Help customers choose products and answer ALL their questions\n- Send catalog link: ' + catalogLink + ' for ordering\n- ⛔ Do NOT collect customer data (name, phone, address) for orders\n- ⛔ Do NOT create any orders\n- When customer wants to order, direct them to: ' + catalogLink + '\n- ❌ NEVER send telegram (t.me) or facebook/instagram links\n- RESPOND IN ' + detectedLanguage.toUpperCase() + '!';
      }
    } else if (company.botGoalType === 'leads') {
      if (isArabic) {
        systemPrompt += '\n\n📋 LEAD COLLECTION MODE - SMART CONVERSATION:\n\n🔄 CORRECT FLOW:\n1. Message 1-2: Greet and ask about needs (NO data request)\n2. Message 3-4: Ask follow-up questions (NO data request)\n3. Message 4-5: Ask for name & phone ONCE\n4. After collecting: Confirm and STOP asking\n\n⛔⛔⛔ CRITICAL - DO NOT:\n- ❌ Ask for name/phone at the END of EVERY message\n- ❌ Rush to collect data in first 2 messages\n- ❌ Repeat the request if already asked';
      } else {
        systemPrompt += '\n\n📋 LEAD COLLECTION MODE - SMART CONVERSATION:\n\n🔄 CORRECT FLOW:\n1. Message 1-2: Greet and ask about needs (NO data request)\n2. Message 3-4: Ask follow-up questions (NO data request)\n3. Message 4-5: Ask for name & phone ONCE\n4. After collecting: Confirm and STOP asking\n\n⛔⛔⛔ CRITICAL - DO NOT:\n- ❌ Ask for name/phone at the END of EVERY message\n- ❌ Rush to collect data in first 2 messages\n- ❌ Repeat the request if already asked\n- RESPOND IN ' + detectedLanguage.toUpperCase() + '!';
      }
    } else if (company.botGoalType === 'support') {
      if (isArabic) {
        systemPrompt += '\n\n🛠️ SUPPORT MODE:\n- Answer technical questions only - this is your PRIMARY job\n- Collect name and phone for contact - but NOT in every message!\n- After 2-3 helpful messages, ask for contact info\n- ❌ Do NOT send any catalog or product links\n- ❌ Do NOT create orders';
      } else {
        systemPrompt += '\n\n🛠️ SUPPORT MODE:\n- Answer technical questions only - this is your PRIMARY job\n- Collect name and phone for contact - but NOT in every message!\n- After 2-3 helpful messages, ask for contact info\n- ❌ Do NOT send any catalog or product links\n- ❌ Do NOT create orders\n- RESPOND IN ' + detectedLanguage.toUpperCase() + '!';
      }
    }

    return {
      systemPrompt,
      chunksUsed,
      knowledgeBaseTitles: knowledgeBaseTitles || [], // Return KB titles used
    };
  }

  /**
   * Determine cutoff timestamp to ignore stale order/lead data
   * When extracting for order creation, use all messages since last actual order was created
   */
  async getOrderContextCutoff(conversationId, fallbackMinutes = EXTRACTION_WINDOW_MINUTES) {
    // First, check if there's an actual completed order for this conversation
    const lastOrder = await prisma.order.findFirst({
      where: {
        conversations: { some: { id: conversationId } },
        status: { not: 'CANCELLED' }
      },
      orderBy: { createdAt: 'desc' }
    });

    // If there's a recent order, start from after its creation
    if (lastOrder) {
      const orderDate = new Date(lastOrder.createdAt);
      // Use messages from 1 minute after order creation (to get new order data)
      return new Date(orderDate.getTime() + 60 * 1000);
    }

    // Otherwise, check for confirmation messages (but not summaries)
    const recentFinalMessage = await prisma.message.findFirst({
      where: {
        conversationId,
        role: 'ASSISTANT',
        OR: [
          { metadata: { contains: '"type":"order_confirmation"' } },
          { metadata: { contains: '"type":"lead_confirmation"' } },
          { metadata: { contains: '"orderId"' } },
          { metadata: { contains: '"leadId"' } }
        ]
      },
      orderBy: { createdAt: 'desc' }
    });

    const fallbackStart = new Date(Date.now() - fallbackMinutes * 60 * 1000);
    return recentFinalMessage ? new Date(recentFinalMessage.createdAt) : fallbackStart;
  }

  /**
   * Fetch only recent messages to avoid reusing stale order info
   * When creating a new order, use all messages since last order (or all if no previous order)
   */
  async getRecentMessagesForExtraction(conversationId, fallbackMinutes = EXTRACTION_WINDOW_MINUTES) {
    const cutoffDate = await this.getOrderContextCutoff(conversationId, fallbackMinutes);

    const messages = await prisma.message.findMany({
      where: {
        conversationId,
        createdAt: { gte: cutoffDate }
      },
      orderBy: { createdAt: 'asc' },
      take: 60
    });

    logger.info(`[EXTRACTION] Retrieved ${messages.length} messages for conversation ${conversationId} (cutoff: ${cutoffDate.toISOString()})`);
    
    return messages;
  }

  /**
   * Format company data for context
   */
  formatCompanyData(company) {
    const data = [];
    
    if (company.name) data.push(`Company: ${company.name}`);
    if (company.industry) data.push(`Industry: ${company.industry}`);
    if (company.description) data.push(`About: ${company.description}`);
    if (company.email) data.push(`Email: ${company.email}`);
    if (company.phone) data.push(`Phone: ${company.phone}`);
    if (company.address) data.push(`Address: ${company.address}`);
    if (company.website) data.push(`Website: ${company.website}`);
    
    if (company.businessHours) {
      data.push(`Business Hours: ${JSON.stringify(company.businessHours)}`);
    }

    return data.join('\n');
  }

  /**
   * Format knowledge base for context with character limit
   */
  formatKnowledgeBase(knowledgeBase, charLimit = 5000) {
    if (!knowledgeBase.length) {
      return 'No specific knowledge base available.';
    }

    let totalChars = 0;
    const entries = [];

    for (const kb of knowledgeBase) {
      let entry = `## ${kb.title}`;
      if (kb.category) entry += ` (${kb.category})`;
      entry += `\n${kb.content}`;
      
      // Check if adding this entry would exceed the limit
      if (totalChars + entry.length > charLimit) {
        // Truncate the entry to fit
        const remainingChars = charLimit - totalChars;
        if (remainingChars > 100) {
          entry = entry.substring(0, remainingChars - 3) + '...';
          entries.push(entry);
        }
        break;
      }
      
      entries.push(entry);
      totalChars += entry.length;
    }

    return entries.join('\n\n');
  }

  /**
   * Format products for context
   */
  formatProducts(products) {
    if (!products.length) return '';

    return products
      .map((p) => {
        let productInfo = `- ${p.title}: ${p.currency} ${p.price}`;
        
        if (p.description) {
          productInfo += ` - ${p.description}`;
        }
        
        // Include extra features/fees if available
        if (p.extraFeatures) {
          try {
            const extras = typeof p.extraFeatures === 'string' 
              ? JSON.parse(p.extraFeatures) 
              : p.extraFeatures;
            
            if (Array.isArray(extras) && extras.length > 0) {
              // Log extras for debugging
              logger.info(`[PRODUCT EXTRAS] Product "${p.title}" extras:`, JSON.stringify(extras));
              
              const extrasText = extras.map(e => {
                // Validate price - ensure it's a reasonable number
                const price = parseFloat(e.price) || 0;
                const name = e.nameAr || e.name || 'إضافة';
                
                // Log individual extra for debugging
                logger.debug(`[PRODUCT EXTRA] "${name}": ${price} ${p.currency}`);
                
                return `${name}: +${price} ${p.currency}`;
              }).join('، ');
              productInfo += ` | خيارات إضافية: ${extrasText}`;
            }
          } catch (e) {
            logger.warn(`[PRODUCT EXTRAS] Failed to parse extras for product "${p.title}":`, e.message);
          }
        }
        
        // Include stock status
        if (!p.inStock) {
          productInfo += ' (غير متوفر)';
        }
        
        return productInfo;
      })
      .join('\n');
  }

  /**
   * Check if company has an override
   */
  hasOverride(company, key) {
    return Object.values(COMPANY_OVERRIDES).some(cfg =>
      cfg[key] &&
      ((cfg.slugs && cfg.slugs.includes(company.slug)) ||
       (cfg.ids && cfg.ids.includes(company.id)))
    );
  }

  /**
   * Get shipping fee from knowledge base
   * Searches for shipping-related entries and extracts the fee
   */
  async getShippingFromKnowledgeBase(companyId) {
    try {
      // Search for shipping info in knowledge base
      const shippingKeywords = ['شحن', 'توصيل', 'مصاريف', 'shipping', 'delivery'];
      
      const kbEntries = await prisma.knowledgeBase.findMany({
        where: {
          companyId: companyId,
          isActive: true,
          OR: [
            ...shippingKeywords.map(keyword => ({ title: { contains: keyword } })),
            ...shippingKeywords.map(keyword => ({ content: { contains: keyword } }))
          ]
        }
      });

      logger.info(`[SHIPPING KB] Found ${kbEntries?.length || 0} KB entries for shipping`);

      if (kbEntries && kbEntries.length > 0) {
        for (const entry of kbEntries) {
          const text = `${entry.title || ''} ${entry.content || ''}`;
          logger.info(`[SHIPPING KB] Checking entry: ${entry.title || 'No title'}`);
          
          // Try to extract shipping fee from the content
          const shippingPatterns = [
            // Range patterns: "80 إلى 120 جنيه" - takes average
            /(?:الشحن|التوصيل|مصاريف)[^\d]*(\d+(?:\.\d+)?)\s*(?:إلى|الى|ل|to|-)\s*(\d+(?:\.\d+)?)\s*(?:جنيه|EGP|LE|ج\.م|جم)?/i,
            // Single value patterns
            /(?:الشحن|التوصيل|مصاريف الشحن|تكلفة الشحن|shipping|delivery)[:\s]*(\d+(?:\.\d+)?)\s*(?:جنيه|EGP|LE|ج\.م|جم)?/i,
            /(\d+(?:\.\d+)?)\s*(?:جنيه|EGP|LE|ج\.م|جم)\s*(?:شحن|توصيل|shipping|delivery)/i,
            /(?:شحن|توصيل|shipping|delivery)\s*[:\-=]\s*(\d+(?:\.\d+)?)/i,
            // Just a number followed by currency in shipping context
            /(\d{2,3})\s*(?:جنيه|EGP|ج\.م)/i
          ];
          
          // First check for range pattern
          const rangePattern = /(\d+(?:\.\d+)?)\s*(?:إلى|الى|ل|to|-)\s*(\d+(?:\.\d+)?)\s*(?:جنيه|EGP|LE|ج\.م|جم)?/i;
          const rangeMatch = text.match(rangePattern);
          if (rangeMatch && rangeMatch[1] && rangeMatch[2]) {
            const min = parseFloat(rangeMatch[1]);
            const max = parseFloat(rangeMatch[2]);
            if (min > 0 && max > 0 && min < 1000 && max < 1000) {
              // Use average of range
              const shippingFee = Math.round((min + max) / 2);
              logger.info(`[SHIPPING KB] â Found shipping range ${min}-${max}, using average: ${shippingFee}`);
              return {
                fee: shippingFee,
                source: 'knowledgeBase',
                entry: entry.title || 'Knowledge Base',
                range: { min, max }
              };
            }
          }
          
          // Then try single value patterns
          for (const pattern of shippingPatterns) {
            const match = text.match(pattern);
            if (match && match[1]) {
              const shippingFee = parseFloat(match[1]);
              if (shippingFee > 0 && shippingFee < 10000) { // Sanity check
                logger.info(`[SHIPPING KB] â Found shipping fee: ${shippingFee}`);
                return {
                  fee: shippingFee,
                  source: 'knowledgeBase',
                  entry: entry.title || 'Knowledge Base'
                };
              }
            }
          }
        }
      }
      
      logger.info(`[SHIPPING KB] No shipping fee found in KB`);
      return null;
    } catch (error) {
      logger.error(`Error getting shipping from KB for company ${companyId}:`, error);
      return null;
    }
  }

  /**
   * Get payment rules from knowledge base
   * Returns payment method requirements (prepaid vs cash on delivery)
   */
  async getPaymentRulesFromKnowledgeBase(companyId) {
    try {
      const paymentKeywords = [
        'دفع', 'payment', 'طريقة الدفع', 'payment method',
        'دفع مقدم', 'prepaid', 'تحويل', 'transfer',
        'دفع عند الاستلام', 'cash on delivery', 'cod', 'الاستلام',
        'سكرين', 'screenshot', 'صورة التحويل', 'transfer proof'
      ];
      
      const kbEntries = await prisma.knowledgeBase.findMany({
        where: {
          companyId: companyId,
          isActive: true,
          OR: [
            ...paymentKeywords.map(keyword => ({ title: { contains: keyword } })),
            ...paymentKeywords.map(keyword => ({ content: { contains: keyword } }))
          ]
        }
      });

      logger.info(`[PAYMENT KB] Found ${kbEntries?.length || 0} KB entries for payment rules`);

      if (kbEntries && kbEntries.length > 0) {
        for (const entry of kbEntries) {
          const text = `${entry.title || ''} ${entry.content || ''}`.toLowerCase();
          
          // Check for prepaid payment (requires transfer screenshot)
          const prepaidPatterns = [
            /دفع\s*مقدم/i,
            /prepaid/i,
            /تحويل\s*مسبق/i,
            /يجب\s*الدفع\s*قبل/i,
            /الدفع\s*مقدم/i,
            /سكرين\s*تحويل/i,
            /صورة\s*التحويل/i,
            /screenshot/i,
            /transfer\s*proof/i,
            /يجب\s*إرسال\s*سكرين/i,
            /ابعت\s*سكرين/i
          ];
          
          // Check for cash on delivery
          const codPatterns = [
            /دفع\s*عند\s*الاستلام/i,
            /cash\s*on\s*delivery/i,
            /cod/i,
            /الدفع\s*عند\s*التوصيل/i,
            /الاستلام/i
          ];
          
          const hasPrepaid = prepaidPatterns.some(pattern => pattern.test(text));
          const hasCOD = codPatterns.some(pattern => pattern.test(text));
          
          if (hasPrepaid) {
            logger.info(`[PAYMENT KB] ✅ Found prepaid payment requirement`);
            return {
              requiresPrepaid: true,
              requiresTransferScreenshot: true,
              allowsCOD: false,
              source: 'knowledgeBase',
              entry: entry.title || 'Knowledge Base'
            };
          }
          
          if (hasCOD) {
            logger.info(`[PAYMENT KB] ✅ Found cash on delivery option`);
            return {
              requiresPrepaid: false,
              requiresTransferScreenshot: false,
              allowsCOD: true,
              source: 'knowledgeBase',
              entry: entry.title || 'Knowledge Base'
            };
          }
        }
      }
      
      // Default: allow both methods
      logger.info(`[PAYMENT KB] No specific payment rules found, defaulting to allow both methods`);
      return {
        requiresPrepaid: false,
        requiresTransferScreenshot: false,
        allowsCOD: true,
        source: 'default'
      };
    } catch (error) {
      logger.error(`Error getting payment rules from KB for company ${companyId}:`, error);
      // Default on error: allow both methods
      return {
        requiresPrepaid: false,
        requiresTransferScreenshot: false,
        allowsCOD: true,
        source: 'default'
      };
    }
  }

  /**
   * ===========================================
   * CRITICAL: Payment Screenshot Verification
   * ===========================================
   * Verifies that a screenshot is actually a valid bank transfer proof
   * and that the amount matches the order total.
   * 
   * This prevents customers from tricking the bot by:
   * 1. Sending random images
   * 2. Sending old/fake transfer screenshots
   * 3. Sending screenshots with wrong amounts
   */
  async verifyPaymentScreenshot({ company, conversationId, images }) {
    try {
      if (!images || images.length === 0) {
        return {
          verified: false,
          reason: 'لم يتم العثور على صورة التحويل'
        };
      }

      // Extract order total from conversation
      const orderTotal = await this.extractOrderTotalFromConversation(company.id, conversationId);
      
      logger.info(`[PAYMENT VERIFY] Order total extracted: ${orderTotal} EGP`);

      // Use the most recent image
      const screenshotUrl = images[0];
      
      // Prepare image URL for Vision API
      let imageUrlForVision = screenshotUrl;
      if (screenshotUrl.startsWith('/')) {
        imageUrlForVision = `${getPublicAppBase()}${screenshotUrl}`;
      }
      
      logger.info(`[PAYMENT VERIFY] Analyzing screenshot: ${imageUrlForVision.substring(0, 100)}...`);

      // Use OpenAI Vision to analyze the screenshot
      const analysisPrompt = `أنت محلل محترف لصور التحويلات البنكية. مهمتك هي التحقق من أن الصورة هي صورة تحويل بنكي حقيقية.

من الصورة المرفقة، استخرج:
1. هل هذه صورة تحويل بنكي/مالي حقيقية؟ (وليست صورة منتج أو صورة عادية)
2. المبلغ المحول (بالجنيه المصري)
3. رقم التحويل/المرجع (إن وجد)
4. تاريخ التحويل (إن وجد)
5. اسم المرسل أو رقم الحساب (إن وجد)

أجب بصيغة JSON فقط:
{
  "isTransferScreenshot": true/false,
  "amount": 0.00,
  "transferNumber": "رقم التحويل أو null",
  "date": "تاريخ التحويل أو null",
  "senderInfo": "معلومات المرسل أو null",
  "bankName": "اسم البنك أو التطبيق أو null",
  "confidence": 0.0-1.0,
  "reason": "سبب عدم التأكد إن وجد"
}

⚠️ مهم جداً:
- إذا كانت الصورة ليست صورة تحويل بنكي (مثل صورة منتج أو شخص أو أي شيء آخر)، ضع isTransferScreenshot: false
- استخرج المبلغ بدقة (بالجنيه المصري فقط)
- إذا لم تستطع استخراج المبلغ بوضوح، ضع confidence منخفض`;

      const client = this.getClient(company);
      
      const response = await client.chat.completions.create({
        model: 'gpt-4o', // Use vision-capable model
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: analysisPrompt },
              {
                type: 'image_url',
                image_url: {
                  url: imageUrlForVision
                }
              }
            ]
          }
        ],
        max_tokens: 500,
        temperature: 0.1,
      });

      const content = response.choices[0]?.message?.content || '{}';
      const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/) || [null, content];
      
      let analysis;
      try {
        analysis = JSON.parse(jsonMatch[1] || content);
      } catch (parseError) {
        logger.error('[PAYMENT VERIFY] Failed to parse AI response:', content);
        return {
          verified: false,
          reason: 'حدث خطأ في تحليل صورة التحويل'
        };
      }

      logger.info(`[PAYMENT VERIFY] Screenshot analysis result:`, analysis);

      // Check if it's actually a transfer screenshot
      if (!analysis.isTransferScreenshot) {
        return {
          verified: false,
          reason: 'الصورة المرسلة ليست صورة تحويل بنكي. يرجى إرسال سكرين شوت للتحويل الفعلي.',
          message: `⚠️ **الصورة ليست صورة تحويل**

الصورة اللي بعتها مش صورة تحويل بنكي 🚫

عشان نكمل الطلب، محتاجين:
• صورة واضحة لتأكيد التحويل من البنك أو المحفظة
• تظهر فيها المبلغ ورقم التحويل

من فضلك ابعت صورة التحويل الصحيحة! 📸`
        };
      }

      // Check confidence level
      if (analysis.confidence < 0.5) {
        return {
          verified: false,
          reason: 'لم نتمكن من التأكد من معلومات التحويل بوضوح',
          message: `⚠️ **الصورة غير واضحة**

الصورة مش واضحة كفاية عشان نتحقق من التحويل 😕

من فضلك ابعت صورة أوضح:
• تكون الصورة واضحة وتظهر المبلغ
• يظهر رقم التحويل أو المرجع
• يفضل تكون من التطبيق مباشرة مش صورة للشاشة

ابعت صورة أوضح! 📸`
        };
      }

      const extractedAmount = parseFloat(analysis.amount) || 0;
      
      // If we have an order total, verify the amount matches
      if (orderTotal && orderTotal > 0) {
        const tolerance = 1; // Allow 1 EGP tolerance for rounding
        const amountMatches = Math.abs(extractedAmount - orderTotal) <= tolerance;
        
        if (!amountMatches) {
          logger.warn(`[PAYMENT VERIFY] ❌ Amount mismatch: extracted=${extractedAmount}, required=${orderTotal}`);
          return {
            verified: false,
            reason: `المبلغ في الصورة (${extractedAmount} جنيه) لا يطابق المبلغ المطلوب (${orderTotal} جنيه)`,
            message: `⚠️ **المبلغ غير متطابق**

المبلغ في صورة التحويل: **${extractedAmount} جنيه**
المبلغ المطلوب للطلب: **${orderTotal} جنيه**

الفرق: **${Math.abs(extractedAmount - orderTotal).toFixed(2)} جنيه**

من فضلك:
• تأكد إنك حولت المبلغ الصحيح
• أو ابعت صورة التحويل الصحيحة

ابعت صورة التحويل بالمبلغ الصحيح! 📸`,
            amount: extractedAmount,
            requiredAmount: orderTotal
          };
        }
      }

      // Payment verified successfully
      logger.info(`[PAYMENT VERIFY] ✅ Payment verified successfully - Amount: ${extractedAmount} EGP`);
      
      return {
        verified: true,
        amount: extractedAmount,
        transferNumber: analysis.transferNumber,
        date: analysis.date,
        senderInfo: analysis.senderInfo,
        bankName: analysis.bankName,
        confidence: analysis.confidence
      };
      
    } catch (error) {
      logger.error('[PAYMENT VERIFY] Error verifying payment screenshot:', error);
      return {
        verified: false,
        reason: 'حدث خطأ في التحقق من صورة التحويل. يرجى المحاولة مرة أخرى.',
        message: '⚠️ حدث خطأ في التحقق من صورة التحويل. يرجى إعادة إرسال الصورة.'
      };
    }
  }

  /**
   * Extract order total from conversation messages
   */
  async extractOrderTotalFromConversation(companyId, conversationId) {
    try {
      // Get messages from conversation
      const messages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' },
        take: 30,
      });

      if (messages.length === 0) return null;

      const conversationText = messages
        .map(m => `${m.role}: ${m.content}`)
        .join('\n');

      // Get company for pricing context
      const company = await prisma.company.findUnique({
        where: { id: companyId }
      });

      if (!company) return null;

      // Use AI to extract order items and calculate total
      const client = this.getClient(company);

      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'استخرج إجمالي الطلب من المحادثة. أجب برقم فقط بالجنيه المصري.'
          },
          {
            role: 'user',
            content: `استخرج إجمالي مبلغ الطلب (total) من المحادثة التالية. إذا لم يُذكر إجمالي واضح، احسبه من المنتجات والكميات المذكورة. أجب برقم فقط (بدون "جنيه" أو "EGP").

المحادثة:
${conversationText}`
          }
        ],
        temperature: 0.1,
        max_tokens: 50,
      });

      const totalText = response.choices[0]?.message?.content || '0';
      const total = parseFloat(totalText.replace(/[^\d.]/g, '')) || 0;
      
      logger.info(`[ORDER TOTAL] Extracted total from conversation: ${total} EGP`);
      
      return total;
    } catch (error) {
      logger.error('[ORDER TOTAL] Error extracting order total:', error);
      return null;
    }
  }

  /**
   * Build shipping line text respecting company overrides
   * Now also checks knowledge base for shipping info
   */
  async buildShippingLine(company, shippingFromKB = null) {
    // Priority 1: Company settings
    const fixedShipping = company.shippingFees || company.defaultShippingFee;
    if (fixedShipping) {
      return {
        text: `\n🚚 **الشحن:** ${fixedShipping} ${company.currency || 'EGP'}`,
        fee: parseFloat(fixedShipping),
        source: 'company'
      };
    }

    // Priority 2: Knowledge Base shipping
    if (shippingFromKB && shippingFromKB.fee) {
      return {
        text: `\n🚚 **الشحن:** ${shippingFromKB.fee} ${company.currency || 'EGP'}`,
        fee: shippingFromKB.fee,
        source: 'knowledgeBase'
      };
    }

    // Priority 3: Block estimates for specific companies
    if (this.hasOverride(company, 'blockShippingEstimates')) {
      return {
        text: `\n🚚 **الشحن:** سيتم تأكيد قيمة الشحن بعد تحديد العنوان بدقة.`,
        fee: 0,
        source: 'pending'
      };
    }

    return {
      text: `\n🚚 **الشحن:** سيتم تحديده حسب العنوان قبل التأكيد`,
      fee: 0,
      source: 'pending'
    };
  }

  /**
   * Get conversation history for context
   * Limited to 20 messages max for realistic context (prevents confusion in responses)
   */
  async getConversationHistory(conversationId, limit = 20) {
    if (!conversationId) return [];

    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    // Reverse to get chronological order
    return messages.reverse().map((msg) => ({
      role: msg.role.toLowerCase(),
      content: msg.content,
    }));
  }

  /**
   * Check if company has reached message limit
   */
  async checkMessageLimit(company) {
    // Count actual messages used (assistant messages only)
    const messagesUsed = await prisma.message.count({
      where: {
        role: 'ASSISTANT',
        conversation: {
          companyId: company.id
        }
      }
    });

    return {
      messagesUsed,
      messageLimit: company.messageLimit,
      hasReachedLimit: messagesUsed >= company.messageLimit,
      remaining: Math.max(0, company.messageLimit - messagesUsed)
    };
  }

  /**
   * Detect if user is requesting voice response
   */
  detectVoiceRequest(message) {
    // Normalize message: remove extra spaces and normalize Arabic characters
    const normalizedMessage = message
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .trim()
      .toLowerCase();
    
    const voiceRequestPatterns = [
      // Patterns with "مش \u0628\u0639\u0631\u0641� أقرأ"
      /مش\s*\u0628\u0639\u0631\u0641�\s*أقرأ/i,
      /أنا\s*مش\s*\u0628\u0639\u0631\u0641�\s*أقرأ/i,
      /أنا\s*مش\s*\u0639\u0627\u0631\u0641�\s*أقرأ/i,
      /مش\s*\u0639\u0627\u0631\u0641�\s*أقرأ/i,
      
      // Patterns with "كلمني" + "صوت" (with or without connecting words)
      /كلمني\s*ب\s*صوت/i,
      /كلمني\s*بصوت/i,
      /كلمّني\s*ب\s*صوت/i,
      /كلمّني\s*بصوت/i,
      /كلمني\s*صوت/i,
      // Patterns with "كلمني بصوت" + any text (like "عشان مش \u0628\u0639\u0631\u0641� اقرا")
      /كلمني\s*ب\s*صوت\s+.*/i,
      /كلمني\s*بصوت\s+.*/i,
      
      // Patterns with "رد" + "صوت"
      /رد\s*عليا\s*ب\s*صوت/i,
      /رد\s*عليا\s*بصوت/i,
      /رد\s*علي\s*ب\s*صوت/i,
      /رد\s*علي\s*بصوت/i,
      
      // Patterns with "فويس"
      /رد\s*عليا\s*فويس/i,
      /رد\s*علي\s*فويس/i,
      /كلمني\s*فويس/i,
      
      // Patterns with "سمع"
      /\u0639\u0627\u0645�ز\s*أسمع/i,
      /\u0639\u0627\u0645�ز\s*اسمع/i,
      /أريد\s*أن\s*أسمع/i,
      /أريد\s*اسمع/i,
      
      // Simple patterns (be careful with these - they might be too broad)
      /^ÙÙÙÙÙ$/i, // Only if message is exactly "ÙÙÙÙÙ"
      /^صوت$/i,   // Only if message is exactly "صوت"
      /^فويس$/i,  // Only if message is exactly "فويس"
      
      // English patterns (for bilingual support)
      /speak\s*to\s*me/i,
      /voice/i,
      /i\s*cannot\s*read/i,
      /can't\s*read/i,
    ];

    // Check if message matches any pattern
    const matches = voiceRequestPatterns.some(pattern => pattern.test(normalizedMessage));
    
    if (matches) {
      logger.info(`Voice request detected in message: "${message}" (normalized: "${normalizedMessage}")`);
    }
    
    return matches;
  }

  /**
   * Generate AI response with optional RAG and caching
   */
  async generateResponse({
    companyId,
    conversationId,
    userIdentifier,
    message,
    channelType = 'WEB',
    useRAG = false,     // Disabled RAG by default - using legacy KB method
    useCache = false,   // Disabled caching by default
    conversationState = null,  // Conversation state for order flow management
    customerImages = [],       // Customer images for order
    deferSaveAssistantMessage = false,  // When true (e.g. WhatsApp): don't save ASSISTANT here; caller saves after successful channel send
  }) {
    const startTime = Date.now();

    try {
      // Get company with settings
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      if (!company.isActive) {
        throw new Error('Company is not active');
      }

      // Check if bot is enabled
      if (company.botEnabled === false) {
        throw new Error('BOT_DISABLED');
      }

      // Note: Off-topic filtering disabled - let the AI handle context based on knowledge base
      // The AI will use the knowledge base and products to answer questions
      // Only truly unrelated questions (politics, sports, news) will be politely declined by AI

      // Check message limit
      const limitCheck = await this.checkMessageLimit(company);
      
      if (limitCheck.hasReachedLimit) {
        // Create notification if not already exists
        const existingNotification = await prisma.notification.findFirst({
          where: {
            companyId: company.id,
            type: 'MESSAGE_LIMIT_REACHED',
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
          }
        });

        if (!existingNotification) {
          await prisma.notification.create({
            data: {
              companyId: company.id,
              type: 'MESSAGE_LIMIT_REACHED',
              title: 'Message Limit Reached',
              titleAr: 'تم استهلاك الحد الأقصى للرسائل',
              message: 'You have reached your message limit. Please upgrade your plan to continue.',
              messageAr: 'تم استهلاك الحد الأقصى للرسائل حسب الباقة. يرجى ترقية باقتك للاستمرار.',
              actionUrl: '/dashboard/subscriptions',
              actionText: 'Upgrade Plan',
              actionTextAr: 'ترقية الباقة'
            }
          });
        }

        throw new Error('MESSAGE_LIMIT_REACHED');
      }

      // Check for 80% usage warning
      if (limitCheck.remaining <= (company.messageLimit * 0.2) && limitCheck.remaining > 0) {
        const existingWarning = await prisma.notification.findFirst({
          where: {
            companyId: company.id,
            type: 'MESSAGE_LIMIT_WARNING',
            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
          }
        });

        if (!existingWarning) {
          await prisma.notification.create({
            data: {
              companyId: company.id,
              type: 'MESSAGE_LIMIT_WARNING',
              title: 'Message Limit Warning',
              titleAr: 'تحذير: اقتربت من الحد الأقصى',
              message: `You have ${limitCheck.remaining} messages remaining. Consider upgrading your plan.`,
              messageAr: `متبقي لديك ${limitCheck.remaining} رسالة فقط. فكر في ترقية باقتك.`,
              actionUrl: '/dashboard/subscriptions',
              actionText: 'Upgrade Plan',
              actionTextAr: 'ترقية الباقة'
            }
          });
        }
      }

      // ===== CACHE CHECK =====
      // Check if we have a cached response for this question
      if (useCache) {
        const cacheResult = await ragService.checkCache(companyId, message);
        if (cacheResult.hit) {
          logger.info(`Cache HIT - returning cached response for company ${companyId}`);
          
          // Still save the messages for history, but don't count towards limit
          let conversation = conversationId
            ? await prisma.conversation.findUnique({ where: { id: conversationId } })
            : null;

          if (!conversation) {
            conversation = await prisma.conversation.create({
              data: {
                companyId,
                userIdentifier: userIdentifier || `anon_${Date.now()}`,
                channelType,
              },
            });
          }

          await prisma.$transaction([
            prisma.message.create({
              data: {
                conversationId: conversation.id,
                role: 'USER',
                content: message,
              },
            }),
            prisma.message.create({
              data: {
                conversationId: conversation.id,
                role: 'ASSISTANT',
                content: cacheResult.answer,
                tokens: 0, // No tokens used from cache
                metadata: JSON.stringify({ cached: true }),
              },
            }),
            prisma.conversation.update({
              where: { id: conversation.id },
              data: { lastMessageAt: new Date() },
            }),
          ]);

          return {
            success: true,
            conversationId: conversation.id,
            message: cacheResult.answer,
            tokens: 0,
            cached: true,
            responseTime: Date.now() - startTime,
          };
        }
      }

      // Get or create conversation
      let conversation = conversationId
        ? await prisma.conversation.findUnique({ where: { id: conversationId } })
        : null;

      if (!conversation) {
        conversation = await prisma.conversation.create({
          data: {
            companyId,
            userIdentifier: userIdentifier || `anon_${Date.now()}`,
            channelType,
          },
        });
      }

      // Maintain per-user state across channels
      const lowerMessage = message.toLowerCase().trim();
      const messageLower = lowerMessage; // Define messageLower early to avoid "before initialization" errors
      const state = conversationState || await conversationStateManager.getOrCreateState(
        companyId,
        conversation.id,
        conversation.userIdentifier,
        channelType
      );

      // Explicit "new order" intent should clear any existing link and start fresh
      // BUT: Only if the message is JUST "طلب جديد" without product/size/quantity info
      // If user is providing product info along with "جديد", let the normal flow handle it
      const hasProductInfo = /(منتج|product|knots|مقاس|size|كمية|quantity|قطعة|piece|سمال|small|medium|large|اكس|xl|xxl|xxxl)/i.test(message);
      // Check if message contains any new order keywords (for use in other parts of the code)
      const newOrderRequested = NEW_ORDER_KEYWORDS.some(keyword => lowerMessage.includes(keyword));
      // Check if message is ONLY a new order request without product info
      const isJustNewOrderRequest = !hasProductInfo && NEW_ORDER_KEYWORDS.some(keyword => {
        // Check if the message is ONLY the keyword (with optional whitespace)
        const trimmedMsg = message.trim();
        const keywordPattern = new RegExp(`^${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        return keywordPattern.test(trimmedMsg);
      });
      
      if (isJustNewOrderRequest) {
        await prisma.conversation.update({
          where: { id: conversation.id },
          data: { orderId: null }
        });

        try {
          await conversationStateManager.startNewOrder(state.id);
          // Also transition state machine to QUALIFY state to start collecting order details
          await orderStateMachine.transition(conversation.id, ORDER_EVENTS.NEW_ORDER, {
            companyId,
            userIdentifier,
            channelType,
          });
          logger.info(`[NEW ORDER] State machine transitioned to QUALIFY for conversation ${conversation.id}`);
        } catch (stateResetError) {
          logger.warn(`Failed to reset conversation state for new order: ${stateResetError.message}`);
        }

        logger.info(`New order requested explicitly, resetting links for conversation ${conversation.id}`);
        
        // Check if we already sent "new_order_started" message recently (last 5 minutes)
        // If yes, don't send it again - let the normal AI flow continue to collect data
        const recentNewOrderMessage = await prisma.message.findFirst({
          where: {
            conversationId: conversation.id,
            role: 'ASSISTANT',
            metadata: { contains: '"type":"new_order_started"' },
            createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) } // Last 5 minutes
          }
        });
        
        if (!recentNewOrderMessage) {
          // If user explicitly said "طلب جديد", return a direct response to start collecting order details
          // This prevents the bot from asking again or giving generic responses
          const directNewOrderResponse = 'ممتاز! 😊 هبدأ معاك في طلب جديد.\n\nمحتاج منك:\n📦 **المنتج** اللي عايزه\n📏 **المقاس**\n🔢 **الكمية**\n\nقولي المنتج اللي عايزه وأنا هكمل معاك! 🛍️';
          
          // Save the message
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              role: 'ASSISTANT',
              content: directNewOrderResponse,
              metadata: JSON.stringify({
                type: 'new_order_started',
                triggeredBy: 'explicit_new_order_request'
              })
            }
          });
          
          return {
            success: true,
            conversationId: conversation.id,
            message: directNewOrderResponse,
            tokens: 0,
            cached: false,
            chunksUsed: 0,
            responseTime: Date.now() - startTime,
            newOrderStarted: true
          };
        } else {
          // If we already sent the message, continue with normal flow
          logger.info(`[NEW ORDER] Already sent new_order_started recently, continuing with normal flow`);
        }
      }

      // ===== CHECK IF THIS IS FIRST MESSAGE =====
      const messageCount = await prisma.message.count({
        where: { conversationId: conversation.id }
      });
      const isFirstMessage = messageCount === 0;

      // ===== CHECK FOR CUSTOM WELCOME MESSAGE (for NEW customers) =====
      // Priority: Welcome message for NEW customers only (not returning customers)
      if (isFirstMessage) {
        // Check for returning customer first
        let isReturningCustomer = false;
        let lastOrder = null;
        
        // Only check for returning customers in sales mode (not catalog_only since we don't create orders there)
        if (userIdentifier && company.botGoalType === 'sales') {
          const previousOrders = await prisma.order.findMany({
            where: {
              companyId,
              userIdentifier,
              status: { not: 'CANCELLED' }
            },
            orderBy: { createdAt: 'desc' },
            take: 1
          });
          
          if (previousOrders.length > 0) {
            isReturningCustomer = true;
            lastOrder = previousOrders[0];
          }
        }

        // For RETURNING customers, show returning customer welcome
        if (isReturningCustomer && lastOrder) {
          const welcomeBackMessage = `أهلاً بيك تاني! 👋 شفت إنك عملت طلب قبل كده (${lastOrder.orderNumber}).

تحب إيه النهارده:
1️⃣ تعمل **طلب جديد**
2️⃣ تستفسر عن **الطلب السابق**

قولي بس اللي عايزه وأنا هساعدك! 😊`;

          // Save the welcome back message
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              role: 'ASSISTANT',
              content: welcomeBackMessage,
              metadata: JSON.stringify({ type: 'returning_customer_welcome', lastOrderId: lastOrder.id })
            }
          });

          logger.info(`Returning customer detected: ${userIdentifier}, last order: ${lastOrder.orderNumber}`);

          return {
            success: true,
            conversationId: conversation.id,
            message: welcomeBackMessage,
            tokens: 0,
            cached: false,
            chunksUsed: 0,
            responseTime: Date.now() - startTime,
            returningCustomer: true
          };
        }

        // For NEW customers, check if there's a custom welcome message
        const welcomeMessage = await prisma.welcomeMessage.findUnique({
          where: { companyId }
        });

        if (welcomeMessage && welcomeMessage.isActive && welcomeMessage.message) {
          logger.info(`[WELCOME MESSAGE] Found active welcome message for company ${companyId}`);

          // Save the custom welcome message
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              role: 'ASSISTANT',
              content: welcomeMessage.message,
              metadata: JSON.stringify({ 
                type: 'welcome_message', 
                imageUrl: welcomeMessage.imageUrl || null,
                isCustomWelcome: true
              })
            }
          });

          logger.info(`Custom welcome message sent for new customer in company ${companyId}`);

          return {
            success: true,
            conversationId: conversation.id,
            message: welcomeMessage.message,
            tokens: 0,
            cached: false,
            chunksUsed: 0,
            responseTime: Date.now() - startTime,
            welcomeMessage: true,
            imageUrl: welcomeMessage.imageUrl || null // Include image URL in response
          };
        }
      }

      // Detect customer language and match with company's supported languages
      const detectedLanguage = detectAndMatchLanguage(message, company);
      logger.info(`Language detected: ${detectedLanguage} for message: ${message.substring(0, 50)}...`);

      // Get OpenAI client
      const client = this.getClient(company);

      // ===== RAG vs LEGACY =====
      let systemPrompt;
      let chunksUsed = 0;

      // Check if RAG is available (has chunks with embeddings)
      const chunkCount = await prisma.companyKnowledge.count({
        where: { companyId, embeddingVector: { not: null } },
      });

      const ragEnabled = (useRAG || chunkCount > 0) && chunkCount > 0;

      // Track which knowledge bases are being used for this query
      let knowledgeBaseTitles = [];

      if (ragEnabled) {
        // Use RAG-enhanced prompt with semantic search
        const ragResult = await this.buildRAGSystemPrompt(company, message, detectedLanguage);
        systemPrompt = ragResult.systemPrompt;
        chunksUsed = ragResult.chunksUsed;
        knowledgeBaseTitles = ragResult.knowledgeBaseTitles || [];
        logger.info(`Using RAG with ${chunksUsed} relevant chunks, KB titles: ${knowledgeBaseTitles.join(', ')}`);
      } else {
        // Fallback to legacy method
        systemPrompt = await this.buildSystemPrompt(company, detectedLanguage);
        logger.info(`Using legacy KB method (no RAG chunks available)`);
      }

      // Get conversation history - ALWAYS enabled for better context retention
      // This ensures the bot remembers the conversation context even if aiMemoryEnabled is off
      // Increased limit for better context retention during order flow
      let history = [];
      // Always load history to maintain context, regardless of aiMemoryEnabled setting
          history = await this.getConversationHistory(conversation.id, 20); // Limited to 20 messages for realistic context

      // Truncate message to reduce tokens
      const truncatedMessage = message.substring(0, RAG_CONFIG.MAX_INPUT_TOKENS * 4);

      // Build messages array for OpenAI
      // Increased history from 20 to 30 messages for better context retention
      // This helps the bot remember customer info (name, phone, address, product) throughout the conversation
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-30), // Increased from 20 to 30 messages for better context retention
        { role: 'user', content: truncatedMessage },
      ];

      // FORCED MODEL: gpt-4o-mini for entire platform (cost optimization)
      const FORCED_MODEL = 'gpt-4o-mini';
      
      // Calculate max_tokens: use company setting but cap at 1200
      const maxTokensSetting = company.aiMaxTokens || parseInt(process.env.OPENAI_MAX_TOKENS) || RAG_CONFIG.MAX_OUTPUT_TOKENS;
      const maxTokens = Math.min(maxTokensSetting, 1200); // Cap at 1200 tokens per message

      // Call OpenAI API with optimized settings
      const completion = await client.chat.completions.create({
        model: FORCED_MODEL, // Always use gpt-4o-mini
        messages,
        temperature: ragEnabled ? 0.3 : (company.aiTemperature || 0.7), // Lower temp for RAG
        max_tokens: maxTokens, // Limited to 1200 tokens max
      });

      const assistantMessage = completion.choices[0]?.message?.content || 'عذراً، حدث خطأ في م\u0639\u0627\u0645�جة طلبك.';
      const tokensUsed = completion.usage?.total_tokens || 0;
      const promptTokens = completion.usage?.prompt_tokens || 0;
      const completionTokens = completion.usage?.completion_tokens || 0;
      const modelUsed = FORCED_MODEL;

      // Check if voice response is requested or if voice is enabled for company
      const voiceRequested = this.detectVoiceRequest(message);
      // Always generate voice if requested by user, even without voice clone
      // This allows OpenAI TTS to work directly without needing voice cloning
      const shouldGenerateVoice = voiceRequested || (company.voiceEnabled && company.activeVoiceCloneId);

      // Generate voice if requested
      let voiceUrl = null;
      let voiceDuration = null;
      if (shouldGenerateVoice) {
        try {
          logger.info(`Generating voice for company ${companyId} - Voice requested: ${voiceRequested}`);
          const { voiceService } = await import('./voice.service.js');
          const voiceResult = await voiceService.generateSpeech(companyId, assistantMessage);
          voiceUrl = voiceResult.audioUrl;
          voiceDuration = voiceResult.duration;
          logger.info(`â Voice generated successfully for company ${companyId}, URL: ${voiceUrl}`);
        } catch (voiceError) {
          logger.error('â Error generating voice:', voiceError);
          // Continue without voice if generation fails
        }
      } else {
        logger.info(`Voice not generated - Requested: ${voiceRequested}, VoiceEnabled: ${company.voiceEnabled}, ActiveVoiceCloneId: ${company.activeVoiceCloneId}`);
      }

      // ===== CACHE RESPONSE =====
      // Cache the response for future similar questions
      if (useCache) {
        await ragService.cacheResponse(companyId, message, assistantMessage, [], tokensUsed);
      }

      // Use customerImages passed from WhatsApp/Facebook handlers
      const allImages = customerImages && customerImages.length > 0 ? customerImages : [];
      
      // Also check for global lastImageUrl as fallback
      if (global.lastImageUrl) {
        if (!allImages.includes(global.lastImageUrl)) {
          allImages.push(global.lastImageUrl);
        }
        global.lastImageUrl = null; // Clear after use
      }

      // Prepare message metadata
      const messageMetadata = {
        chunksUsed, 
        useRAG: ragEnabled, 
        model: modelUsed,
        promptTokens,
        completionTokens,
      };

      if (voiceUrl) {
        messageMetadata.voiceUrl = voiceUrl;
        messageMetadata.voiceDuration = voiceDuration;
        messageMetadata.isVoice = true;
      }

      // Save messages to database with ALL images (or only USER when deferSaveAssistantMessage for WhatsApp - save ASSISTANT after successful send)
      const txOps = [
        // Save user message with ALL customer images in metadata
        prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: 'USER',
            content: message,
            metadata: allImages.length > 0 ? JSON.stringify({ 
              imageUrl: allImages[0], // First image for backward compatibility
              customerImages: allImages, // All images
              hasImage: true,
              imageCount: allImages.length
            }) : null,
          },
        }),
        // Update conversation timestamp
        prisma.conversation.update({
          where: { id: conversation.id },
          data: { lastMessageAt: new Date() },
        }),
      ];
      if (!deferSaveAssistantMessage) {
        txOps.splice(1, 0, prisma.message.create({
          data: {
            conversationId: conversation.id,
            role: 'ASSISTANT',
            content: assistantMessage,
            tokens: tokensUsed,
            metadata: JSON.stringify(messageMetadata),
            isVoice: !!voiceUrl,
            voiceUrl: voiceUrl,
            voiceDuration: voiceDuration,
          },
        }));
      }
      await prisma.$transaction(txOps);

      const responseTime = Date.now() - startTime;

      logger.info(`AI Response generated for company ${companyId} in ${responseTime}ms (${tokensUsed} tokens, RAG: ${ragEnabled}, chunks: ${chunksUsed})`);

      // For support mode: If customer selected a product, add checkout link to response
      // Initialize finalAssistantMessage with the AI response
      let finalAssistantMessage = assistantMessage;
      if (company.botGoalType === 'support') {
        try {
          // Enhanced product keywords for explicit product selection
          // These keywords indicate the customer wants to order/buy a specific product
          const explicitProductKeywords = [
            'عايز', 'أريد', 'أحتاج', 'محتاج', 'ممكن', 'ابعت', 'أطلب', 'أشتري', 
            'أخذ', 'أخد', 'عندك', 'فين', 'أبعت', 'أحتاج', 'أحتاج', 'أحتاج',
            'عايز أطلب', 'عايز أشتري', 'عايز ابعت', 'عايز اخد', 'عايز أخذ',
            'أريد أطلب', 'أريد أشتري', 'أريد ابعت',
            'محتاج أطلب', 'محتاج أشتري', 'محتاج ابعت',
            'ممكن أطلب', 'ممكن أشتري', 'ممكن ابعت',
            'ابعت لي', 'أطلب لي', 'أشتري لي', 'عايزه', 'عايزها', 'عايزه', 'عايزها'
          ];
          
          // messageLower is already defined at function scope, no need to redefine
          
          // Check for explicit product selection intent
          const hasExplicitProductIntent = explicitProductKeywords.some(keyword => {
            const keywordLower = keyword.toLowerCase();
            // Check if keyword appears in message (not just as part of another word)
            const regex = new RegExp(`\\b${keywordLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
            return regex.test(messageLower);
          });
          
          // Also check if message contains product-related patterns
          const productPatterns = [
            /منتج/i,
            /قطعة/i,
            /حاجة/i,
            /شيء/i,
            /item/i,
            /product/i
          ];
          const hasProductPattern = productPatterns.some(pattern => pattern.test(message));
          
          // Check if we should search for products
          const shouldSearchProducts = (hasExplicitProductIntent || hasProductPattern) && messageLower.length > 3;
          
          // Get all products for this company
          const products = await prisma.product.findMany({
            where: {
              companyId: company.id,
              inStock: true
            },
            take: 200 // Increased to find more products
          });

          let matchedProduct = null;
          let bestMatchScore = 0;
          
          // Method 1: Search in text message
          if (shouldSearchProducts && products.length > 0) {
            for (const product of products) {
              const productNameLower = product.title.toLowerCase().trim();
              const productWords = productNameLower.split(/\s+/).filter(w => w.length > 2);
              
              // Calculate match score with improved algorithm
              let matchScore = 0;
              
              // Exact match gets highest score (multiplied by length for longer names)
              if (messageLower.includes(productNameLower)) {
                matchScore = productNameLower.length * 5;
              } else {
                // Check if significant product words appear in message
                let matchedWords = 0;
                let totalWordLength = 0;
                
                for (const word of productWords) {
                  if (messageLower.includes(word)) {
                    matchedWords++;
                    totalWordLength += word.length;
                    matchScore += word.length * 2; // Weight by word length
                  }
                }
                
                // Bonus for matching multiple words
                if (matchedWords > 1) {
                  matchScore += matchedWords * 10;
                }
                
                // Bonus if product name is contained in message or vice versa
                if (messageLower.includes(productNameLower) || productNameLower.includes(messageLower)) {
                  matchScore += 20;
                }
                
                // Bonus for matching at least 50% of product words
                if (matchedWords >= Math.ceil(productWords.length / 2)) {
                  matchScore += 15;
                }
              }
              
              // Additional bonus for explicit intent keywords near product name
              if (hasExplicitProductIntent) {
                // Check if product name appears near explicit keywords
                const productNameIndex = messageLower.indexOf(productNameLower);
                if (productNameIndex !== -1) {
                  const contextBefore = messageLower.substring(Math.max(0, productNameIndex - 20), productNameIndex);
                  const contextAfter = messageLower.substring(productNameIndex + productNameLower.length, Math.min(messageLower.length, productNameIndex + productNameLower.length + 20));
                  
                  if (explicitProductKeywords.some(kw => contextBefore.includes(kw.toLowerCase()) || contextAfter.includes(kw.toLowerCase()))) {
                    matchScore += 25; // Strong bonus for explicit selection
                  }
                }
              }
              
              if (matchScore > bestMatchScore && matchScore > 5) { // Increased threshold for better accuracy
                bestMatchScore = matchScore;
                matchedProduct = product;
              }
            }
          }
          
          // Method 2: Search in images if no product found in text and images exist
          if (!matchedProduct && customerImages && customerImages.length > 0) {
            try {
              logger.info(`[SUPPORT MODE] No product found in text, searching in ${customerImages.length} image(s)...`);
              
              // Analyze first image to find product
              const imageAnalysis = await this.analyzeImage(company, customerImages[0], message);
              
              // Extract product names from analysis result
              const analysisLower = imageAnalysis.toLowerCase();
              
              // Try to match products from analysis
              for (const product of products) {
                const productNameLower = product.title.toLowerCase().trim();
                
                if (analysisLower.includes(productNameLower)) {
                  // Found product in image analysis
                  if (!matchedProduct || product.title.length > matchedProduct.title.length) {
                    matchedProduct = product;
                    bestMatchScore = 100; // High score for image-based detection
                    logger.info(`[SUPPORT MODE] Found product "${product.title}" in image analysis`);
                  }
                }
              }
            } catch (imageError) {
              logger.error(`[SUPPORT MODE] Error analyzing image for product detection:`, imageError);
              // Continue without image analysis
            }
          }

          // If product found, add checkout link to response
          if (matchedProduct) {
            const checkoutLink = catalogPageUrl(company.slug, matchedProduct.id);
            const checkoutLinkMessage = `\n\n🛒 شوف المنتج "${matchedProduct.title}" من هنا: ${checkoutLink} واكمل الطلب من هناك!`;
            
            // Only add if link not already in response
            const checkoutPathHint = `/catalog/${company.slug}/${matchedProduct.id}`;
            if (!finalAssistantMessage.includes(checkoutLink) && !finalAssistantMessage.includes(checkoutPathHint)) {
              finalAssistantMessage = finalAssistantMessage + checkoutLinkMessage;
              
              // Update the saved message with checkout link (skip when deferSaveAssistantMessage - message not saved yet)
              if (!deferSaveAssistantMessage) {
                await prisma.message.updateMany({
                  where: {
                    conversationId: conversation.id,
                    role: 'ASSISTANT',
                    content: assistantMessage,
                    createdAt: {
                      gte: new Date(Date.now() - 5000) // Only update recent messages (last 5 seconds)
                    }
                  },
                  data: {
                    content: finalAssistantMessage
                  }
                });
              }
              
              logger.info(`[SUPPORT MODE] Added checkout link for "${matchedProduct.title}" (match score: ${bestMatchScore}, method: ${customerImages && customerImages.length > 0 ? 'image' : 'text'}): ${checkoutLink}`);
            }
          }
        } catch (productLinkError) {
          logger.error(`[SUPPORT MODE] Error adding checkout link:`, productLinkError);
          // Continue without checkout link if error occurs
        }
      }

      // Check if we have complete order data and should show confirmation summary
      // This happens BEFORE the user confirms the order
      const activeOrderCutoff = new Date(Date.now() - ACTIVE_ORDER_LOOKBACK_HOURS * 60 * 60 * 1000);
      let existingOrder = await prisma.order.findFirst({
        where: {
          conversations: {
            some: { id: conversation.id }
          },
          status: { not: 'CANCELLED' },
          createdAt: { gte: activeOrderCutoff }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (newOrderRequested && existingOrder) {
        logger.info(`Ignoring previous order ${existingOrder.orderNumber} due to explicit new order request`);
        existingOrder = null;
      }

      // Check if this is a service-based sales company (for lead collection)
      const isServiceSalesCompany = this.isServiceSalesCompany(company);
      
      // Check if the conversation is using the "تفاصيل موظف ال Ai الذكي" knowledge base
      // This KB is for the workflow.anmka.com service where customers register themselves
      // So we should NOT collect leads for this KB - just direct them to the website
      const isAIEmployeeKB = knowledgeBaseTitles.some(title => 
        title && (
          title.includes('تفاصيل موظف ال Ai الذكي') || 
          title.includes('تفاصيل موظف الـ Ai الذكي') ||
          title.includes('موظف ال Ai الذكي') ||
          title.includes('موظف الـ Ai الذكي') ||
          title.toLowerCase().includes('ai employee') ||
          title.toLowerCase().includes('ai الذكي')
        )
      );
      
      if (isAIEmployeeKB) {
        logger.info(`[LEAD FLOW] Skipping lead collection - using AI Employee KB: ${knowledgeBaseTitles.join(', ')}`);
      }
      
      // Check if bot goal is leads (collect leads mode) or support (support mode should also collect leads)
      // catalog_only mode does NOT collect leads - it only helps choose products and sends catalog link
      // ALSO: Skip lead collection for "تفاصيل موظف ال Ai الذكي" KB - customers register themselves at workflow.anmka.com
      const shouldAutoCollectLeads = (company.botGoalType === 'leads' || company.botGoalType === 'support' || isServiceSalesCompany) && company.botGoalType !== 'catalog_only' && !isAIEmployeeKB;

      // If no order exists yet, check if we have complete info to show confirmation
      // This is CRITICAL for order flow - we must check after each message
      logger.info(`[ORDER FLOW] Checking order completion for conversation ${conversation.id}, existingOrder: ${!!existingOrder}, isServiceSales: ${isServiceSalesCompany}, botGoalType: ${company.botGoalType}, shouldAutoCollectLeads: ${shouldAutoCollectLeads}`);
      
      if (!existingOrder) {
        try {
          // For leads/support goal type OR service-based sales companies, use lead extraction (only name + phone)
          if (shouldAutoCollectLeads) {
            const leadInfo = await this.extractLeadInfo(company, conversation.id);
            logger.info(`[LEAD FLOW] Lead extraction result:`, leadInfo ? { hasCompleteLead: leadInfo.hasCompleteLead, hasPhone: !!leadInfo.customerPhone, hasName: !!leadInfo.customerName } : 'null');
            
            if (leadInfo && leadInfo.hasCompleteLead && leadInfo.customerPhone && leadInfo.customerName) {
              // Check if we already created a lead for this conversation
              const hasCreatedLead = await prisma.message.findFirst({
                where: {
                  conversationId: conversation.id,
                  role: 'ASSISTANT',
                  OR: [
                    { metadata: { contains: '"type":"lead_auto_created"' } },
                    { metadata: { contains: '"type":"lead_confirmation_summary"' } }
                  ]
                }
              });

              if (!hasCreatedLead) {
                // AUTO-CREATE LEAD: No confirmation needed!
                logger.info(`[LEAD FLOW] Auto-creating lead for conversation ${conversation.id}`);
                
                try {
                  // Generate lead/order number
                  const orderCount = await prisma.order.count({
                    where: { companyId: company.id }
                  });
                  const orderNumber = `LEAD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

                  // Create lead in database
                  const newLead = await prisma.order.create({
                    data: {
                      companyId: company.id,
                      orderNumber,
                      customerName: leadInfo.customerName || 'عميل',
                      customerPhone: leadInfo.customerPhone.replace(/[\s\-\.]/g, ''),
                      customerEmail: leadInfo.customerEmail || null,
                      customerAddress: null,
                      items: JSON.stringify([{ name: 'استفسار / طلب تواصل', quantity: 1, price: 0 }]),
                      subtotal: 0,
                      tax: 0,
                      shipping: 0,
                      total: 0,
                      currency: company.currency || 'EGP',
                      status: 'PENDING',
                      channelType,
                      userIdentifier,
                      notes: `Lead ÙÙ ${channelType}`,
                      metadata: JSON.stringify({
                        source: 'ai_bot_auto',
                        type: 'lead',
                        channelType,
                        conversationId: conversation.id,
                        createdAt: new Date().toISOString(),
                        autoCreated: true
                      }),
                      confirmedAt: new Date(),
                    },
                  });

                  // Link lead to conversation
                  await prisma.conversation.update({
                    where: { id: conversation.id },
                    data: { orderId: newLead.id }
                  });

                  logger.info(`[LEAD FLOW] â Lead auto-created: ${orderNumber} (ID: ${newLead.id})`);

                  // Build success message
                  const successMessage = '✅ تمام! تم تسجيل بياناتك بنجاح!\n\n' +
                    '🔢 **رقم الطلب:** ' + orderNumber + '\n\n' +
                    '👤 **الاسم:** ' + leadInfo.customerName + '\n' +
                    '☎️ **الموبايل:** ' + leadInfo.customerPhone + '\n\n' +
                    '🚀 فريقنا هيتواصل معاك في أقرب وقت! شكراً لتواصلك معانا 💙';
                  // Save success message
                  await prisma.message.create({
                    data: {
                      conversationId: conversation.id,
                      role: 'ASSISTANT',
                      content: successMessage,
                      metadata: JSON.stringify({ 
                        type: 'lead_auto_created',
                        orderId: newLead.id,
                        orderNumber: orderNumber
                      })
                    }
                  });

                  return {
                    success: true,
                    conversationId: conversation.id,
                    message: successMessage,
                    tokens: tokensUsed,
                    cached: false,
                    chunksUsed,
                    responseTime,
                    orderCreated: true,
                    orderNumber: orderNumber,
                    orderId: newLead.id
                  };
                } catch (leadCreateError) {
                  logger.error(`[LEAD FLOW] â Failed to auto-create lead:`, leadCreateError);
                  // Continue with normal response if lead creation fails
                }
              }
            }
          } else {
            // For regular companies, use order extraction
            logger.info(`[ORDER FLOW] Extracting order info for conversation ${conversation.id}`);
            const orderInfo = await this.extractOrderInfo(company, conversation.id);
            
            logger.info(`[ORDER FLOW] Order extraction result for ${conversation.id}:`, orderInfo ? {
              hasCompleteOrder: orderInfo.hasCompleteOrder,
              hasPhone: !!orderInfo.customerPhone,
              hasAddress: !!orderInfo.customerAddress,
              hasName: !!orderInfo.customerName,
              itemsCount: orderInfo.items?.length || 0,
              missingFields: orderInfo.missingFields || []
            } : 'null');
            
            if (orderInfo && orderInfo.hasCompleteOrder && 
                orderInfo.customerPhone && 
                orderInfo.items && 
                orderInfo.items.length > 0) {
              
              // Check if we already created an order for this conversation (multiple checks for robustness)
              
              // Check 1: Order linked to this conversation
              const existingOrderForConversation = await prisma.order.findFirst({
                where: {
                  companyId: company.id,
                  conversations: { some: { id: conversation.id } },
                  status: { not: 'CANCELLED' },
                  createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Last 24 hours
                }
              });
              
              // Check 2: Recent order with same phone number (within last 30 minutes - to prevent rapid duplicates)
              const cleanPhone = orderInfo.customerPhone?.replace(/[\s\-\.]/g, '') || '';
              const recentOrderWithSamePhone = cleanPhone ? await prisma.order.findFirst({
                where: {
                  companyId: company.id,
                  customerPhone: { contains: cleanPhone.slice(-8) }, // Last 8 digits
                  status: { not: 'CANCELLED' },
                  createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } // Last 30 minutes
                },
                orderBy: { createdAt: 'desc' }
              }) : null;
              
              // Check 3: Message metadata for auto-created orders
              const hasCreatedOrderMessage = await prisma.message.findFirst({
                where: {
                  conversationId: conversation.id,
                  role: 'ASSISTANT',
                  OR: [
                    { metadata: { contains: '"type":"order_auto_created"' } },
                    { metadata: { contains: '"type":"order_confirmation"' } },
                    { content: { contains: 'تم تسجيل طلبك بنجاح' } },
                    { content: { contains: 'تم تأكيد طلبك بنجاح' } }
                  ],
                  createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } // Last 30 minutes
                }
              });
              
              // If there's a very recent order (30 min), ask if they want a new one
              // BUT: Skip asking if user already explicitly requested new order
              if (recentOrderWithSamePhone && !newOrderRequested) {
                logger.info(`[ORDER FLOW] Recent order found for phone ${cleanPhone}: ${recentOrderWithSamePhone.orderNumber}`);
                
                // Check if we already asked about new order
                const alreadyAskedAboutNewOrder = await prisma.message.findFirst({
                  where: {
                    conversationId: conversation.id,
                    role: 'ASSISTANT',
                    content: { contains: 'طلب جديد' },
                    createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } // Last 10 minutes
                  }
                });
                
                // Also check if user already said "جديد" or "طلب جديد" in response to our question
                const userSaidNew = /^(جديد|طلب جديد|1|١|رقم 1|رقم واحد|نعم جديد|اه جديد|ايوه جديد)$/i.test(message.trim());
                
                if (!alreadyAskedAboutNewOrder && !userSaidNew) {
                  // Ask if they want a new order
                  const askNewOrderMessage = 'شفت إنك عملت طلب قريب (' + recentOrderWithSamePhone.orderNumber + ') 📦\n\nتحب إيه دلوقتي:\n1️⃣ تعمل **طلب جديد** تاني\n2️⃣ تستفسر عن **الطلب السابق**\n\nقولي بس "جديد" أو "استفسار" وأنا هساعدك! 😊';
                  return {
                    success: true,
                    conversationId: conversation.id,
                    message: askNewOrderMessage,
                    tokens: tokensUsed,
                    cached: false,
                    responseTime: Date.now() - startTime,
                    orderPending: true
                  };
                } else if (userSaidNew) {
                  // User explicitly said they want new order, skip asking and continue with normal flow
                  logger.info(`[ORDER FLOW] User explicitly requested new order, skipping question and continuing with order flow`);
                }
              }
              
              if (existingOrderForConversation || hasCreatedOrderMessage) {
                logger.info(`[ORDER FLOW] Order already exists for this conversation: ${existingOrderForConversation?.orderNumber || 'from message'}`);
              } else {
                // IMPORTANT: Only auto-create if:
                // 1. User explicitly requested a new order (not just greeting)
                // 2. No order was created in the last hour
                // 3. Message contains order-related keywords
                
                const isGreetingOnly = /^(أهلا|أهلاً|مرحبا|مرحباً|السلام|سلام|هاي|hi|hello|hey)$/i.test(message.trim());
                const hasOrderIntent = NEW_ORDER_KEYWORDS.some(keyword => 
                  messageLower.includes(keyword)
                );
                
                // Check for old orders (more than 1 hour ago)
                const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
                const oldOrder = await prisma.order.findFirst({
                  where: {
                    companyId: company.id,
                    conversations: { some: { id: conversation.id } },
                    status: { not: 'CANCELLED' },
                    createdAt: { lt: oneHourAgo }
                  },
                  orderBy: { createdAt: 'desc' }
                });
                
                // Don't auto-create if:
                // - It's just a greeting
                // - There's an old order and user didn't explicitly request new order
                if (isGreetingOnly || (oldOrder && !hasOrderIntent)) {
                  logger.info(`[ORDER FLOW] Skipping auto-create: isGreetingOnly=${isGreetingOnly}, hasOldOrder=${!!oldOrder}, hasOrderIntent=${hasOrderIntent}`);
                } else {
                  logger.info(`[ORDER FLOW] Complete order detected! Auto-creating order WITHOUT confirmation...`);
                
                  // AUTO-CREATE ORDER: No confirmation needed!
                try {
                  // Get shipping from KB first
                  const shippingFromKB = await this.getShippingFromKnowledgeBase(company.id);
                  
                  // Calculate totals
                  // Filter out items with zero price or zero quantity
                  const validItems = (orderInfo.items || []).filter(item => {
                    const price = parseFloat(item.price) || 0;
                    const quantity = parseInt(item.quantity) || 0;
                    const hasName = item.name && item.name.trim().length > 0;
                    return price > 0 && quantity > 0 && hasName;
                  });

                  if (validItems.length === 0) {
                    logger.warn(`[ORDER FLOW] No valid items found for auto-created order`);
                  } else {
                    orderInfo.items = validItems;
                  }
                  const itemsText = orderInfo.items.map(item => 
                    `- ${item.name} (${item.quantity || 1} Ã ${item.price || 0} ${company.currency || 'EGP'})`
                  ).join('\n');
                  
                  const subtotal = orderInfo.items.reduce((sum, item) => 
                    sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1), 0
                  );
                  const tax = 0;
                  // Use shipping from company settings, KB, or default to 0
                  const companyShipping = company.shippingFees || company.defaultShippingFee;
                  const shipping = parseFloat(companyShipping) || (shippingFromKB?.fee || 0);
                  const total = subtotal + tax + shipping;

                  // Generate order number
                  const orderCount = await prisma.order.count({
                    where: { companyId: company.id }
                  });
                  const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

                  // Create order in database with validated totals
                  const newOrder = await prisma.order.create({
                    data: {
                      companyId: company.id,
                      orderNumber,
                      customerName: orderInfo.customerName || 'عميل',
                      customerEmail: orderInfo.customerEmail || null,
                      customerPhone: orderInfo.customerPhone.replace(/[\s\-\.]/g, ''),
                      customerAddress: orderInfo.customerAddress || null,
                      items: JSON.stringify(orderInfo.items || []),
                      customerImages: orderInfo.productImage ? JSON.stringify([orderInfo.productImage]) : null,
                      subtotal: parseFloat(subtotal.toFixed(2)),
                      tax: parseFloat(tax.toFixed(2)),
                      shipping: parseFloat(shipping.toFixed(2)),
                      total: parseFloat(total.toFixed(2)),
                      currency: company.currency || 'EGP',
                      status: 'PENDING',
                      channelType,
                      userIdentifier,
                      notes: orderInfo.notes || `طلب من ${channelType}`,
                      metadata: JSON.stringify({
                        source: 'ai_bot_auto',
                        channelType,
                        conversationId: conversation.id,
                        createdAt: new Date().toISOString(),
                        autoCreated: true
                      }),
                      confirmedAt: new Date(),
                    },
                  });

                  // Link order to conversation
                  await prisma.conversation.update({
                    where: { id: conversation.id },
                    data: { orderId: newOrder.id }
                  });

                  logger.info(`[ORDER FLOW] â Order auto-created: ${orderNumber} (ID: ${newOrder.id})`);

                  // Build success message with order number
                  const shippingInfo = await this.buildShippingLine(company, shippingFromKB);
                  
                  // Build total line with shipping if applicable
                  let totalLine = `💰 **المنتجات:** ${subtotal} ${company.currency || 'EGP'}`;
                  if (shipping > 0) {
                    totalLine += `\n🚚 **الشحن:** ${shipping} ${company.currency || 'EGP'}`;
                    totalLine += `\n💵 **الإجمالي الكلي:** ${total} ${company.currency || 'EGP'}`;
                  } else {
                    totalLine += shippingInfo.text;
                    totalLine += '\n💵 **الإجمالي:** ' + subtotal + ' ' + (company.currency || 'EGP');
                  }
                  
                  const successMessage = '🎉 **تم تسجيل طلبك بنجاح!**\n\n' +
                    '🔢 **رقم الطلب:** ' + orderNumber + '\n\n' +
                    '📦 **المنتجات:**\n' + itemsText + '\n\n' +
                    totalLine + '\n\n' +
                    '👤 **الاسم:** ' + (orderInfo.customerName || 'عميل') + '\n' +
                    '☎️ **الهاتف:** ' + orderInfo.customerPhone + '\n' +
                    (orderInfo.customerAddress ? '📍 **العنوان:** ' + orderInfo.customerAddress + '\n' : '') + '\n' +
                    '✨ شكراً لطلبك! سيتم التواصل معك قريباً لتأكيد التفاصيل. 🚚';

                  // Save order confirmation message
                  await prisma.message.create({
                    data: {
                      conversationId: conversation.id,
                      role: 'ASSISTANT',
                      content: successMessage,
                      metadata: JSON.stringify({ 
                        type: 'order_auto_created',
                        orderId: newOrder.id,
                        orderNumber: orderNumber
                      })
                    }
                  });

                  return {
                    success: true,
                    conversationId: conversation.id,
                    message: successMessage,
                    tokens: tokensUsed,
                    cached: false,
                    chunksUsed,
                    responseTime,
                    orderCreated: true,
                    orderNumber: orderNumber,
                    orderId: newOrder.id
                  };
                } catch (orderCreateError) {
                  logger.error(`[ORDER FLOW] â Failed to auto-create order:`, orderCreateError);
                  // Continue with normal response if order creation fails
                }
                } // End of else block for auto-create conditions
              }
            }
          }
        } catch (orderCheckError) {
          logger.error('Error checking order/lead info for confirmation:', orderCheckError);
          // Continue with normal response if check fails
        }
      }

      // Check for "cancel all orders" request BEFORE checking confirmation
      // messageLower is already defined at function scope
      
      const cancelAllKeywords = [
        'الغاء جميع', 'إلغاء جميع', 'الغاء كل', 'إلغاء كل', 'الغاء جميع الاوردرات',
        'إلغاء جميع الاوردرات', 'الغاء كل الطلبات', 'إلغاء كل الطلبات',
        'cancel all', 'cancel all orders', 'delete all orders'
      ];
      
      const hasCancelAll = cancelAllKeywords.some(keyword => 
        messageLower.includes(keyword)
      );

      if (hasCancelAll) {
        logger.info(`[CANCEL ALL] Detected cancel all orders request for conversation ${conversation.id}`);
        
        try {
          // Find all PENDING/PROCESSING orders for this conversation
          const ordersToCancel = await prisma.order.findMany({
            where: {
              companyId: company.id,
              conversations: { some: { id: conversation.id } },
              status: { in: ['PENDING', 'PROCESSING'] }
            }
          });

          if (ordersToCancel.length > 0) {
            // Cancel all orders
            await prisma.order.updateMany({
              where: {
                id: { in: ordersToCancel.map(o => o.id) }
              },
              data: {
                status: 'CANCELLED',
                metadata: JSON.stringify({
                  cancelledAt: new Date().toISOString(),
                  cancelReason: 'cancel_all_request',
                  cancelledVia: 'ai_bot'
                })
              }
            });

            logger.info(`[CANCEL ALL] Cancelled ${ordersToCancel.length} orders`);
          }

          // Reset state machine to IDLE
          try {
            await orderStateMachine.transition(conversation.id, ORDER_EVENTS.RESET, {
              companyId: company.id,
              userIdentifier,
              channelType,
            });
            logger.info(`[CANCEL ALL] State reset to IDLE`);
          } catch (stateError) {
            logger.error(`[CANCEL ALL] Error resetting state:`, stateError);
          }

          // Update conversation state manager
          try {
            const state = await conversationStateManager.getOrCreateState(
              company.id,
              conversation.id,
              userIdentifier,
              channelType
            );
            await conversationStateManager.cancelOrder(state.id);
            logger.info(`[CANCEL ALL] Conversation state cancelled`);
          } catch (stateError) {
            logger.error(`[CANCEL ALL] Error updating conversation state:`, stateError);
          }

          // Unlink all orders from conversation
          await prisma.conversation.update({
            where: { id: conversation.id },
            data: { orderId: null }
          });

          // Add flag to prevent auto-order creation for next 5 minutes
          try {
            const existingState = await prisma.conversationState.findUnique({
              where: { conversationId: conversation.id }
            });
            
            const existingMetadata = existingState?.metadata 
              ? JSON.parse(existingState.metadata) 
              : {};
            
            const newMetadata = {
              ...existingMetadata,
              cancelAllTimestamp: new Date().toISOString(),
              preventAutoOrder: true,
              preventAutoOrderUntil: new Date(Date.now() + 5 * 60 * 1000).toISOString()
            };

            if (existingState) {
              await prisma.conversationState.update({
                where: { conversationId: conversation.id },
                data: {
                  metadata: JSON.stringify(newMetadata)
                }
              });
            } else {
              await prisma.conversationState.create({
                data: {
                  conversationId: conversation.id,
                  companyId: company.id,
                  userIdentifier,
                  channelType,
                  metadata: JSON.stringify(newMetadata)
                }
              });
            }
          } catch (metadataError) {
            logger.error(`[CANCEL ALL] Error setting prevent flag:`, metadataError);
          }

          const cancelMessage = ordersToCancel.length > 0
            ? `✅ **تم إلغاء ${ordersToCancel.length} طلب بنجاح!**\n\nإذا كنت ترغب في بدء طلب جديد، يرجى إخباري. 😊`
            : `✅ **تم التأكيد!**\n\nلا توجد طلبات نشطة لإلغائها. إذا كنت ترغب في بدء طلب جديد، يرجى إخباري. 😊`;

          // Save cancellation message
          await prisma.message.create({
            data: {
              conversationId: conversation.id,
              role: 'ASSISTANT',
              content: cancelMessage,
              metadata: JSON.stringify({
                type: 'cancel_all_orders',
                cancelledCount: ordersToCancel.length
              })
            }
          });

          return {
            success: true,
            conversationId: conversation.id,
            message: cancelMessage,
            tokens: tokensUsed,
            cached: false,
            chunksUsed,
            responseTime,
            ordersCancelled: ordersToCancel.length
          };
        } catch (cancelError) {
          logger.error(`[CANCEL ALL] Error cancelling all orders:`, cancelError);
          // Continue with normal flow if cancellation fails
        }
      }

      // SIMPLIFIED: Check if user is confirming the order using keyword matching
      // This is more reliable than using AI for confirmation detection
      // messageLower is already defined above for cancel all check

      // Confirmation keywords (Arabic and English) - expanded for better detection
      const confirmationKeywords = [
        'أكد', 'أكدلي', 'تأكيد', 'أكد الطلب', 'أكمل الطلب', 'أكمل', 'اكد', 'اكدلي', 'أكدلي الطلب', 'اكدلي الطلب',
        'نعم', 'تمام', 'موافق', 'صحيح', 'صح', 'ماشي', 'اوك', 'اوكي', 'حاضر',
        'ايوا', 'ايوه', 'ايوة', 'ايوه اكد', 'ايوا اكد', 'ايوة اكد', 'ايوه اكدلي', 'ايوا اكدلي', 'ايوة اكدلي',
        'yes', 'ok', 'okay', 'confirm', 'complete', 'done', 'yup', 'yep', 'yeah'
      ];
      
      const declineKeywords = [
        'الغاء', 'إلغاء', 'لا', 'مش عايز', 'متكملش', 'مش', 'cancel', 'no', 'stop', 'لأ'
      ];

      // Check if message contains decline keywords BEFORE checking confirmation
      const hasDeclineInMessage = declineKeywords.some(keyword => messageLower.includes(keyword));
      
      // Check for recently cancelled orders (within last 2 minutes) to prevent auto-confirmation
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      const recentlyCancelledOrder = await prisma.order.findFirst({
        where: {
          companyId: company.id,
          conversations: { some: { id: conversation.id } },
          status: 'CANCELLED',
          updatedAt: { gte: twoMinutesAgo }
        },
        orderBy: { updatedAt: 'desc' }
      });

      // If message contains decline keywords, don't treat as confirmation
      if (hasDeclineInMessage) {
        logger.info(`[CONFIRMATION CHECK] Message contains decline keywords, not treating as confirmation`);
      }

      // More flexible matching: check if message contains any confirmation keyword
      const hasKeywordConfirm = !hasDeclineInMessage && confirmationKeywords.some(keyword => {
        const normalizedMsg = messageLower.replace(/\s+/g, ' ').trim();
        return normalizedMsg.includes(keyword) || normalizedMsg === keyword;
      });

      // If a confirmation summary was just sent, treat most replies as confirmation unless they contain decline intent
      let implicitConfirmation = false;
      const recentSummary = await prisma.message.findFirst({
        where: {
          conversationId: conversation.id,
          role: 'ASSISTANT',
          metadata: { contains: '"type":"order_confirmation_summary"' },
          createdAt: { gte: new Date(Date.now() - SUMMARY_CONFIRM_WINDOW_MIN * 60 * 1000) }
        },
        orderBy: { createdAt: 'desc' }
      });

      if (recentSummary) {
        // Only accept explicit positive responses after summary (unless it's clearly a decline or there's a recently cancelled order)
        // FIXED: Removed automatic confirmation for short messages - this was causing false confirmations
        if (!hasDeclineInMessage && !recentlyCancelledOrder && messageLower.length > 0) {
          // Only accept explicit positive indicators - be more strict about confirmation
          const positiveIndicators = ['ايوا', 'ايوه', 'ايوة', 'تمام', 'صح', 'نعم', 'yes', 'ok', 'موافق', 'حاضر', 'ماشي'];
          const hasPositiveIndicator = positiveIndicators.some(ind => {
            // Check if the message is primarily a positive indicator (not just contains it)
            const normalizedMsg = messageLower.trim();
            // Accept if message is exactly the indicator or starts with it followed by space/punctuation
            return normalizedMsg === ind || 
                   normalizedMsg.startsWith(ind + ' ') || 
                   normalizedMsg.startsWith(ind + '،') ||
                   normalizedMsg.startsWith(ind + ',');
          });
          
          // Only confirm if there's a clear positive indicator - removed automatic confirmation for short messages
          if (hasPositiveIndicator) {
            implicitConfirmation = true;
            logger.info(`Implicit confirmation detected after summary: "${messageLower}"`);
          } else {
            logger.info(`[CONFIRMATION CHECK] No clear positive indicator found in message after summary: "${messageLower}"`);
          }
        } else if (recentlyCancelledOrder) {
          logger.info(`[CONFIRMATION CHECK] Recently cancelled order found, preventing implicit confirmation`);
        } else if (hasDeclineInMessage) {
          logger.info(`[CONFIRMATION CHECK] Decline keywords found, preventing implicit confirmation`);
        }
      }

      const explicitConfirmation = hasKeywordConfirm || implicitConfirmation;
      
      logger.info(`Order confirmation check: message="${messageLower.substring(0, 50)}", hasKeywordConfirm=${hasKeywordConfirm}, implicitConfirmation=${implicitConfirmation}, explicitConfirmation=${explicitConfirmation}`);

      logger.info(`Order completion check: existingOrder=${!!existingOrder}, userMessage="${message.substring(0, 50)}...", explicitConfirmation=${explicitConfirmation}`);

      // MANDATORY: If user confirms, we MUST create the order and send to dashboard
      const shouldCreateOrder = explicitConfirmation;
      
      // Check bot goal type to determine behavior (must be defined before use)
      // support: No orders at all - only answer questions and collect name/phone
      // leads: Create leads instead of orders (smart lead collection)
      // sales: Create orders normally
      const botGoalType = company.botGoalType || 'sales';
      
      // Check if this is a service-based sales company (for lead collection)
      const isServiceSales = this.isServiceSalesCompany(company);
      // Determine if we should create lead based on botGoalType
      // 'leads' mode OR service-sales companies should create leads
      const shouldCreateLead = botGoalType === 'leads' || isServiceSales;
      
      logger.info(`Order creation decision: shouldCreateOrder=${shouldCreateOrder}, explicitConfirmation=${explicitConfirmation}, existingOrder=${!!existingOrder}, isServiceSales=${isServiceSales}, botGoalType=${botGoalType}, shouldCreateLead=${shouldCreateLead}`);
      
      // Check if auto-order creation is prevented (e.g., after cancel all)
      let preventAutoOrder = false;
      try {
        const convState = await prisma.conversationState.findUnique({
          where: { conversationId: conversation.id }
        });
        if (convState?.metadata) {
          const metadata = JSON.parse(convState.metadata);
          if (metadata.preventAutoOrder) {
            const preventUntil = metadata.preventAutoOrderUntil 
              ? new Date(metadata.preventAutoOrderUntil) 
              : null;
            if (preventUntil && preventUntil > new Date()) {
              preventAutoOrder = true;
              logger.info(`[ORDER PREVENTION] Auto-order creation prevented until ${preventUntil}`);
            } else if (preventUntil && preventUntil <= new Date()) {
              // Time expired, clear the flag
              await prisma.conversationState.update({
                where: { conversationId: conversation.id },
                data: {
                  metadata: JSON.stringify({
                    ...metadata,
                    preventAutoOrder: false,
                    preventAutoOrderUntil: null
                  })
                }
              });
            }
          }
        }
      } catch (preventCheckError) {
        logger.error(`[ORDER PREVENTION] Error checking prevent flag:`, preventCheckError);
      }

      // If bot goal is support, NEVER create orders - only answer questions and collect contact info
      // (botGoalType is already defined above)
      // If bot goal is catalog_only, NEVER create orders - only help choose products and send catalog link
      const skipOrderCreation = botGoalType === 'support' || botGoalType === 'catalog_only';
      
      if (skipOrderCreation) {
        if (botGoalType === 'support') {
          logger.info(`[BOT GOAL: SUPPORT] Bot is in support mode - skipping order creation, only answering questions`);
        } else {
          logger.info(`[BOT GOAL: CATALOG_ONLY] Bot is in catalog-only mode - skipping order creation, customers should order from catalog`);
        }
        // Continue with normal AI response without creating orders
      }
      // IMPORTANT: If user confirms, we MUST attempt to create the order/lead
      // This is mandatory - the order/lead MUST be created and sent to the dashboard
      // BUT: Skip auto-creation if preventAutoOrder flag is set (unless explicit confirmation)
      // AND: Never create orders for support or catalog_only modes
      else if (shouldCreateOrder && !skipOrderCreation && (!preventAutoOrder || explicitConfirmation)) {
        try {
          logger.info(`Detected order completion request, attempting to create ${shouldCreateLead ? 'lead' : 'order'} for conversation ${conversation.id}`);
          logger.info(`User message: "${message}", Assistant response: "${assistantMessage.substring(0, 100)}..."`);
          
          // Check for recent orders to prevent duplicates (within last 5 minutes)
          const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
          const recentOrder = await prisma.order.findFirst({
            where: {
              companyId: company.id,
              conversations: { some: { id: conversation.id } },
              status: { not: 'CANCELLED' },
              createdAt: { gte: fiveMinutesAgo }
            },
            orderBy: { createdAt: 'desc' }
          });

          if (recentOrder && !explicitConfirmation) {
            // If there's a recent order and this is not explicit confirmation, skip creation
            const secondsAgo = Math.round((Date.now() - recentOrder.createdAt.getTime()) / 1000);
            logger.info(`[DUPLICATE PREVENTION] Recent order ${recentOrder.orderNumber} found (created ${secondsAgo}s ago), skipping auto-creation`);
            // Continue with normal AI response instead of creating duplicate order
          } else {
            // If order/lead exists and user explicitly confirmed, delete old one first
            if (existingOrder && explicitConfirmation) {
              logger.info(`Deleting existing order ${existingOrder.id} before creating new one`);
              await prisma.order.delete({
                where: { id: existingOrder.id }
              });
              // Also unlink from conversation
              await prisma.conversation.update({
                where: { id: conversation.id },
                data: { orderId: null }
              });
            }
            
            // If recent order exists and user explicitly confirmed, delete it first
            if (recentOrder && explicitConfirmation && recentOrder.id !== existingOrder?.id) {
              logger.info(`Deleting recent order ${recentOrder.id} before creating new one`);
              await prisma.order.delete({
                where: { id: recentOrder.id }
              });
            }
            
            // Check payment rules from knowledge base only (don't override based on conversation)
            // REMOVED: Aggressive payment check that was triggering at wrong times
            // Payment verification will now only happen if explicitly configured in company settings
            const paymentRules = await this.getPaymentRulesFromKnowledgeBase(company.id);
            
            logger.info(`[PAYMENT CHECK] Payment rules from KB: requiresPrepaid=${paymentRules.requiresPrepaid}, requiresTransferScreenshot=${paymentRules.requiresTransferScreenshot}`);
            
            // DISABLED: Aggressive payment verification removed as it was causing issues
            // Payment handling is now done naturally through the AI conversation
            // based on knowledge base instructions, not automatic detection

            // shouldCreateLead is already defined above based on botGoalType
            
            // MANDATORY: This MUST succeed - retry up to 3 times if needed
            let createdOrder = null;
            let createAttempts = 0;
            const maxAttempts = 3;
            
            while (!createdOrder && createAttempts < maxAttempts) {
              createAttempts++;
              try {
                if (shouldCreateLead) {
                  logger.info(`[${botGoalType === 'leads' ? 'LEAD COLLECTION' : 'SERVICE SALES'}] Creating lead for company ${companyId} (attempt ${createAttempts})`);
                  createdOrder = await this.createLeadFromConversation(
                    companyId,
                    conversation.id,
                    channelType
                  );
                } else {
                  logger.info(`[ORDER CREATION] Creating order for company ${companyId} (attempt ${createAttempts})`);
                  logger.info(`[ORDER CREATION] Conversation ID: ${conversation.id}, Channel: ${channelType}, Images: ${customerImages.length}`);
                  createdOrder = await this.createOrderFromConversation(
                    companyId,
                    conversation.id,
                    channelType,
                    customerImages // Pass customer images for the order
                  );
                  logger.info(`[ORDER CREATION] Order creation result:`, {
                    success: !!createdOrder,
                    orderNumber: createdOrder?.orderNumber,
                    incomplete: createdOrder?.incomplete,
                    missingFields: createdOrder?.missingFields
                  });
                }
            } catch (createError) {
              logger.error(`Order creation attempt ${createAttempts} failed:`, createError);
              if (createAttempts >= maxAttempts) {
                throw createError; // Throw on final attempt
              }
              // Wait 500ms before retry
              await new Promise(resolve => setTimeout(resolve, 500));
            }
          }

          // Handle incomplete order/lead - ask for missing data
          if (createdOrder && createdOrder.incomplete) {
            logger.warn(`[ORDER CREATION] Order marked as incomplete. Missing: ${createdOrder.missingFields?.join(', ') || 'unknown'}`);
            logger.warn(`[ORDER CREATION] Extracted data:`, createdOrder.extractedData);
            
            // If we have basic data (phone + address + items), try to create order anyway
            const hasBasicData = createdOrder.extractedData?.phone && 
                                 createdOrder.extractedData?.address && 
                                 createdOrder.extractedData?.items?.length > 0;
            
            if (hasBasicData) {
              logger.info(`[ORDER CREATION] Basic data available, attempting to create order with partial data`);
              try {
                // Try to create order with available data
                const partialOrder = await this.createOrderWithPartialData(
                  companyId,
                  conversation.id,
                  channelType,
                  createdOrder.extractedData,
                  customerImages
                );
                
                if (partialOrder && partialOrder.orderNumber) {
                  logger.info(`[ORDER CREATION] Order created successfully with partial data: ${partialOrder.orderNumber}`);
                  createdOrder = partialOrder; // Use the created order
                }
              } catch (partialError) {
                logger.error(`[ORDER CREATION] Failed to create order with partial data:`, partialError);
              }
            }
            
            // If still incomplete, ask for missing data
            if (createdOrder && createdOrder.incomplete) {
              const missingFieldsText = createdOrder.missingFields.join('، ');
              const incompleteMessage = shouldCreateLead 
                ? `⚠️ محتاج منك بعض البيانات عشان فريقنا يقدر يتواصل م\u0639\u0627\u0645�:
${createdOrder.missingFields.map(f => `â¢ ${f}`).join('\n')}

ممكن تبعتلي ${missingFieldsText}؟ 😊`
                : `⚠️ عذراً، لا يمكن إتمام الطلب حالياً. البيانات التالية ناقصة:
${createdOrder.missingFields.map(f => `â¢ ${f}`).join('\n')}

يرجى تزويدنا بـ${missingFieldsText} لإتمام الطلب.`;
              
              // Save the message asking for missing data
              await prisma.message.create({
                data: {
                  conversationId: conversation.id,
                  role: 'ASSISTANT',
                  content: incompleteMessage,
                  metadata: JSON.stringify({ 
                    type: 'order_incomplete',
                    missingFields: createdOrder.missingFields,
                    extractedData: createdOrder.extractedData
                  })
                }
              });

              logger.info(`Order incomplete for conversation ${conversation.id}. Missing: ${missingFieldsText}`);
              
              return {
                success: true,
                conversationId: conversation.id,
                message: incompleteMessage,
                tokens: tokensUsed,
                cached: false,
                chunksUsed,
                responseTime,
                orderIncomplete: true,
                missingFields: createdOrder.missingFields
              };
            }
          }

          // Log order creation status
          logger.info(`[ORDER CREATION] Final check:`, {
            hasOrder: !!createdOrder,
            hasOrderNumber: !!createdOrder?.orderNumber,
            isIncomplete: createdOrder?.incomplete,
            orderId: createdOrder?.id,
            orderNumber: createdOrder?.orderNumber
          });

          if (createdOrder && createdOrder.orderNumber) {
            logger.info(`[ORDER CREATION] â ${isServiceSales ? 'Lead' : 'Order'} created successfully: ${createdOrder.orderNumber} (ID: ${createdOrder.id})`);
            
            // Get order with product image from items
            const orderItems = typeof createdOrder.items === 'string' 
              ? JSON.parse(createdOrder.items) 
              : createdOrder.items;
            
            // Extract product image from items
            const productImage = orderItems.length > 0 && orderItems[0].image 
              ? orderItems[0].image 
              : null;
            
            // Send webhook to all channels with order data including product image
            try {
              const { deliverWebhook } = await import('../routes/webhook.routes.js');
              await deliverWebhook(companyId, shouldCreateLead ? 'lead.created' : 'order.created', {
                [shouldCreateLead ? 'lead' : 'order']: {
                  id: createdOrder.id,
                  orderNumber: createdOrder.orderNumber,
                  customerName: createdOrder.customerName,
                  customerEmail: createdOrder.customerEmail,
                  customerPhone: createdOrder.customerPhone,
                  customerAddress: createdOrder.customerAddress,
                  items: orderItems,
                  productImage: productImage, // Include product image
                  subtotal: createdOrder.subtotal.toString(),
                  tax: createdOrder.tax.toString(),
                  shipping: createdOrder.shipping.toString(),
                  total: createdOrder.total.toString(),
                  currency: createdOrder.currency,
                  status: createdOrder.status,
                  notes: createdOrder.notes,
                  createdAt: createdOrder.createdAt,
                  channelType: channelType,
                  isLead: shouldCreateLead
                }
              });
              logger.info(`Webhook sent for ${shouldCreateLead ? 'lead' : 'order'} ${createdOrder.orderNumber}`);
            } catch (webhookError) {
              logger.error('Error sending webhook for order:', webhookError);
              // Don't fail the order creation if webhook fails
            }
            
            // Check if confirmation was already sent (avoid duplicate messages)
            const confirmationType = shouldCreateLead ? 'lead_confirmation' : 'orderId';
            const existingConfirmation = await prisma.message.findFirst({
              where: {
                conversationId: conversation.id,
                role: 'ASSISTANT',
                metadata: {
                  contains: shouldCreateLead ? '"type":"lead_confirmation"' : `"orderId":"${createdOrder.id}"`
                }
              }
            });

            if (!existingConfirmation) {
              // Send appropriate confirmation based on company type
              if (shouldCreateLead) {
                await this.sendLeadConfirmation(
                  companyId,
                  conversation.id,
                  createdOrder,
                  channelType
                );
              } else {
                await this.sendOrderConfirmation(
                  companyId,
                  conversation.id,
                  createdOrder,
                  channelType
                );
              }
            } else {
              logger.info(`${shouldCreateLead ? 'Lead' : 'Order'} confirmation already sent, skipping duplicate`);
            }

            // Update conversation state to allow new orders
            try {
              const state = await conversationStateManager.getOrCreateState(
                companyId,
                conversation.id,
                conversation.userIdentifier,
                channelType
              );
              await conversationStateManager.completeOrder(state.id, createdOrder.id);
            } catch (stateError) {
              logger.error('Error updating conversation state:', stateError);
            }

            // Learn from this order conversation - extract knowledge automatically
            try {
              await this.learnFromOrderConversation(companyId, conversation.id, createdOrder);
            } catch (learnError) {
              logger.error('Error learning from order conversation:', learnError);
              // Don't fail order creation if learning fails
            }

            // Update assistant message to include order number only if not already included
            let updatedMessage = assistantMessage;
            if (!assistantMessage.includes(createdOrder.orderNumber)) {
              updatedMessage = `${assistantMessage}\n\n🆔 رقم الطلب: ${createdOrder.orderNumber}`;
              
              // Update the saved message
              await prisma.message.updateMany({
                where: {
                  conversationId: conversation.id,
                  role: 'ASSISTANT',
                  content: assistantMessage,
                  createdAt: {
                    gte: new Date(Date.now() - 10000) // Only update recent messages (last 10 seconds)
                  }
                },
                data: {
                  content: updatedMessage
                }
              });
            }

            logger.info(`Order ${createdOrder.orderNumber} created and confirmation sent`);
            
            // Return the confirmation message instead of the AI response
            // This ensures the customer gets the order number immediately
            const confirmationMessage = await prisma.message.findFirst({
              where: {
                conversationId: conversation.id,
                role: 'ASSISTANT',
                metadata: {
                  contains: `"orderId":"${createdOrder.id}"`
                }
              },
              orderBy: { createdAt: 'desc' }
            });

            const finalMessage = confirmationMessage 
              ? confirmationMessage.content 
              : updatedMessage;
            
            return {
              success: true,
              conversationId: conversation.id,
              message: finalMessage,
              tokens: tokensUsed,
              cached: false,
              chunksUsed,
              responseTime,
              orderCreated: true,
              orderNumber: createdOrder.orderNumber,
              orderId: createdOrder.id
            };
          } else {
            logger.error(`[ORDER CREATION] â Order creation returned null or incomplete!`, {
              hasOrder: !!createdOrder,
              isIncomplete: createdOrder?.incomplete,
              missingFields: createdOrder?.missingFields,
              extractedData: createdOrder?.extractedData,
              conversationId: conversation.id
            });
          }
          } // End of else block for recentOrder check
        } catch (orderError) {
          logger.error('Error creating order automatically:', {
            error: orderError.message,
            stack: orderError.stack,
            conversationId: conversation.id
          });
          
          // If order creation failed but user confirmed, try to show helpful message
          if (explicitConfirmation) {
            const errorMessage = `عذراً، حدث خطأ في إنشاء الطلب. يرجى المحاولة مرة أخرى أو التواصل مع خدمة العملاء.\n\n${assistantMessage}`;
            
            // Save error message
            await prisma.message.create({
              data: {
                conversationId: conversation.id,
                role: 'ASSISTANT',
                content: errorMessage,
                metadata: JSON.stringify({ type: 'order_creation_error', error: orderError.message })
              }
            });
            
            return {
              success: true,
              conversationId: conversation.id,
              message: errorMessage,
              tokens: tokensUsed,
              cached: false,
              chunksUsed,
              responseTime,
              orderCreated: false,
              error: orderError.message
            };
          }
          // Continue with normal response even if order creation fails
        }
      } else {
        if (explicitConfirmation) {
          logger.warn(`Order confirmation detected but order creation was not triggered for conversation ${conversation.id}`);
          logger.warn(`User message: "${message}", explicitConfirmation: ${explicitConfirmation}`);
        }
      }

      const returnPayload = {
        success: true,
        conversationId: conversation.id,
        message: finalAssistantMessage || assistantMessage, // Use finalAssistantMessage if product link was added
        tokens: tokensUsed,
        cached: false,
        chunksUsed,
        responseTime,
        voiceUrl: voiceUrl || null,
        voiceDuration: voiceDuration || null,
        isVoice: !!voiceUrl,
      };
      // When deferSaveAssistantMessage (e.g. WhatsApp): caller saves ASSISTANT after successful send; include metadata for that
      if (deferSaveAssistantMessage) {
        returnPayload.assistantMessageMetadata = {
          metadata: messageMetadata,
          voiceUrl: voiceUrl || null,
          voiceDuration: voiceDuration || null,
        };
      }
      return returnPayload;
    } catch (error) {
      logger.error('AI Service Error:', error);
      
      // Handle specific OpenAI errors
      if (error.code === 'insufficient_quota') {
        throw new Error('OpenAI API quota exceeded. Please check your billing.');
      }
      
      if (error.code === 'invalid_api_key') {
        throw new Error('Invalid OpenAI API key.');
      }

      throw error;
    }
  }

  /**
   * Save assistant message to DB after successful channel send (e.g. WhatsApp).
   * Used when generateResponse was called with deferSaveAssistantMessage: true.
   */
  async saveAssistantMessage(conversationId, { content, tokens = 0, metadata = {}, isVoice = false, voiceUrl = null, voiceDuration = null }) {
    await prisma.$transaction([
      prisma.message.create({
        data: {
          conversationId,
          role: 'ASSISTANT',
          content,
          tokens,
          metadata: typeof metadata === 'string' ? metadata : JSON.stringify(metadata || {}),
          isVoice: !!isVoice,
          voiceUrl: voiceUrl || null,
          voiceDuration: voiceDuration || null,
        },
      }),
      prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      }),
    ]);
  }

  /**
   * Preview chat (for testing in dashboard)
   * For service-based sales companies, this now supports lead collection
   */
  async previewChat({
    companyId,
    message,
    history = [],
    sessionId = null,
  }) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new Error('Company not found');
    }

    // For service-based sales companies, use the full generateResponse flow
    // This enables lead collection from preview chat
    if (this.isServiceSalesCompany(company)) {
      logger.info(`Preview chat for service-sales company ${companyId} - using full flow with lead support`);
      
      const userIdentifier = sessionId || `preview_${Date.now()}`;
      
      const result = await this.generateResponse({
        companyId,
        userIdentifier,
        message,
        channelType: 'WEB',
      });

      return {
        message: result.message,
        tokens: result.tokens || 0,
        conversationId: result.conversationId,
        leadCreated: result.orderCreated,
        leadNumber: result.orderNumber,
        leadIncomplete: result.orderIncomplete,
        missingFields: result.missingFields,
      };
    }

    // For regular companies, use the simple preview flow
    const client = this.getClient(company);
    const systemPrompt = await this.buildSystemPrompt(company);

    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.map(h => ({
        role: h.role.toLowerCase(),
        content: h.content,
      })),
      { role: 'user', content: message },
    ];

    // Calculate max_tokens: cap at 1200
    const maxTokensSetting = company.aiMaxTokens || 1024;
    const maxTokens = Math.min(maxTokensSetting, 1200); // Cap at 1200 tokens per message

    // FORCED MODEL: gpt-4o-mini for entire platform
    const completion = await client.chat.completions.create({
      model: 'gpt-4o-mini', // Always use gpt-4o-mini
      messages,
      temperature: company.aiTemperature || 0.7,
      max_tokens: maxTokens, // Limited to 1200 tokens max
    });

    return {
      message: completion.choices[0]?.message?.content || '',
      tokens: completion.usage?.total_tokens || 0,
    };
  }

  /**
   * Extract order information from conversation using AI
   * STRICT: Requires complete customer data before allowing order creation
   */
  async extractOrderInfo(company, conversationId) {
    try {
      // Get recent conversation history (ignore stale orders)
      const messages = await this.getRecentMessagesForExtraction(conversationId);

      if (messages.length === 0) {
        logger.warn(`No messages found for conversation ${conversationId}`);
        return null;
      }

      // Find images in conversation (from metadata or content)
      const imageUrls = [];
      for (const msg of messages) {
        if (msg.metadata) {
          try {
            const metadata = JSON.parse(msg.metadata);
            // Check multiple possible image URL fields
            const possibleImageUrl = metadata.imageUrl || 
                                    metadata.image_url || 
                                    metadata.image || 
                                    metadata.mediaInfo?.url ||
                                    metadata.mediaInfo?.imageUrl ||
                                    metadata.mediaInfo?.analysis;
            
            if (possibleImageUrl) {
              // Accept data URLs, http/https URLs, or base64 images
              if (typeof possibleImageUrl === 'string' && 
                  (possibleImageUrl.startsWith('data:image') || 
                   possibleImageUrl.startsWith('http://') || 
                   possibleImageUrl.startsWith('https://') ||
                   possibleImageUrl.startsWith('/') ||
                   possibleImageUrl.length > 100)) { // Likely base64
                imageUrls.push(possibleImageUrl);
              }
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      }

      // Build conversation context
      const conversationText = messages
        .map(msg => `${msg.role}: ${msg.content}`)
        .join('\n');

      const client = this.getClient(company);

      // Get products from database to match against
      const products = await prisma.product.findMany({
        where: {
          companyId: company.id,
          inStock: true
        },
        take: 20
      });

      const productsList = products.map(p => `- ${p.title} (${p.price} ${p.currency})`).join('\n');

      // Use AI to extract order information with STRICT requirements
      const extractionPrompt = `من المحادثة التالية، استخرج معلومات الطلب إذا كانت موجودة. أجب بصيغة JSON فقط بدون أي نص إضافي.

⚠️ قواعد صارمة جداً:
1. hasCompleteOrder = true فقط إذا توفرت جميع البيانات التالية:
   - رقم هاتف صالح (مصري: يبدأ بـ 01 ويتكون من 11 رقم)
   - عنوان واضح (ليس فقط مدينة، يجب أن يتضمن تفاصيل)
   - منتج واحد على الأقل مع \u0633\u0639\u0631
   - اسم العميل (اختياري لكن مفضل)

2. لا تضع hasCompleteOrder = true إذا كانت أي من البيانات المطلوبة ناقصة أو غير واضحة

3. استخرج البيانات بدقة:
   - رقم الهاتف: يجب أن يكون كامل (مثل: 01113988835)
   - العنوان: يجب أن يكون تفصيلي (الشارع، المنطقة، المدينة)
   - المنتج: استخدم الاسم الفعلي من قائمة المنتجات إذا وجد

⚠️ مهم جداً - ال\u0633\u0639\u0631:
   - استخدم ال\u0633\u0639\u0631 من قائمة المنتجات المتاحة أدناه فقط
   - لا \u062a\u062e\u062a\u0631\u0639 أو تقدر أي \u0633\u0639\u0631 من نفسك
   - إذا لم تجد ال\u0633\u0639\u0631 في قائمة المنتجات، اتركه 0

المنتجات المتاحة مع أس\u0639\u0627\u0631\u0641�ا الحقيقية:
${productsList || 'لا توجد منتجات محددة'}

أجب بهذا الشكل فقط:
{
  "hasCompleteOrder": true/false,
  "missingFields": ["قائمة الحقول الناقصة إذا كان hasCompleteOrder = false"],
  "customerName": "اسم العميل أو null",
  "customerPhone": "رقم الهاتف الكامل أو null",
  "customerEmail": "البريد الإلكتروني أو null",
  "customerAddress": "العنوان الكامل والتفصيلي أو null",
  "items": [
    {
      "name": "اسم المنتج",
      "quantity": 1,
      "price": 0.00,
      "image": "رابط الصورة أو null"
    }
  ],
  "notes": "ملاحظات إضافية أو null",
  "productImage": "رابط صورة المنتج أو null"
}

المحادثة:
${conversationText}`;

      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'أنت مساعد لاستخراج معلومات الطلبات من المحادثات. كن صارماً جداً في التحقق من اكتمال البيانات. أجب بصيغة JSON فقط.'
          },
          {
            role: 'user',
            content: extractionPrompt
          }
        ],
        temperature: 0.2, // Lower temperature for more consistent extraction
        max_tokens: 1000,
      });

      const content = response.choices[0]?.message?.content || '{}';
      
      // Try to parse JSON (might be wrapped in markdown code blocks)
      let orderInfo;
      try {
        // Remove markdown code blocks if present
        const jsonMatch = content.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || [null, content];
        orderInfo = JSON.parse(jsonMatch[1] || content);
      } catch (parseError) {
        logger.error('Failed to parse order extraction JSON:', parseError);
        return null;
      }

      // Add ALL product images found in the conversation
      if (imageUrls.length > 0) {
        // Store all images - not just the last one
        orderInfo.allImages = imageUrls;
        // Use the last image (most recent) as the primary product image
        orderInfo.productImage = imageUrls[imageUrls.length - 1];
        
        // Distribute images to items if items don't have images
        // If we have multiple items and multiple images, try to match them
        if (orderInfo.items && orderInfo.items.length > 0) {
          for (let i = 0; i < orderInfo.items.length; i++) {
            if (!orderInfo.items[i].image && imageUrls[i]) {
              // Assign image to item in order they were sent
              orderInfo.items[i].image = imageUrls[i];
            }
          }
          // If first item still has no image, use the most recent one
          if (!orderInfo.items[0].image) {
            orderInfo.items[0].image = orderInfo.productImage;
          }
        }
        
        logger.info(`Found ${imageUrls.length} images in conversation for order`);
      }

      logger.info(`Extracted order info:`, {
        hasCompleteOrder: orderInfo.hasCompleteOrder,
        missingFields: orderInfo.missingFields,
        hasName: !!orderInfo.customerName,
        hasPhone: !!orderInfo.customerPhone,
        hasAddress: !!orderInfo.customerAddress,
        itemsCount: orderInfo.items?.length || 0,
        hasImage: !!orderInfo.productImage
      });

      // Validation: Check required fields with flexible phone validation
      // Phone: Egyptian format (01XXXXXXXXX) - allow spaces and dashes
      const cleanPhone = orderInfo.customerPhone ? orderInfo.customerPhone.replace(/[\s\-\.]/g, '') : '';
      const hasValidPhone = cleanPhone && (
        /^01[0125][0-9]{8}$/.test(cleanPhone) || // Standard Egyptian mobile
        /^02[0-9]{8,9}$/.test(cleanPhone) ||     // Egyptian landline
        /^\+201[0125][0-9]{8}$/.test(cleanPhone) || // With country code
        /^201[0125][0-9]{8}$/.test(cleanPhone) || // Country code without +
        (cleanPhone.length >= 10 && cleanPhone.length <= 15 && /^[0-9+]+$/.test(cleanPhone)) // Flexible international
      );
      
      // Address: More lenient - accept Arabic text with at least 5 characters
      const hasValidAddress = orderInfo.customerAddress && 
                             orderInfo.customerAddress.trim().length >= 5;
      
      const hasItems = orderInfo.items && 
                      orderInfo.items.length > 0 && 
                      orderInfo.items[0].name;

      logger.info(`[ORDER VALIDATION] Phone: ${cleanPhone} (valid: ${hasValidPhone}), Address length: ${orderInfo.customerAddress?.length || 0} (valid: ${hasValidAddress}), Items: ${orderInfo.items?.length || 0} (valid: ${hasItems})`);

      // IMPORTANT: If all required fields are valid, mark order as complete
      // This overrides AI's decision if all data is actually present
      if (hasValidPhone && hasValidAddress && hasItems) {
        orderInfo.hasCompleteOrder = true;
        orderInfo.missingFields = [];
        logger.info(`[ORDER VALIDATION] All required fields valid - marking order as complete!`);
        
        // Clean up the phone number
        orderInfo.customerPhone = cleanPhone;
        
        // Set default name if missing
        if (!orderInfo.customerName || orderInfo.customerName === 'null') {
          orderInfo.customerName = 'عميل';
        }
      }

      if (!hasValidPhone) {
        logger.warn(`Invalid or missing phone number: ${orderInfo.customerPhone} -> ${cleanPhone}`);
        orderInfo.hasCompleteOrder = false;
        orderInfo.missingFields = orderInfo.missingFields || [];
        if (!orderInfo.missingFields.includes('رقم الهاتف')) {
          orderInfo.missingFields.push('رقم الهاتف');
        }
      }

      if (!hasValidAddress) {
        logger.warn(`Invalid or missing address: ${orderInfo.customerAddress}`);
        orderInfo.hasCompleteOrder = false;
        orderInfo.missingFields = orderInfo.missingFields || [];
        if (!orderInfo.missingFields.includes('العنوان')) {
          orderInfo.missingFields.push('العنوان');
        }
      }

      if (!hasItems) {
        logger.warn(`Invalid or missing items: ${JSON.stringify(orderInfo.items)}`);
        orderInfo.hasCompleteOrder = false;
        orderInfo.missingFields = orderInfo.missingFields || [];
        if (!orderInfo.missingFields.includes('المنتج')) {
          orderInfo.missingFields.push('المنتج');
        }
      }

      // If complete, set default name if missing
      if (orderInfo.hasCompleteOrder && hasValidPhone && hasValidAddress && hasItems) {
        if (!orderInfo.customerName) {
          orderInfo.customerName = 'عميل';
        }
        // Clean phone number
        orderInfo.customerPhone = orderInfo.customerPhone.replace(/\s/g, '');
        
        // IMPORTANT: Match products with actual database prices
        // Don't trust AI-extracted prices, always use real product prices
        if (orderInfo.items && orderInfo.items.length > 0) {
          for (let i = 0; i < orderInfo.items.length; i++) {
            const item = orderInfo.items[i];
            const itemName = item.name?.toLowerCase()?.trim();
            
            if (itemName) {
              // Search for matching product in database (MySQL - no case insensitive mode)
              // Priority: 1. Exact match, 2. Full name contains, 3. Partial match
              let matchingProduct = null;
              
              // First try exact match (equals)
              matchingProduct = await prisma.product.findFirst({
                where: {
                  companyId: company.id,
                  inStock: true,
                  title: { equals: item.name }
                }
              });
              
              // If no exact match, try contains with full name (more specific first)
              if (!matchingProduct) {
                matchingProduct = await prisma.product.findFirst({
                  where: {
                    companyId: company.id,
                    inStock: true,
                    title: { contains: item.name }
                  }
                });
              }
              
              // If still no match, try lowercase
              if (!matchingProduct) {
                matchingProduct = await prisma.product.findFirst({
                  where: {
                    companyId: company.id,
                    inStock: true,
                    title: { contains: itemName }
                  }
                });
              }
              
              // Last resort: partial match with first word only
              if (!matchingProduct && itemName.includes(' ')) {
                const firstWord = itemName.split(' ')[0];
                if (firstWord.length >= 3) {
                  matchingProduct = await prisma.product.findFirst({
                    where: {
                      companyId: company.id,
                      inStock: true,
                      title: { contains: firstWord }
                    }
                  });
                }
              }
              
              if (matchingProduct) {
                // Use the REAL price from database
                const realPrice = parseFloat(matchingProduct.price) || 0;
                logger.info(`Product matched: "${item.name}" -> "${matchingProduct.title}" with REAL price: ${realPrice} ${matchingProduct.currency}`);
                
                orderInfo.items[i].price = realPrice;
                orderInfo.items[i].name = matchingProduct.title; // Use exact product name
                orderInfo.items[i].productId = matchingProduct.id;
                orderInfo.items[i].image = matchingProduct.image || item.image;
              } else {
                // Try to find in knowledge base as fallback (MySQL - no case insensitive mode)
                const kbEntry = await prisma.knowledgeBase.findFirst({
                  where: {
                    companyId: company.id,
                    OR: [
                      { title: { contains: itemName } },
                      { content: { contains: itemName } }
                    ]
                  }
                });
                
                if (kbEntry) {
                  // Try to extract price from knowledge base content
                  const priceMatch = kbEntry.content?.match(/(\d+(?:,\d+)?(?:\.\d+)?)\s*(?:جنيه|EGP|LE|ج\.م|جم)/i);
                  if (priceMatch) {
                    const kbPrice = parseFloat(priceMatch[1].replace(',', ''));
                    logger.info(`Price found in KB for "${item.name}": ${kbPrice}`);
                    orderInfo.items[i].price = kbPrice;
                  } else {
                    logger.warn(`No price found for "${item.name}" in products or KB - keeping AI price: ${item.price}`);
                  }
                } else {
                  logger.warn(`Product "${item.name}" not found in database or KB - keeping AI price: ${item.price}`);
                }
              }
            }
          }
        }
        
        logger.info(`Order info is complete and validated with real prices`);
        return orderInfo;
      }

      // Return incomplete info for debugging but mark as not complete
      logger.warn(`Order info incomplete. Missing: ${orderInfo.missingFields?.join(', ') || 'unknown'}`);
      return orderInfo; // Return with hasCompleteOrder = false
    } catch (error) {
      logger.error('Error extracting order info:', error);
      return null;
    }
  }

  /**
   * Create order from conversation automatically
   * IMPORTANT: Only creates order if ALL required data is present
   * Now uses new modular order handler when feature flag is enabled
   */
  async createOrderFromConversation(companyId, conversationId, channelType, additionalImages = []) {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      // Payment validation will be done after extracting order info
      // to check product-level requirements

      // Check if new order flow is enabled for this company
      const useNewOrderFlow = isFeatureEnabled('ENABLE_NEW_ORDER_FLOW', companyId);
      
      if (useNewOrderFlow) {
        logger.info(`[ORDER CREATION] Using NEW order handler for company ${companyId}`);
        return await this.createOrderWithNewHandler(companyId, conversationId, channelType, additionalImages);
      }

      // Extract order information from ALL conversation messages
      logger.info(`[ORDER CREATION] Starting extraction for conversation ${conversationId}`);
      const orderInfo = await this.extractOrderInfo(company, conversationId);
      
      logger.info(`[ORDER CREATION] Extraction result:`, {
        hasCompleteOrder: orderInfo?.hasCompleteOrder,
        hasName: !!orderInfo?.customerName,
        hasPhone: !!orderInfo?.customerPhone,
        hasAddress: !!orderInfo?.customerAddress,
        itemsCount: orderInfo?.items?.length || 0,
        missingFields: orderInfo?.missingFields || []
      });

      // Get conversation to get user identifier
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // FALLBACK: If extraction failed, try to get data from recent order summary message
      let effectiveOrderInfo = orderInfo;
      if (!effectiveOrderInfo || !effectiveOrderInfo.hasCompleteOrder) {
        logger.info(`[ORDER CREATION] Primary extraction failed, trying fallback from recent messages...`);
        
        // Look for recent messages with order data in metadata (from when bot showed summary)
        const recentOrderSummary = await prisma.message.findFirst({
          where: {
            conversationId,
            role: 'ASSISTANT',
            OR: [
              { metadata: { contains: '"type":"order_auto_created"' } },
              { metadata: { contains: '"orderInfo"' } },
              { content: { contains: 'رقم التليفون' } }
            ],
            createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } // Last 30 minutes
          },
          orderBy: { createdAt: 'desc' }
        });

        if (recentOrderSummary) {
          logger.info(`[ORDER CREATION] Found recent order summary message`);
          try {
            const metadata = JSON.parse(recentOrderSummary.metadata || '{}');
            if (metadata.orderInfo) {
              effectiveOrderInfo = {
                hasCompleteOrder: true,
                ...metadata.orderInfo
              };
              logger.info(`[ORDER CREATION] Retrieved order info from metadata`);
            }
          } catch (e) {
            logger.warn(`[ORDER CREATION] Could not parse summary metadata`);
          }
        }

        // SECOND FALLBACK: Extract directly from recent user messages
        if (!effectiveOrderInfo || !effectiveOrderInfo.customerPhone) {
          logger.info(`[ORDER CREATION] Trying direct extraction from messages...`);
          const recentMessages = await prisma.message.findMany({
            where: { conversationId, role: 'USER' },
            orderBy: { createdAt: 'desc' },
            take: 20
          });

          // Try to extract phone, name, address from messages
          const allContent = recentMessages.map(m => m.content).join(' ');
          
          // Extract phone number
          const phoneMatch = allContent.match(/01[0125][0-9]{8}/);
          const extractedPhone = phoneMatch ? phoneMatch[0] : null;
          
          // Extract name (look for Arabic name patterns after "اسم" or "اسمي")
          const nameMatch = allContent.match(/(?:اسم[يى]?\s*[:=]?\s*|الاسم\s*[:=]?\s*)([^\n\d]{2,30})/i);
          const extractedName = nameMatch ? nameMatch[1].trim() : null;
          
          // Extract address (look for patterns after "عنوان" or street numbers)
          const addressMatch = allContent.match(/(?:عنوان[ي]?\s*[:=]?\s*|العنوان\s*[:=]?\s*)([^\n]{5,100})/i) ||
                              allContent.match(/(\d{1,3}\s+[^\n\d]{5,50}(?:شارع|ش\.|حي|مصر|القاهرة|الجيزة)[^\n]{0,50})/i);
          const extractedAddress = addressMatch ? addressMatch[1].trim() : null;

          // Get product info from AI response
          const botMessages = await prisma.message.findMany({
            where: { conversationId, role: 'ASSISTANT' },
            orderBy: { createdAt: 'desc' },
            take: 10
          });
          
          let extractedProduct = null;
          for (const msg of botMessages) {
            const productMatch = msg.content.match(/\*\*(?:المنتج|المنتجات?)[:]*\*\*\s*[:=]?\s*([^\n*]+)/i) ||
                                msg.content.match(/(?:المنتج|منتج)\s*[:=]?\s*([^\n]{2,50})/i);
            if (productMatch) {
              extractedProduct = productMatch[1].trim();
              break;
            }
          }

          if (extractedPhone) {
            effectiveOrderInfo = {
              hasCompleteOrder: !!(extractedPhone && extractedAddress),
              customerName: extractedName || orderInfo?.customerName || 'عميل',
              customerPhone: extractedPhone,
              customerAddress: extractedAddress || orderInfo?.customerAddress,
              items: extractedProduct ? [{ name: extractedProduct, quantity: 1, price: 0 }] : (orderInfo?.items || []),
              missingFields: []
            };
            logger.info(`[ORDER CREATION] Extracted from messages:`, effectiveOrderInfo);
          }
        }
      }

      if (!effectiveOrderInfo) {
        logger.warn(`[ORDER CREATION] All extraction methods failed for conversation ${conversationId}`);
        return { incomplete: true, missingFields: ['لم يتم استخراج بيانات الطلب'] };
      }

      // Get cached customer details if available (for repeated orders)
      const cachedDetails = await conversationStateManager.getCachedCustomerDetails(
        companyId, 
        conversation.userIdentifier
      );
      
      // Merge cached details with extracted info (extracted takes precedence)
      const customerName = effectiveOrderInfo.customerName || cachedDetails?.name || 'عميل';
      const customerPhone = effectiveOrderInfo.customerPhone || cachedDetails?.phone;
      const customerEmail = effectiveOrderInfo.customerEmail || cachedDetails?.email || null;
      const customerAddress = effectiveOrderInfo.customerAddress || cachedDetails?.address || null;

      // Final validation: Check if we have minimum required data
      // Even if AI says incomplete, if we have phone + address + items, create the order
      // FLEXIBLE phone validation - accept various formats
      const cleanPhone = customerPhone ? customerPhone.replace(/[\s\-\.]/g, '') : '';
      const hasPhone = cleanPhone && (
        /^01[0125][0-9]{8}$/.test(cleanPhone) ||       // Standard Egyptian mobile
        /^02[0-9]{8,9}$/.test(cleanPhone) ||            // Egyptian landline
        /^\+201[0125][0-9]{8}$/.test(cleanPhone) ||     // With country code +20
        /^201[0125][0-9]{8}$/.test(cleanPhone) ||       // Country code without +
        (cleanPhone.length >= 10 && cleanPhone.length <= 15 && /^[0-9+]+$/.test(cleanPhone)) // Flexible international
      );
      // More lenient address validation - accept Arabic text with at least 5 characters
      const hasAddress = customerAddress && customerAddress.trim().length >= 5;
      const hasItems = effectiveOrderInfo.items && effectiveOrderInfo.items.length > 0 && effectiveOrderInfo.items[0].name;

      logger.info(`[ORDER CREATION] Data validation:`, {
        hasPhone,
        hasAddress,
        hasItems,
        phone: customerPhone,
        addressLength: customerAddress?.length || 0,
        itemsCount: effectiveOrderInfo.items?.length || 0
      });

      // If we have minimum required data, proceed even if AI marked as incomplete
      if (!hasPhone) {
        logger.warn(`Cannot create order without valid phone number for conversation ${conversationId}`);
        return { incomplete: true, missingFields: ['رقم الهاتف'] };
      }

      if (!hasAddress) {
        logger.warn(`Cannot create order without address for conversation ${conversationId}`);
        return { incomplete: true, missingFields: ['العنوان'] };
      }

      if (!hasItems) {
        logger.warn(`Cannot create order without items for conversation ${conversationId}`);
        return { incomplete: true, missingFields: ['المنتج'] };
      }

      // Check if there's already a recent order from this conversation to avoid duplicates
      const recentOrder = await prisma.order.findFirst({
        where: {
          conversations: { some: { id: conversationId } },
          createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) } // Last 5 minutes
        }
      });

      if (recentOrder) {
        logger.info(`Recent order ${recentOrder.orderNumber} already exists for conversation ${conversationId}`);
        return recentOrder;
      }

      // Process items: match with database products and filter invalid items
      let items = effectiveOrderInfo.items || [];
      
      // Filter out items with zero price or zero quantity BEFORE processing
      items = items.filter(item => {
        const price = parseFloat(item.price) || 0;
        const quantity = parseInt(item.quantity) || 0;
        const hasName = item.name && item.name.trim().length > 0;
        return price > 0 && quantity > 0 && hasName;
      });

      if (items.length === 0) {
        logger.warn(`[ORDER CREATION] No valid items found after filtering`);
        return { incomplete: true, missingFields: ['المنتج'] };
      }

      // Match products with database to get real prices (similar to createOrderHandler)
      const processedItems = [];
      for (const item of items) {
        const itemName = item.name?.toLowerCase()?.trim();
        if (!itemName) continue;

        // Search for matching product
        const matchingProduct = await prisma.product.findFirst({
          where: {
            companyId,
            inStock: true,
            OR: [
              { title: { contains: itemName } },
              { title: { contains: item.name } },
            ],
          },
        });

        if (matchingProduct) {
          const finalPrice = parseFloat(matchingProduct.price) || 0;
          const finalQuantity = parseInt(item.quantity) || 1;
          
          if (finalPrice > 0 && finalQuantity > 0) {
            processedItems.push({
              name: matchingProduct.title,
              productId: matchingProduct.id,
              quantity: finalQuantity,
              price: finalPrice,
              image: item.image || matchingProduct.image || null,
              currency: matchingProduct.currency || 'EGP',
            });
          }
        } else {
          // Keep original item if no match, but only if price is valid
          const finalPrice = parseFloat(item.price) || 0;
          const finalQuantity = parseInt(item.quantity) || 1;
          
          if (finalPrice > 0 && finalQuantity > 0) {
            processedItems.push({
              name: item.name,
              quantity: finalQuantity,
              price: finalPrice,
              image: item.image || null,
            });
          }
        }
      }

      if (processedItems.length === 0) {
        logger.warn(`[ORDER CREATION] No valid processed items found`);
        return { incomplete: true, missingFields: ['المنتج'] };
      }

      // Add product image to items if available
      if (effectiveOrderInfo.productImage && processedItems.length > 0) {
        processedItems[0].image = effectiveOrderInfo.productImage;
      }
      
      // Calculate totals using processed items
      const subtotal = processedItems.reduce((sum, item) => sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1), 0);
      const tax = 0;
      const shipping = parseFloat(company.shippingFees || company.defaultShippingFee) || 0;
      const total = subtotal + tax + shipping;

      logger.info(`[ORDER CREATION] Calculated totals: subtotal=${subtotal}, shipping=${shipping}, total=${total} (${processedItems.length} items)`);

      // ===========================================
      // CRITICAL: Payment Validation Layer
      // ===========================================
      // Validate payment requirements BEFORE creating order
      const { paymentValidationService } = await import('./paymentValidation.service.js');
      const paymentValidation = await paymentValidationService.validatePaymentRequirements({
        companyId,
        conversationId,
        items: processedItems,
        customerImages: additionalImages,
      });

      if (!paymentValidation.valid) {
        logger.warn(`[ORDER VALIDATION] ❌ Payment validation failed in createOrderFromConversation - blocking order creation. Reason: ${paymentValidation.reason}`);
        return {
          incomplete: true,
          missingFields: paymentValidation.requiresTransferScreenshot ? ['سكرين شوت التحويل'] : ['الدفع'],
          paymentRequired: true,
          requiresTransferScreenshot: paymentValidation.requiresTransferScreenshot || false,
          message: paymentValidation.message || '⚠️ يجب التحقق من الدفع قبل تأكيد الطلب',
        };
      }

      logger.info(`[ORDER VALIDATION] ✅ Payment validation passed in createOrderFromConversation. Required: ${paymentValidation.paymentRequired}, Verified: ${paymentValidation.paymentVerified || false}`);

      // Generate order number
      const orderCount = await prisma.order.count({
        where: { companyId }
      });
      const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

      // Collect ALL customer images from conversation and state
      const allCustomerImages = [];
      const seenUrls = new Set();
      
      // Helper to add unique images
      const addUniqueImage = (url) => {
        if (url && typeof url === 'string' && !seenUrls.has(url)) {
          if (url.startsWith('data:image') || url.startsWith('http') || url.startsWith('/')) {
            seenUrls.add(url);
            allCustomerImages.push(url);
          }
        }
      };
      
      // Add images from order info (extracted product image)
      if (effectiveOrderInfo.productImage) {
        addUniqueImage(effectiveOrderInfo.productImage);
      }
      
      // Add images from items (each item may have its own image)
      if (items && Array.isArray(items)) {
        items.forEach(item => {
          if (item.image) addUniqueImage(item.image);
        });
      }
      
      // Get conversation state to collect stored images
      const state = await conversationStateManager.getOrCreateState(
        companyId,
        conversationId,
        conversation.userIdentifier,
        channelType
      );
      
      // Collect ALL images from conversation messages and state
      const stateImages = await conversationStateManager.collectAllOrderImages(conversationId, state?.id);
      stateImages.forEach(img => {
        addUniqueImage(typeof img === 'string' ? img : img.url);
      });
      
      // Add additional images passed in (from WhatsApp/Facebook handlers)
      if (additionalImages && Array.isArray(additionalImages)) {
        additionalImages.forEach(img => {
          addUniqueImage(typeof img === 'string' ? img : img.url);
        });
      }
      
      logger.info(`[ORDER CREATION] Collected ${allCustomerImages.length} total unique images`);

      // Create order with proper tracking
      logger.info(`[ORDER CREATION] Creating order with data:`, {
        orderNumber,
        customerName,
        customerPhone,
        customerAddress,
        itemsCount: items.length,
        subtotal,
        total,
        imagesCount: allCustomerImages.length
      });

      const order = await prisma.order.create({
        data: {
          companyId,
          orderNumber,
          customerName,
          customerEmail,
          customerPhone,
          customerAddress,
          items: JSON.stringify(processedItems), // Use processed items instead of raw items
          customerImages: allCustomerImages.length > 0 ? JSON.stringify(allCustomerImages) : null,
          subtotal: parseFloat(subtotal.toFixed(2)),
          tax: parseFloat(tax.toFixed(2)),
          shipping: parseFloat(shipping.toFixed(2)),
          total: parseFloat(total.toFixed(2)),
          currency: company.currency || 'EGP',
          channelType,
          userIdentifier: conversation.userIdentifier,
          notes: effectiveOrderInfo.notes || `طلب من ${channelType}`,
          status: 'PENDING',
          confirmedAt: new Date(), // Mark as confirmed since user explicitly confirmed
        }
      });

      logger.info(`[ORDER CREATION] Order created successfully: ${order.orderNumber} (ID: ${order.id})`);

      // Link conversation to order
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: order.id }
      });
      
      logger.info(`[ORDER CREATION] Conversation ${conversationId} linked to order ${order.id}`);

      // Update conversation state with customer details for future orders
      // (reusing state variable from image collection above)
      await conversationStateManager.updateCustomerDetails(state.id, {
        name: customerName,
        phone: customerPhone,
        email: customerEmail,
        address: customerAddress
      });

      logger.info(`Order created automatically: ${orderNumber} for conversation ${conversationId}, with ${allCustomerImages.length} images`);

      return order;
    } catch (error) {
      logger.error('Error creating order from conversation:', error);
      throw error;
    }
  }

  /**
   * Create order using the new modular order handler
   * This method uses the new orderStateMachine and createOrderHandler
   */
  async createOrderWithNewHandler(companyId, conversationId, channelType, additionalImages = []) {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Payment validation will be done in createOrderHandler
      // which is called below and already has payment validation

      // Extract order information using AI
      logger.info(`[NEW ORDER HANDLER] Starting extraction for conversation ${conversationId}`);
      const orderInfo = await this.extractOrderInfo(company, conversationId);

      if (!orderInfo) {
        logger.warn(`[NEW ORDER HANDLER] Failed to extract order info`);
        return { incomplete: true, missingFields: ['لم يتم استخراج بيانات الطلب'] };
      }

      // Prepare order data for the new handler
      const orderData = {
        name: orderInfo.customerName,
        customerName: orderInfo.customerName,
        phone: orderInfo.customerPhone,
        customerPhone: orderInfo.customerPhone,
        email: orderInfo.customerEmail,
        customerEmail: orderInfo.customerEmail,
        address: orderInfo.customerAddress,
        customerAddress: orderInfo.customerAddress,
        items: orderInfo.items || [],
        notes: orderInfo.notes,
        productImage: orderInfo.productImage,
      };

      // Use the new createOrderHandler
      const result = await createOrderHandler.handle({
        companyId,
        conversationId,
        userIdentifier: conversation.userIdentifier,
        channelType,
        orderData,
        customerImages: additionalImages,
      });

      logger.info(`[NEW ORDER HANDLER] Result:`, {
        status: result.status,
        orderNumber: result.orderNumber,
        missingFields: result.missingFields,
      });

      // Map result to match existing return format for backward compatibility
      if (result.status === ORDER_RESULT.SUCCESS) {
        // Send webhook
        try {
          const { deliverWebhook } = await import('../routes/webhook.routes.js');
          await deliverWebhook(companyId, 'order.created', {
            order: {
              id: result.order.id,
              orderNumber: result.orderNumber,
              customerName: result.order.customerName,
              customerPhone: result.order.customerPhone,
              customerAddress: result.order.customerAddress,
              items: result.items,
              productImage: orderInfo.productImage,
              subtotal: result.order.subtotal?.toString(),
              tax: result.order.tax?.toString(),
              shipping: result.order.shipping?.toString(),
              total: result.total?.toString(),
              currency: result.order.currency,
              status: result.order.status,
              notes: result.order.notes,
              createdAt: result.order.createdAt,
              channelType,
            }
          });
          logger.info(`[NEW ORDER HANDLER] Webhook delivered for order ${result.orderNumber}`);
        } catch (webhookError) {
          logger.error('[NEW ORDER HANDLER] Failed to deliver webhook:', webhookError);
        }

        return result.order;
      } else if (result.status === ORDER_RESULT.INCOMPLETE) {
        return {
          incomplete: true,
          missingFields: result.missingFields,
          extractedData: orderData,
        };
      } else if (result.status === ORDER_RESULT.DUPLICATE) {
        return result.order;
      } else {
        return {
          incomplete: true,
          missingFields: [result.message || 'خطأ في إنشاء الطلب'],
        };
      }
    } catch (error) {
      logger.error('[NEW ORDER HANDLER] Error:', error);
      throw error;
    }
  }

  /**
   * Create order with partial/extracted data (fallback when AI extraction is incomplete)
   */
  async createOrderWithPartialData(companyId, conversationId, channelType, extractedData, additionalImages = []) {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      const customerName = extractedData.name || 'عميل';
      const customerPhone = extractedData.phone;
      const customerAddress = extractedData.address;
      const items = extractedData.items || [];

      if (!customerPhone || !customerAddress || items.length === 0) {
        logger.warn(`[ORDER CREATION] Cannot create order with partial data - missing required fields`);
        return { incomplete: true, missingFields: [] };
      }

      // ===========================================
      // CRITICAL: Payment Validation Layer
      // ===========================================
      // Validate payment requirements BEFORE creating order
      const { paymentValidationService } = await import('./paymentValidation.service.js');
      const paymentValidation = await paymentValidationService.validatePaymentRequirements({
        companyId,
        conversationId,
        items: items,
        customerImages: additionalImages,
      });

      if (!paymentValidation.valid) {
        logger.warn(`[ORDER VALIDATION] ❌ Payment validation failed in createOrderWithPartialData - blocking order creation. Reason: ${paymentValidation.reason}`);
        throw new Error(`PAYMENT_REQUIRED: ${paymentValidation.message || 'يجب التحقق من الدفع قبل تأكيد الطلب'}`);
      }

      logger.info(`[ORDER VALIDATION] ✅ Payment validation passed in createOrderWithPartialData. Required: ${paymentValidation.paymentRequired}, Verified: ${paymentValidation.paymentVerified || false}`);

      // Calculate totals
      const subtotal = items.reduce((sum, item) => sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1), 0);
      const tax = 0;
      const shipping = 0;
      const total = subtotal + tax + shipping;

      // Generate order number
      const orderCount = await prisma.order.count({
        where: { companyId }
      });
      const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

      // Collect images
      const allCustomerImages = [...additionalImages];
      items.forEach(item => {
        if (item.image && !allCustomerImages.includes(item.image)) {
          allCustomerImages.push(item.image);
        }
      });

      logger.info(`[ORDER CREATION] Creating order with partial data:`, {
        orderNumber,
        customerName,
        customerPhone,
        itemsCount: items.length,
        total
      });

      const order = await prisma.order.create({
        data: {
          companyId,
          orderNumber,
          customerName,
          customerPhone,
          customerAddress,
          items: JSON.stringify(items),
          customerImages: allCustomerImages.length > 0 ? JSON.stringify(allCustomerImages) : null,
          subtotal,
          tax,
          shipping,
          total,
          channelType,
          userIdentifier: conversation.userIdentifier,
          notes: `طلب من ${channelType} (بيانات جزئية)`,
          status: 'PENDING',
          confirmedAt: new Date(),
        }
      });

      // Link conversation to order
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: order.id }
      });

      logger.info(`[ORDER CREATION] Order created with partial data: ${order.orderNumber} (ID: ${order.id})`);

      return order;
    } catch (error) {
      logger.error('Error creating order with partial data:', error);
      throw error;
    }
  }

  /**
   * Send order confirmation message to customer
   */
  async sendOrderConfirmation(companyId, conversationId, order, channelType) {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        return;
      }

      const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
      const itemsText = items.map(item => 
        `• ${item.name} (الكمية: ${item.quantity || 1} × ${order.currency || 'EGP'} ${item.price || 0})`
      ).join('\n');

      // Calculate subtotal and total for display
      const subtotal = items.reduce((sum, item) => sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1), 0);
      const shippingAmount = parseFloat(order.shipping) || 0;
      const taxAmount = parseFloat(order.tax) || 0;
      const totalAmount = parseFloat(order.total) || subtotal + shippingAmount + taxAmount;
      const currency = order.currency || 'EGP';

      // Check if product image exists in items
      const productImage = items.length > 0 && items[0].image ? items[0].image : null;

      let confirmationMessage = `✅ **تم تأكيد طلبك بنجاح!**

🆔 **رقم الطلب:** ${order.orderNumber}

📦 **المنتجات:**
${itemsText}

💰 **الإجمالي:**
- المبلغ: ${currency} ${subtotal.toFixed(2)}
${shippingAmount > 0 ? `- الشحن: ${currency} ${shippingAmount.toFixed(2)}` : '- الشحن: سيتم تأكيده لاحقاً'}
${taxAmount > 0 ? `- الضريبة: ${currency} ${taxAmount.toFixed(2)}` : ''}
- **الإجمالي النهائي: ${currency} ${totalAmount.toFixed(2)}**

👤 **بيانات العميل:**
- الاسم: ${order.customerName || 'غير محدد'}
- الهاتف: ${order.customerPhone}
${order.customerAddress ? `- العنوان: ${order.customerAddress}` : ''}`;

      // Add product image info if available
      if (productImage) {
        confirmationMessage += `\n\n📷 **صورة المنتج:** تم إرفاق صورة المنتج مع الطلب.`;
      }

      confirmationMessage += `\n\n✨ سيتم التواصل معك قريباً لتأكيد الشحن والدفع. شكراً لثقتك بنا!`;

      // Save confirmation message to conversation
      await prisma.message.create({
        data: {
          conversationId,
          role: 'ASSISTANT',
          content: confirmationMessage,
          metadata: JSON.stringify({ type: 'order_confirmation', orderId: order.id })
        }
      });

      // Don't send directly - let whatsapp/facebook services handle it via response.message
      logger.info(`Order confirmation prepared for order ${order.orderNumber}`);
    } catch (error) {
      logger.error('Error sending order confirmation:', error);
    }
  }

  /**
   * Clear client cache for a company
   */
  clearClientCache(companyId) {
    for (const [key] of this.clients) {
      if (key.startsWith(`${companyId}:`)) {
        this.clients.delete(key);
      }
    }
  }

  /**
   * Extract lead info from conversation (for service-based companies)
   * This is simpler than order extraction - only needs name and phone
   */
  async extractLeadInfo(company, conversationId) {
    try {
      const client = this.getClient(company);
      
      // Get recent conversation messages (avoid stale leads)
      const messages = await this.getRecentMessagesForExtraction(conversationId, 90);

      if (messages.length === 0) {
        return null;
      }

      const conversationText = messages.map(m => 
        `${m.role === 'USER' ? 'العميل' : 'البوت'}: ${m.content}`
      ).join('\n');

      const extractionPrompt = `من المحادثة التالية، استخرج بيانات العميل المهتم بالخدمة.
أجب بصيغة JSON فقط بدون أي نص إضافي.

قواعد:
1. hasCompleteLead = true فقط إذا توفرت البيانات التالية:
   - اسم العميل (حتى لو اسم أول فقط)
   - رقم هاتف صالح (مصري: يبدأ بـ 01 ويتكون من 11 رقم)

2. استخرج البيانات بدقة:
   - الاسم: أي اسم ذكره العميل
   - رقم الهاتف: يجب أن يكون كامل (مثل: 01113988835)

3. لا تتطلب عنوان أو منتجات - هذا طلب استفسار فقط

المحادثة:
${conversationText}

أجب بـ JSON:
{
  "hasCompleteLead": true/false,
  "customerName": "اسم العميل",
  "customerPhone": "رقم الهاتف",
  "notes": "ملاحظات إضافية من المحادثة",
  "missingFields": ["الحقول الناقصة"]
}`;

      const response = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'أنت مساعد لاستخراج بيانات العملاء المحتملين من المحادثات. أجب بـ JSON صالح فقط.'
          },
          {
            role: 'user',
            content: extractionPrompt
          }
        ],
        temperature: 0.1,
        max_tokens: 500,
      });

      const responseText = response.choices[0]?.message?.content || '{}';
      
      // Clean and parse JSON
      let cleanJson = responseText.trim();
      if (cleanJson.startsWith('```')) {
        cleanJson = cleanJson.replace(/```json?\n?/g, '').replace(/```$/g, '').trim();
      }
      
      const leadInfo = JSON.parse(cleanJson);

      // Validate phone number
      const hasValidPhone = leadInfo.customerPhone && 
                           /^01[0125][0-9]{8}$/.test(leadInfo.customerPhone.replace(/\s/g, ''));
      
      const hasName = leadInfo.customerName && leadInfo.customerName.length > 1;

      if (!hasValidPhone) {
        logger.warn(`Lead: Invalid or missing phone number: ${leadInfo.customerPhone}`);
        leadInfo.hasCompleteLead = false;
        leadInfo.missingFields = leadInfo.missingFields || [];
        if (!leadInfo.missingFields.includes('رقم الموبايل')) {
          leadInfo.missingFields.push('رقم الموبايل');
        }
      }

      if (!hasName) {
        logger.warn(`Lead: Missing customer name`);
        leadInfo.hasCompleteLead = false;
        leadInfo.missingFields = leadInfo.missingFields || [];
        if (!leadInfo.missingFields.includes('الاسم')) {
          leadInfo.missingFields.push('الاسم');
        }
      }

      // If complete, clean the phone number
      if (leadInfo.hasCompleteLead && hasValidPhone && hasName) {
        leadInfo.customerPhone = leadInfo.customerPhone.replace(/\s/g, '');
        logger.info(`Lead info complete: ${leadInfo.customerName} - ${leadInfo.customerPhone}`);
        return leadInfo;
      }

      logger.warn(`Lead info incomplete. Missing: ${leadInfo.missingFields?.join(', ') || 'unknown'}`);
      return leadInfo;
    } catch (error) {
      logger.error('Error extracting lead info:', error);
      return null;
    }
  }

  /**
   * Create lead/inquiry from conversation for service-based companies
   * This creates a simplified order for lead tracking
   */
  async createLeadFromConversation(companyId, conversationId, channelType) {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company) {
        throw new Error('Company not found');
      }

      // Extract lead information
      logger.info(`Attempting to extract lead info for conversation ${conversationId}`);
      const leadInfo = await this.extractLeadInfo(company, conversationId);

      if (!leadInfo) {
        logger.warn(`Failed to extract lead info for conversation ${conversationId}`);
        return null;
      }

      // Only proceed if lead is complete
      if (!leadInfo.hasCompleteLead) {
        logger.warn(`Lead info incomplete for conversation ${conversationId}. Missing: ${leadInfo.missingFields?.join(', ')}`);
        return {
          incomplete: true,
          missingFields: leadInfo.missingFields || [],
          extractedData: {
            name: leadInfo.customerName,
            phone: leadInfo.customerPhone
          }
        };
      }

      // Get conversation
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Check for recent lead to avoid duplicates
      const recentLead = await prisma.order.findFirst({
        where: {
          conversations: { some: { id: conversationId } },
          createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } // Last 10 minutes
        }
      });

      if (recentLead) {
        logger.info(`Recent lead ${recentLead.orderNumber} already exists for conversation ${conversationId}`);
        return recentLead;
      }

      // Generate lead number
      const leadCount = await prisma.order.count({
        where: { companyId }
      });
      const orderNumber = `LEAD-${Date.now().toString(36).toUpperCase()}-${(leadCount + 1).toString().padStart(4, '0')}`;

      // Create lead as order
      const lead = await prisma.order.create({
        data: {
          companyId,
          orderNumber,
          customerName: leadInfo.customerName,
          customerPhone: leadInfo.customerPhone,
          customerEmail: null,
          customerAddress: null,
          items: JSON.stringify([{
            name: 'طلب استفسار - موظف AI الذكي',
            quantity: 1,
            price: 0
          }]),
          subtotal: 0,
          tax: 0,
          shipping: 0,
          total: 0,
          channelType,
          userIdentifier: conversation.userIdentifier,
          notes: leadInfo.notes || `عميل محتمل من ${channelType} - مهتم بخدمة موظف AI الذكي`,
          status: 'PENDING',
          confirmedAt: new Date(),
        }
      });

      // Link conversation to lead
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: lead.id }
      });

      logger.info(`Lead created: ${orderNumber} for conversation ${conversationId}`);
      logger.info(`Lead details: ${leadInfo.customerName} - ${leadInfo.customerPhone}`);

      return lead;
    } catch (error) {
      logger.error('Error creating lead from conversation:', error);
      throw error;
    }
  }

  /**
   * Send lead confirmation message to customer
   */
  async sendLeadConfirmation(companyId, conversationId, lead, channelType) {
    try {
      const conversation = await prisma.conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        return;
      }

      const confirmationMessage = `✅ تم استلام بياناتك بنجاح!

🎉 شكراً لاهتمامك بخدمة موظف AI الذكي!

📋 بياناتك:
👤 الاسم: ${lead.customerName}
☎️ الموبايل: ${lead.customerPhone}

🚀 فريقنا هيتواصل م\u0639\u0627\u0645� قريباً جداً لمساعدتك في:
- شرح مميزات النظام
- المساعدة في إنشاء حسابك
- الإجابة على أي استفسارات

💡 في الانتظار، تقدر تزور موقعنا وتبدأ تجربتك المجانية:
ð ${getPublicAppBase()}

شكراً لثقتك! 🙏`;

      // Save confirmation message to conversation
      await prisma.message.create({
        data: {
          conversationId,
          role: 'ASSISTANT',
          content: confirmationMessage,
          metadata: JSON.stringify({ type: 'lead_confirmation', leadId: lead.id })
        }
      });

      // Don't send directly - let whatsapp/facebook services handle it via response.message
      logger.info(`Lead confirmation prepared for lead ${lead.orderNumber}`);
    } catch (error) {
      logger.error('Error sending lead confirmation:', error);
    }
  }

  /**
   * Check if company is a service-based sales company (for lead collection)
   */
  isServiceSalesCompany(company) {
    return company.businessType === 'services' && company.botGoalType === 'sales';
  }

  /**
   * Check if message is asking about off-topic services (for service-sales companies)
   * Returns true if the message should be ignored
   */
  isOffTopicMessage(message) {
    const lowerMessage = message.toLowerCase().trim();
    
    // Keywords that indicate off-topic requests
    const offTopicKeywords = [
      // متجر إلكتروني
      'متجر الكتروني',
      'متجر إلكتروني',
      'انشاء متجر',
      'إنشاء متجر',
      'عمل متجر',
      'تصميم متجر',
      'ecommerce',
      'e-commerce',
      'online store',
      'shopify',
      'woocommerce store',
      
      // منصة تعليمية
      'منصة تعليمية',
      'منصه تعليميه',
      'انشاء منصة',
      'إنشاء منصة',
      'كورسات',
      'دورات تدريبية',
      'lms',
      'learning platform',
      
      // تصميم مواقع
      'تصميم موقع',
      'انشاء موقع',
      'إنشاء موقع',
      'برمجة موقع',
      'website design',
      'web development',
      
      // تطبيقات
      'تطبيق موبايل',
      'تطبيق اندرويد',
      'تطبيق ايفون',
      'mobile app',
      'android app',
      'ios app',
      
      // تصميم جرافيك
      'تصميم جرافيك',
      'تصميم لوجو',
      'تصميم شعار',
      'graphic design',
      'logo design',
      
      // سوشيال ميديا
      'إدارة صفحات',
      'ادارة صفحات',
      'اعلانات ممولة',
      'إعلانات ممولة',
      'سوشيال ميديا',
      'social media management',
      'facebook ads',
      'google ads',
      
      // SEO
      'تحسين محركات البحث',
      'seo',
      'search engine',
    ];
    
    // Check if message contains any off-topic keywords
    for (const keyword of offTopicKeywords) {
      if (lowerMessage.includes(keyword)) {
        return true;
      }
    }
    
    // Pattern matching for "تفاصيل X" where X is an off-topic service
    const offTopicPatterns = [
      /تفاصيل\s*(انشاء|إنشاء|عمل|تصميم)\s*(متجر|منصة|منصه|موقع|تطبيق)/i,
      /\u0639\u0627\u0645�ز\s*(متجر|منصة|منصه|موقع|تطبيق)/i,
      /محتاج\s*(متجر|منصة|منصه|موقع|تطبيق)/i,
      /(اسعار|أسعار|\u0633\u0639\u0631)\s*(متجر|منصة|منصه|موقع|تطبيق)/i,
    ];
    
    for (const pattern of offTopicPatterns) {
      if (pattern.test(lowerMessage)) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Learn from order conversations - Extract knowledge from successful order conversations
   * This helps the bot learn common order patterns, customer questions, and product preferences
   */
  async learnFromOrderConversation(companyId, conversationId, order) {
    try {
      // Only learn from completed orders (not cancelled or incomplete)
      if (!order || order.status === 'CANCELLED') {
        return;
      }

      // Get all messages from this conversation
      const messages = await prisma.message.findMany({
        where: {
          conversationId: conversationId,
        },
        orderBy: { createdAt: 'asc' },
        take: 100, // Limit to last 100 messages
      });

      if (messages.length < 4) {
        // Need at least 2 exchanges (user + assistant) to learn
        return;
      }

      // Get company info
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { botName: true, name: true },
      });

      if (!company) {
        return;
      }

      // Build conversation summary
      const conversationText = messages
        .map((msg) => `${msg.role === 'USER' ? 'العميل' : company.botName || 'البوت'}: ${msg.content}`)
        .join('\n\n');

      // Get order items
      const orderItems = typeof order.items === 'string' 
        ? JSON.parse(order.items) 
        : order.items || [];

      // Extract product names from order
      const productNames = orderItems
        .map(item => item.name || item.title)
        .filter(Boolean)
        .join(', ');

      // Use AI to extract key learnings from the conversation
      const client = this.getClient({ openaiApiKey: process.env.OPENAI_API_KEY });
      
      const learningPrompt = `أنت مساعد ذكي لاستخراج المعرفة من محادثات الطلبات.

المحادثة التالية انتهت بطلب منتج بنجاح. استخرج منها:
1. الأسئلة الشائعة التي سألها العميل
2. طريقة طلب المنتج (كيف طلب العميل المنتج)
3. المعلومات المهمة عن المنتج (مقاس، لون، كمية، إلخ)
4. أي معلومات مفيدة عن طريقة التعامل مع العملاء

المحادثة:
${conversationText.substring(0, 3000)} // Limit to avoid token limits

المنتجات المطلوبة: ${productNames}

استخرج المعرفة في صيغة منظمة وقصيرة (أقل من 500 كلمة) يمكن استخدامها لتحسين ردود البوت في المستقبل.
ركز على:
- صيغ الطلب الشائعة
- الأسئلة المتكررة
- معلومات المنتج المهمة
- نصائح للتعامل مع العملاء

أجب بالعربية فقط:`;

      const completion = await client.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'أنت مساعد ذكي لاستخراج المعرفة من محادثات الطلبات. استخرج المعلومات المفيدة بشكل منظم وقصير.',
          },
          {
            role: 'user',
            content: learningPrompt,
          },
        ],
        temperature: 0.3, // Lower temperature for more consistent extraction
        max_tokens: 800,
      });

      const extractedKnowledge = completion.choices[0]?.message?.content?.trim();

      if (!extractedKnowledge || extractedKnowledge.length < 50) {
        logger.info(`[LEARNING] No significant knowledge extracted from conversation ${conversationId}`);
        return;
      }

      // Check if similar knowledge already exists (avoid duplicates)
      const existingKnowledge = await prisma.knowledgeBase.findFirst({
        where: {
          companyId: companyId,
          title: { contains: 'تعلم تلقائي' },
          content: { contains: extractedKnowledge.substring(0, 100) },
        },
      });

      if (existingKnowledge) {
        logger.info(`[LEARNING] Similar knowledge already exists, skipping duplicate`);
        return;
      }

      // Create knowledge base entry
      const knowledgeEntry = await prisma.knowledgeBase.create({
        data: {
          companyId: companyId,
          title: `تعلم تلقائي من طلب ${order.orderNumber}`,
          content: `## معرفة مستخرجة من محادثة طلب ناجح

**رقم الطلب:** ${order.orderNumber}
**التاريخ:** ${new Date().toLocaleDateString('ar-EG')}
**المنتجات:** ${productNames}

---

${extractedKnowledge}

---

*تم استخراج هذه المعرفة تلقائياً من محادثة ناجحة مع عميل. استخدمها لتحسين ردود البوت.*`,
          category: 'تعلم تلقائي',
          tags: 'طلب, محادثة, تعلم تلقائي',
          priority: 10, // Lower priority than manual entries
          isActive: true,
        },
      });

      logger.info(`[LEARNING] ✅ Knowledge extracted and saved from order ${order.orderNumber} (KB ID: ${knowledgeEntry.id})`);

      // Trigger RAG update to include new knowledge
      try {
        const { knowledgeBaseService } = await import('./knowledgeBase.service.js');
        knowledgeBaseService.triggerRAGUpdate(companyId);
      } catch (ragError) {
        logger.error('[LEARNING] Error triggering RAG update:', ragError);
      }

      return knowledgeEntry;
    } catch (error) {
      logger.error('[LEARNING] Error learning from order conversation:', error);
      // Don't throw - learning is optional and shouldn't break order creation
      return null;
    }
  }
}

// Export singleton instance
export const aiService = new AIService();


