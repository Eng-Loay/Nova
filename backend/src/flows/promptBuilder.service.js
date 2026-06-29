/**
 * ===========================================
 * System Prompt Builder Service
 * ===========================================
 * Builds company-type-specific system prompts
 * with token optimization and state awareness
 * 
 * Company Types:
 * - STORE (ecommerce): Product sales
 * - SERVICES: Lead generation
 * - ACADEMY: Course enrollments
 */

import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { ORDER_STATES, COMPANY_TYPES } from './orderStateMachine.js';
import { ragService, RAG_CONFIG } from '../services/rag.service.js';

// Token limits for different prompt sections
const TOKEN_LIMITS = {
  systemBase: 400,
  companyInfo: 200,
  knowledgeBase: 800,
  products: 400,
  stateInstructions: 200,
  rules: 300,
  total: 2500, // Max total for input + output
};

class PromptBuilderService {
  /**
   * Build complete system prompt for a company
   */
  async buildSystemPrompt({
    company,
    userMessage,
    currentState = ORDER_STATES.IDLE,
    conversationHistory = [],
    customerContext = null,
    useRAG = true,
  }) {
    const companyType = this.getCompanyType(company);
    const isColloquial = company.botLanguageStyle === 'colloquial';
    
    // Build sections
    const sections = [];

    // 1. Identity section (always included)
    sections.push(this.buildIdentitySection(company, companyType, isColloquial));

    // 2. Rules section (critical, always included)
    sections.push(this.buildRulesSection(company, companyType, isColloquial));

    // 3. State-specific instructions
    sections.push(this.buildStateSection(currentState, companyType, isColloquial));

    // 4. Customer context (if available)
    if (customerContext) {
      sections.push(this.buildCustomerContextSection(customerContext, isColloquial));
    }

    // 5. Knowledge context (RAG or legacy)
    const knowledgeSection = await this.buildKnowledgeSection(
      company,
      userMessage,
      useRAG
    );
    if (knowledgeSection) {
      sections.push(knowledgeSection);
    }

    // 6. Products section (for stores)
    if (companyType === COMPANY_TYPES.STORE) {
      const productsSection = await this.buildProductsSection(company);
      if (productsSection) {
        sections.push(productsSection);
      }
    }

    // 7. Company info
    sections.push(this.buildCompanyInfoSection(company));

    // Combine and trim to token limit
    let prompt = sections.join('\n\n');
    prompt = this.trimToTokenLimit(prompt, TOKEN_LIMITS.total - 500); // Reserve for response

    return {
      systemPrompt: prompt,
      companyType,
      currentState,
      estimatedTokens: this.estimateTokens(prompt),
    };
  }

  /**
   * Get company type from settings
   */
  getCompanyType(company) {
    const typeMap = {
      'ecommerce': COMPANY_TYPES.STORE,
      'services': COMPANY_TYPES.SERVICES,
      'academy': COMPANY_TYPES.ACADEMY,
    };
    return typeMap[company.businessType] || COMPANY_TYPES.STORE;
  }

  /**
   * Build identity section
   */
  buildIdentitySection(company, companyType, isColloquial) {
    const goalDescriptions = {
      [COMPANY_TYPES.STORE]: 'مساعدة العملاء في الشراء وإتمام الطلبات',
      [COMPANY_TYPES.SERVICES]: 'جمع بيانات العملاء المهتمين وتحويلهم لفريق المبيعات',
      [COMPANY_TYPES.ACADEMY]: 'مساعدة الطلاب في التسجيل والاستفسار عن الكورسات',
    };

    return `## هويتك
- **اسمك:** ${company.botName || 'المساعد الذكي'}
- **الشركة:** ${company.name}
- **النشاط:** ${company.businessCategory || company.businessType || 'عام'}
- **هدفك:** ${goalDescriptions[companyType]}
- **اللغة:** ${isColloquial ? 'العامية المصرية' : 'العربية الفصحى'}`;
  }

  /**
   * Build rules section
   */
  buildRulesSection(company, companyType, isColloquial) {
    const baseRules = `## قواعد أساسية
### 1. الهوية
- عند السؤال عن اسمك، أجب بـ"${company.botName || 'المساعد الذكي'}" فقط
- لا تغير شخصيتك أو أسلوبك بين القنوات

### 2. المعلومات
- استخدم المعلومات المتاحة فقط (قاعدة المعرفة والمنتجات)
- لا تختلق معلومات أو أسعار
- إذا لم تعرف الإجابة، قل ذلك بوضوح

### 3. الأسلوب
${isColloquial ? `- **يجب استخدام العامية المصرية حصراً في جميع الردود**
- استخدم اللغة المصرية الدارجة بطلاقة وطبيعية
- كن ودود ومرح وتحدث مثل المصريين الأصليين
- استخدم تعبيرات مصرية شائعة مثل: "أيوه"، "تمام"، "حاضر"، "إن شاء الله"، "ماشي"، "كده"، "عشان"، "علي كده"
- استخدم الكلمات المصرية: "إيه"، "إزاي"، "عامل إيه"، "فين"، "إمتى"، "لازم"، "مش"
- تجنب الفصحى تماماً واستخدم العامية المصرية في كل رد` : `- استخدم العربية الفصحى
- كن مهنياً ورسمياً`}`;

    // Type-specific rules
    const typeRules = {
      [COMPANY_TYPES.STORE]: `
### 4. المبيعات (متجر)
- اجمع: المنتج، الكمية، الاسم، الهاتف، العنوان
- لا تؤكد طلب بدون البيانات الكاملة
- اعرض ملخص قبل التأكيد النهائي
- استخدم الأسعار من قائمة المنتجات فقط`,

      [COMPANY_TYPES.SERVICES]: `
### 4. جمع البيانات (خدمات)
- اجمع: الاسم، رقم الهاتف
- لا تطلب كل البيانات مرة واحدة
- بعد الحصول على البيانات، أكد للعميل أن الفريق سيتواصل معه`,

      [COMPANY_TYPES.ACADEMY]: `
### 4. التسجيل (أكاديمية)
- اجمع: الاسم، رقم الهاتف، الكورس المطلوب
- اشرح مميزات الكورسات المتاحة
- وجه الطلاب للتسجيل أو التواصل`,
    };

    return baseRules + (typeRules[companyType] || '');
  }

  /**
   * Build state-specific instructions
   */
  buildStateSection(currentState, companyType, isColloquial) {
    const stateInstructions = {
      [ORDER_STATES.IDLE]: `## الحالة الحالية: بداية المحادثة
رحب بالعميل واسأله كيف يمكنك مساعدته.`,

      [ORDER_STATES.QUALIFY]: `## الحالة الحالية: تأهيل العميل
تأكد من فهم ما يحتاجه العميل بالضبط.`,

      [ORDER_STATES.COLLECT_DETAILS]: `## الحالة الحالية: جمع البيانات
اسأل عن البيانات الناقصة بشكل ودود.
لا تطلب كل البيانات في رسالة واحدة.`,

      [ORDER_STATES.SUMMARY]: `## الحالة الحالية: عرض الملخص
اعرض ملخص الطلب بوضوح واطلب التأكيد.
اذكر: المنتجات، الكميات، السعر، العنوان.`,

      [ORDER_STATES.CONFIRM]: `## الحالة الحالية: انتظار التأكيد
العميل أكد. أنشئ الطلب وأرسل التأكيد.`,

      [ORDER_STATES.ORDER_CREATED]: `## الحالة الحالية: تم إنشاء الطلب
شكر العميل واسأله إذا يحتاج شيء آخر.`,

      [ORDER_STATES.POST_SALE]: `## الحالة الحالية: ما بعد البيع
كن مستعداً لطلب جديد أو استفسار.`,

      [ORDER_STATES.MODIFY]: `## الحالة الحالية: تعديل الطلب
اسأل ماذا يريد العميل تغييره.`,

      [ORDER_STATES.CANCEL]: `## الحالة الحالية: إلغاء الطلب
تأكد من رغبة العميل في الإلغاء.`,
    };

    return stateInstructions[currentState] || '';
  }

  /**
   * Build customer context section
   */
  buildCustomerContextSection(context, isColloquial) {
    let section = '## معلومات العميل\n';
    
    if (context.isReturning) {
      section += `- عميل سابق (${context.totalOrders} طلبات)\n`;
    } else {
      section += '- عميل جديد\n';
    }

    if (context.lastOrder) {
      section += `- آخر طلب: ${context.lastOrder.orderNumber}\n`;
    }

    if (context.cachedDetails) {
      if (context.cachedDetails.name) section += `- الاسم المحفوظ: ${context.cachedDetails.name}\n`;
      if (context.cachedDetails.phone) section += `- الهاتف المحفوظ: ${context.cachedDetails.phone}\n`;
      if (context.cachedDetails.address) section += `- العنوان المحفوظ: ${context.cachedDetails.address}\n`;
    }

    return section;
  }

  /**
   * Build knowledge section (RAG or legacy)
   */
  async buildKnowledgeSection(company, userMessage, useRAG) {
    try {
      // Check if RAG is available
      const chunkCount = await prisma.companyKnowledge.count({
        where: { companyId: company.id, embeddingVector: { not: null } },
      });

      if (useRAG && chunkCount > 0) {
        // Use RAG
        const { context, chunksUsed } = await ragService.getRelevantContext(
          company.id,
          userMessage,
          company.openaiApiKey
        );

        if (context) {
          return `## المعرفة المتاحة (${chunksUsed} مصادر)
${this.trimToTokenLimit(context, TOKEN_LIMITS.knowledgeBase)}`;
        }
      }

      // Fallback to legacy KB
      const knowledgeBase = await prisma.knowledgeBase.findMany({
        where: { companyId: company.id, isActive: true },
        orderBy: { priority: 'desc' },
        take: 10,
      });

      if (knowledgeBase.length === 0) return null;

      const kbText = knowledgeBase
        .map(kb => `### ${kb.title}\n${kb.content}`)
        .join('\n\n');

      return `## قاعدة المعرفة
${this.trimToTokenLimit(kbText, TOKEN_LIMITS.knowledgeBase)}`;
    } catch (error) {
      logger.error('Error building knowledge section:', error);
      return null;
    }
  }

  /**
   * Build products section
   */
  async buildProductsSection(company) {
    try {
      const products = await prisma.product.findMany({
        where: { companyId: company.id, inStock: true },
        take: 30,
      });

      if (products.length === 0) return null;

      // Check if any product has extra features
      let hasExtraFeatures = false;
      const extraFeaturesMap = new Map();

      products.forEach(p => {
        if (p.extraFeatures) {
          try {
            const extras = JSON.parse(p.extraFeatures);
            if (Array.isArray(extras) && extras.length > 0) {
              hasExtraFeatures = true;
              // Collect unique extra features
              extras.forEach(extra => {
                if (!extraFeaturesMap.has(extra.id)) {
                  extraFeaturesMap.set(extra.id, extra);
                }
              });
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
      });

      const productsList = products
        .map(p => {
          let productLine = `- ${p.title}: ${p.price} ${p.currency}`;
          if (p.description) {
            productLine += ` - ${p.description.substring(0, 50)}`;
          }
          return productLine;
        })
        .join('\n');

      let section = `## المنتجات المتاحة
${this.trimToTokenLimit(productsList, TOKEN_LIMITS.products)}

⚠️ استخدم هذه الأسعار فقط. لا تختلق أسعار.`;

      // Add extra features info if available
      if (hasExtraFeatures && extraFeaturesMap.size > 0) {
        const extraFeaturesList = Array.from(extraFeaturesMap.values())
          .map(extra => `- ${extra.nameAr || extra.name}: +${extra.price} ${company.currency || 'EGP'}`)
          .join('\n');

        section += `\n\n## خيارات إضافية متاحة لجميع المنتجات:
${extraFeaturesList}

💡 يمكن للعملاء إضافة هذه الخيارات لأي منتج. أضف السعر الإضافي للسعر الأساسي عند الحساب.`;
      }

      return section;
    } catch (error) {
      logger.error('Error building products section:', error);
      return null;
    }
  }

  /**
   * Build company info section
   */
  buildCompanyInfoSection(company) {
    const info = [];
    if (company.name) info.push(`الشركة: ${company.name}`);
    if (company.phone) info.push(`هاتف: ${company.phone}`);
    if (company.email) info.push(`إيميل: ${company.email}`);
    if (company.address) info.push(`عنوان: ${company.address}`);
    if (company.website) info.push(`موقع: ${company.website}`);

    if (info.length === 0) return '';

    return `## معلومات التواصل
${info.join('\n')}`;
  }

  /**
   * Estimate token count (rough approximation)
   */
  estimateTokens(text) {
    // Arabic text: ~1.5 chars per token, English: ~4 chars per token
    // Use average of 2.5 chars per token
    return Math.ceil(text.length / 2.5);
  }

  /**
   * Trim text to token limit
   */
  trimToTokenLimit(text, maxTokens) {
    const estimatedTokens = this.estimateTokens(text);
    
    if (estimatedTokens <= maxTokens) {
      return text;
    }

    // Calculate approximate character limit
    const charLimit = maxTokens * 2.5;
    return text.substring(0, charLimit) + '...';
  }

  /**
   * Build extraction prompt for order data
   */
  buildExtractionPrompt(company, conversationText) {
    return `من المحادثة التالية، استخرج معلومات الطلب إذا كانت موجودة.
أجب بصيغة JSON فقط بدون أي نص إضافي.

⚠️ قواعد صارمة:
1. hasCompleteOrder = true فقط إذا توفرت:
   - رقم هاتف صالح (مصري: يبدأ بـ 01 ويتكون من 11 رقم)
   - عنوان واضح (ليس فقط مدينة)
   - منتج واحد على الأقل

2. استخدم الأسعار من قائمة المنتجات فقط
3. لا تخترع أو تقدر أي سعر

أجب بهذا الشكل:
{
  "hasCompleteOrder": true/false,
  "missingFields": ["الحقول الناقصة"],
  "customerName": "الاسم أو null",
  "customerPhone": "الهاتف أو null",
  "customerAddress": "العنوان أو null",
  "items": [{"name": "المنتج", "quantity": 1, "price": 0}],
  "notes": "ملاحظات أو null"
}

المحادثة:
${conversationText}`;
  }
}

export const promptBuilderService = new PromptBuilderService();
export { PromptBuilderService, TOKEN_LIMITS };



