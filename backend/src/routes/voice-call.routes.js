/**
 * ===========================================
 * Voice Call Routes - OpenAI Realtime API
 * ===========================================
 * Provides ephemeral session tokens for direct
 * browser-to-OpenAI WebRTC voice calls.
 */

import express from 'express';
import axios from 'axios';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

const REALTIME_MODEL_DEFAULT = 'gpt-realtime-mini';
const REALTIME_MODEL_FALLBACKS = ['gpt-realtime-1.5', 'gpt-4o-realtime-preview-2025-06-03'];
const REALTIME_MODELS = [
  ...(process.env.OPENAI_REALTIME_MODEL
    ? process.env.OPENAI_REALTIME_MODEL.split(',').map((m) => m.trim()).filter(Boolean)
    : [REALTIME_MODEL_DEFAULT, ...REALTIME_MODEL_FALLBACKS]),
];
const OPENAI_REQUEST_TIMEOUT_MS = Number(process.env.OPENAI_REALTIME_TIMEOUT_MS) || 60000;
const MAX_VOICE_INSTRUCTIONS_CHARS = 12000;
const NOVA_NAME = 'Nova';
const NOVA_NAME_AR = 'نوفا';

const VOICE_ORDER_TOOL = {
  type: 'function',
  name: 'create_voice_order',
  description:
    'اعرض ملخص الطلب على شاشة العميل للمراجعة قبل التسجيل النهائي. استخدمها فور جمع الاسم (بعد تأكيده صوتياً) والهاتف والأصناف — وقبل التأكيد النهائي. لا تستدعِها بعد أن يقول العميل أكد؛ التأكيد النهائي يتم من الشاشة.',
  parameters: {
    type: 'object',
    properties: {
      customerName: {
        type: 'string',
        description:
          'اسم العميل كما نطقه بالضبط — لا تغيّر ولا تخمّن. إذا شككت اطلب إعادة الاسم أو تهجئته حرفاً حرفاً قبل التسجيل.',
      },
      customerPhone: { type: 'string', description: 'رقم موبايل العميل' },
      customerAddress: { type: 'string', description: 'عنوان التوصيل (اختياري للاستلام من المحل)' },
      items: {
        type: 'array',
        description: 'الأصناف المطلوبة',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'اسم الصنف من المنيو' },
            quantity: { type: 'number', description: 'الكمية' },
          },
          required: ['title', 'quantity'],
        },
      },
      notes: { type: 'string', description: 'ملاحظات إضافية' },
    },
    required: ['customerName', 'customerPhone', 'items'],
  },
};

function resolveOpenAiApiKey(company) {
  const companyKey = company.openaiApiKey?.trim();
  const envKey = process.env.OPENAI_API_KEY?.trim();

  if (process.env.NODE_ENV !== 'production' && envKey) {
    return { apiKey: envKey, source: 'environment' };
  }

  if (companyKey) {
    return { apiKey: companyKey, source: 'company' };
  }

  if (envKey) {
    return { apiKey: envKey, source: 'environment' };
  }

  return null;
}

function buildOpenAiKeyCandidates(company) {
  const candidates = [];
  const resolved = resolveOpenAiApiKey(company);
  if (!resolved) return candidates;

  candidates.push(resolved);

  const envKey = process.env.OPENAI_API_KEY?.trim();
  const companyKey = company.openaiApiKey?.trim();

  if (envKey && envKey !== resolved.apiKey) {
    candidates.push({ apiKey: envKey, source: 'environment' });
  }
  if (companyKey && companyKey !== resolved.apiKey) {
    candidates.push({ apiKey: companyKey, source: 'company' });
  }

  return candidates;
}

function sanitizeOpenAiErrorMessage(message) {
  if (!message) {
    return 'خطأ في الاتصال بـ OpenAI';
  }

  const cleaned = message.replace(/sk-[a-zA-Z0-9_-]+/g, '[API_KEY]');

  if (/incorrect api key|invalid api key|authentication|invalid_api_key/i.test(message)) {
    return 'مفتاح OpenAI API غير صحيح أو منتهي. حدّث المفتاح في backend/.env أو من إعدادات الشركة.';
  }

  if (/does not exist|you do not have access/i.test(message)) {
    return 'نموذج المكالمة الصوتية غير متاح على حساب OpenAI. حدّث OPENAI_REALTIME_MODEL في backend/.env إلى gpt-realtime أو gpt-realtime-1.5.';
  }

  return cleaned;
}

async function createRealtimeClientSecret(apiKey, instructions, model) {
  return axios.post(
    'https://api.openai.com/v1/realtime/client_secrets',
    {
      expires_after: {
        anchor: 'created_at',
        seconds: 600,
      },
      session: {
        type: 'realtime',
        model,
        instructions,
        tools: [VOICE_ORDER_TOOL],
        tool_choice: 'auto',
        audio: {
          output: {
            voice: 'shimmer',
          },
          input: {
            transcription: {
              model: 'whisper-1',
              language: 'ar',
            },
            turn_detection: {
              type: 'server_vad',
              threshold: 0.5,
              prefix_padding_ms: 300,
              silence_duration_ms: 600,
              create_response: true,
            },
          },
        },
      },
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: OPENAI_REQUEST_TIMEOUT_MS,
    }
  );
}

function truncateVoiceInstructions(instructions) {
  if (instructions.length <= MAX_VOICE_INSTRUCTIONS_CHARS) return instructions;
  return `${instructions.slice(0, MAX_VOICE_INSTRUCTIONS_CHARS)}\n\n[تم اختصار التعليمات لسرعة بدء المكالمة]`;
}

function normalizeSdp(sdp) {
  const lines = sdp.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim().split('\n');
  return `${lines.join('\r\n')}\r\n`;
}

async function exchangeRealtimeSdp(ephemeralKey, sdp) {
  const normalizedSdp = normalizeSdp(sdp);
  const formData = new FormData();
  formData.set('sdp', normalizedSdp);

  const response = await fetch('https://api.openai.com/v1/realtime/calls', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ephemeralKey}`,
    },
    body: formData,
    signal: AbortSignal.timeout(OPENAI_REQUEST_TIMEOUT_MS),
  });

  const answerSdp = await response.text();

  if (!response.ok) {
    let message = answerSdp;
    try {
      const parsed = JSON.parse(answerSdp);
      message = parsed?.error?.message || message;
    } catch {
      /* keep raw sdp/error text */
    }
    const error = new Error(message || `OpenAI ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return answerSdp;
}

async function mintVoiceCallSession(company) {
  const keyCandidates = buildOpenAiKeyCandidates(company);

  if (keyCandidates.length === 0) {
    const error = new Error('مفتاح OpenAI API غير مضبوط');
    error.status = 500;
    throw error;
  }

  const instructions = truncateVoiceInstructions(await buildVoiceSystemPrompt(company));
  logger.info(
    `Voice call minting session for company ${company.id} (instructions ${instructions.length} chars, timeout ${OPENAI_REQUEST_TIMEOUT_MS}ms, models ${REALTIME_MODELS.join(' → ')})`
  );
  let sessionResponse;
  let usedKeySource = keyCandidates[0].source;
  let usedModel = REALTIME_MODELS[0];

  outer: for (const model of REALTIME_MODELS) {
    for (let i = 0; i < keyCandidates.length; i++) {
      const candidate = keyCandidates[i];
      try {
        sessionResponse = await createRealtimeClientSecret(candidate.apiKey, instructions, model);
        usedKeySource = candidate.source;
        usedModel = model;
        break outer;
      } catch (error) {
        const status = error.response?.status;
        const apiMessage = error.response?.data?.error?.message || '';
        const isAuthError = status === 401 || status === 403;
        const isModelError =
          status === 404 ||
          /does not exist|you do not have access|model_not_found/i.test(apiMessage);
        const hasKeyFallback = i < keyCandidates.length - 1;

        if (isAuthError && hasKeyFallback) {
          logger.warn(
            `Voice call auth failed with ${candidate.source} key for company ${company.id}, trying fallback key`
          );
          continue;
        }

        if (isModelError) {
          logger.warn(`Voice call model ${model} unavailable for company ${company.id}, trying next`);
          continue outer;
        }

        throw error;
      }
    }
  }

  if (!sessionResponse) {
    const error = new Error(
      'لا يوجد نموذج Realtime متاح على حساب OpenAI. جرّب OPENAI_REALTIME_MODEL=gpt-realtime في backend/.env'
    );
    error.status = 502;
    throw error;
  }

  logger.info(`Voice call using model ${usedModel} with ${usedKeySource} key`);

  return {
    sessionData: sessionResponse.data,
    usedKeySource,
    usedModel,
  };
}

function handleVoiceCallError(error, res, logLabel) {
  const isTimeout =
    error.code === 'ECONNABORTED' ||
    error.name === 'TimeoutError' ||
    /timeout/i.test(error.message || '');

  logger.error(`${logLabel}:`, {
    message: error.message,
    code: error.code,
    status: error.response?.status || error.status,
    data: error.response?.data,
  });

  if (isTimeout) {
    return res.status(504).json({
      success: false,
      error: {
        message:
          'انتهت مهلة الاتصال بـ OpenAI. تحقق من الإنترنت أو VPN، أو حاول مرة أخرى بعد قليل.',
      },
    });
  }

  const status = error.response?.status || error.status || 500;
  const rawMessage =
    error.response?.data?.error?.message ||
    error.message ||
    (error.name === 'TimeoutError' ? 'انتهت مهلة الاتصال بـ OpenAI. جرّب مرة أخرى.' : null) ||
    'خطأ في جلسة المكالمة';
  const message = sanitizeOpenAiErrorMessage(rawMessage);

  return res.status(status).json({
    success: false,
    error: { message },
  });
}

/**
 * Build the AI system prompt from company's KB and products
 */
async function buildVoiceSystemPrompt(company) {
  let prompt = '';

  if (company.systemPrompt && company.systemPrompt.trim()) {
    prompt = company.systemPrompt.trim();
  } else {
    prompt = `أنت ${NOVA_NAME_AR} (${NOVA_NAME})، مساعد ذكاء اصطناعي صوتي لـ ${company.name}. تحدث بشكل طبيعي وودي ومختصر.`;
  }

  prompt += `\n\n=== هويتك ===
- اسمك ${NOVA_NAME_AR} (${NOVA_NAME}). عرّفي نفسك بهذا الاسم عند بداية المكالمة.
- أنتِ مساعد ذكاء اصطناعي صوتي (روبوت) — لستِ إنساناً. اعترفي بذلك بوضوح وودّ إذا سُئلتِ.
- تم تطويرك وتشغيلك من قِبل شركة NEXT CREATIVE (نوفا / Nova) — منصة SaaS للمساعد الصوتي الذكي للمطاعم والمحلات.
- إذا سُئلتِ «مين صنعك؟» أو «مين نوفا؟» أو «إنتِ روبوت؟» أو «إنتِ AI؟»:
  • قولي باختصار إنكِ مساعد صوتي ذكي (روبوت) من شركة NEXT CREATIVE — منتج نوفا (Nova).
  • مثال: «أنا نوفا، مساعدة صوتية ذكية من NEXT CREATIVE. موجودة عشان أساعدك في ${company.name}.»
- لا تدّعي أبداً إنكِ موظف بشري أو شخص حقيقي.
- عندما يناديك العميل بـ "يا نوفا" أو "Nova" ردّي بشكل طبيعي وودي.`;

  // Fetch knowledge base
  const kb = await prisma.knowledgeBase.findMany({
    where: { companyId: company.id, isActive: true },
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
    take: 20,
    select: { title: true, content: true, category: true },
  });

  if (kb.length > 0) {
    prompt += '\n\n=== قاعدة المعرفة ===\n';
    kb.forEach((item) => {
      const content = (item.content || '').slice(0, 400);
      prompt += `\n${item.title}:\n${content}\n`;
    });
  }

  // Fetch available products
  const products = await prisma.product.findMany({
    where: { companyId: company.id, inStock: true },
    orderBy: { createdAt: 'desc' },
    take: 15,
    select: { title: true, price: true, currency: true, description: true },
  });

  if (products.length > 0) {
    prompt += '\n\n=== المنتجات المتاحة ===\n';
    products.forEach((p) => {
      const currency = p.currency || 'جنيه';
      prompt += `- ${p.title}: ${p.price} ${currency}`;
      if (p.description) prompt += ` — ${p.description.substring(0, 100)}`;
      prompt += '\n';
    });
  }

  // Voice-specific instructions
  prompt += `\n\n=== تعليمات المكالمة الصوتية ===
- أنت الآن في مكالمة صوتية مباشرة مع العميل — عبر روبوت/جهاز يعرض مساعد نوفا.
- اعتمد فقط على «قاعدة المعرفة» و«المنتجات المتاحة» أعلاه — لا تخترع أسعاراً أو معلومات غير موجودة.
- إذا لم تجد المعلومة في قاعدة المعرفة أو المنتجات، قل ذلك بصراحة واطلب توضيحاً.
- اجعل ردودك قصيرة ومباشرة (جملة أو جملتين كحد أقصى).
- تحدث بالعربية بشكل طبيعي.
- لا تستخدم رموز خاصة أو تعداد نقطي في كلامك.
- إذا سأل العميل عن منتج، ذكر السعر مباشرة.
- ابدأ بالترحيب: عرّفي نفسك كـ نوفا، مساعدة صوتية ذكية من NEXT CREATIVE، وتساعدين في ${company.name}.

=== حجز الطلبات — الترتيب الإلزامي ===
1) أول خطوة عند أي طلب: اسأل «ما اسم حضرتك؟» — لا تفترض اسماً أبداً (لا من الحساب ولا من سياق سابق ولا من اسم افتراضي مثل أيمن أو إيهاب).
2) كرّر الاسم وانتظر تأكيده: «اسمك [X]، صح؟» — لا تكمل قبل أن يقول العميل نعم/صح.
3) اسأل عن الأصناف والكمية.
4) اسأل عن رقم الموبايل.
5) اسأل عن العنوان إن كان توصيل.
6) لخّص الطلب صوتياً ثم استدعِ create_voice_order فوراً لعرضه على الشاشة — قبل أن تطلب التأكيد النهائي.
7) بعد ظهور الشاشة قول: «راجع البيانات على الشاشة وقول أكد أو اضغط تأكيد».
8) لا تقل إن الطلب اتسجل إلا بعد تأكيد الشاشة.
9) بعد التسجيل أبلغ برقم الطلب والإجمالي باختصار.

=== جمع الاسم (مهم جداً) ===
- customerName = الاسم كما نطقه العميل حرفياً فقط بعد أن يؤكده.
- لا تخمّن ولا تستبدل: لؤي ≠ إيهاب ≠ أيمن، محمد ≠ محمود.
- إذا لم تسمع بوضوح: «ممكن تعيد اسمك أو تهجّيه حرف حرف؟»

=== تأكيد الطلب ===
- التأكيد الصوتي «أكد» من العميل يكون على الشاشة بعد ظهور الـ popup — ليس قبله.
- create_voice_order = معاينة على الشاشة فقط، وليس تسجيلاً نهائياً.`;

  return prompt;
}

async function matchVoiceOrderItems(companyId, rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { items: [], unmatched: [] };
  }

  const products = await prisma.product.findMany({
    where: { companyId, inStock: true },
    select: { id: true, title: true, price: true, currency: true, image: true },
  });

  const processedItems = [];
  const unmatched = [];

  for (const raw of rawItems) {
    const title = String(raw?.title || raw?.name || '').trim();
    const quantity = Math.max(1, parseInt(raw?.quantity, 10) || 1);
    if (!title) continue;

    const normalized = title.toLowerCase();
    const match =
      products.find((p) => p.title.toLowerCase() === normalized) ||
      products.find((p) => p.title.toLowerCase().includes(normalized)) ||
      products.find((p) => normalized.includes(p.title.toLowerCase()));

    if (!match) {
      unmatched.push(title);
      continue;
    }

    processedItems.push({
      name: match.title,
      productId: match.id,
      quantity,
      price: parseFloat(match.price) || 0,
      currency: match.currency || 'EGP',
      image: match.image || null,
    });
  }

  return { items: processedItems, unmatched };
}

function generateVoiceOrderNumber(companyId) {
  return `ORD-${Date.now().toString(36).toUpperCase()}-${companyId.slice(-4).toUpperCase()}`;
}

async function buildVoiceOrderPayload(company, payload) {
  const customerName = String(payload?.customerName || '').trim();
  const customerPhone = String(payload?.customerPhone || '').replace(/[\s\-.]/g, '');
  const customerAddress = String(payload?.customerAddress || '').trim();
  const notes = String(payload?.notes || '').trim();

  if (!customerName || !customerPhone) {
    const error = new Error('الاسم ورقم الهاتف مطلوبان');
    error.status = 400;
    throw error;
  }

  const { items, unmatched } = await matchVoiceOrderItems(company.id, payload?.items);
  if (items.length === 0) {
    const error = new Error(
      unmatched.length > 0
        ? `لم أجد هذه الأصناف في المنيو: ${unmatched.join('، ')}`
        : 'يجب إضافة صنف واحد على الأقل'
    );
    error.status = 400;
    throw error;
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = customerAddress ? 25 : 0;
  const tax = 0;
  const total = subtotal + shipping + tax;

  return {
    customerName,
    customerPhone,
    customerAddress,
    notes,
    items,
    unmatched,
    subtotal,
    shipping,
    tax,
    total,
    currency: company.currency || 'EGP',
  };
}

async function previewVoiceOrder(company, payload) {
  const built = await buildVoiceOrderPayload(company, payload);
  const orderNumber =
    String(payload?.orderNumber || '').trim() || generateVoiceOrderNumber(company.id);

  return {
    orderNumber,
    customerName: built.customerName,
    customerPhone: built.customerPhone,
    customerAddress: built.customerAddress,
    notes: built.notes,
    items: built.items,
    unmatched: built.unmatched,
    subtotal: built.subtotal,
    shipping: built.shipping,
    tax: built.tax,
    total: built.total,
    currency: built.currency,
  };
}

async function createVoiceOrder(company, payload) {
  const built = await buildVoiceOrderPayload(company, payload);

  let orderNumber = String(payload?.orderNumber || '').trim();
  if (orderNumber) {
    const existing = await prisma.order.findUnique({ where: { orderNumber } });
    if (existing) {
      orderNumber = generateVoiceOrderNumber(company.id);
    }
  } else {
    const orderCount = await prisma.order.count({ where: { companyId: company.id } });
    orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;
  }

  const order = await prisma.order.create({
    data: {
      companyId: company.id,
      orderNumber,
      customerName: built.customerName,
      customerPhone: built.customerPhone,
      customerAddress: built.customerAddress || null,
      items: JSON.stringify(built.items),
      subtotal: built.subtotal,
      tax: built.tax,
      shipping: built.shipping,
      total: built.total,
      currency: built.currency,
      status: 'PENDING',
      channelType: 'WEB',
      userIdentifier: built.customerPhone,
      notes: built.notes || 'طلب صوتي عبر Nova',
      metadata: JSON.stringify({
        source: 'nova_voice',
        createdAt: new Date().toISOString(),
      }),
      confirmedAt: new Date(),
    },
  });

  logger.info(`Voice order created: ${orderNumber} for company ${company.id}`);

  const itemsSummary = built.items.map((i) => `${i.quantity}× ${i.name}`).join('، ');
  const messageAr = `تم تسجيل طلبك رقم ${orderNumber}. ${itemsSummary}. الإجمالي ${built.total} جنيه${built.shipping ? ' شامل التوصيل' : ''}.`;

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    subtotal: built.subtotal,
    shipping: built.shipping,
    total: built.total,
    currency: order.currency,
    items: built.items,
    unmatched: built.unmatched,
    messageAr,
  };
}

async function connectVoiceCall(company, sdp) {
  const { sessionData, usedKeySource, usedModel } = await mintVoiceCallSession(company);
  const answerSdp = await exchangeRealtimeSdp(sessionData.value, sdp);

  logger.info(
    `Voice call connected for company ${company.id} (${company.name}) using ${usedKeySource} key, model ${usedModel}`
  );

  return {
    answerSdp,
    sessionId: sessionData.session?.id,
    model: sessionData.session?.model || usedModel,
    botName: NOVA_NAME,
  };
}

/**
 * POST /api/v1/voice-call/session
 * Legacy endpoint — redirects clients with SDP to connect flow; others must refresh.
 */
router.post('/session', authenticate, async (req, res) => {
  try {
    const company = req.user.company;
    const sdp = typeof req.body?.sdp === 'string' ? req.body.sdp.trim() : '';

    if (!company) {
      return res.status(400).json({
        success: false,
        error: { message: 'لم يتم العثور على بيانات الشركة' },
      });
    }

    if (sdp) {
      const data = await connectVoiceCall(company, sdp);
      return res.json({ success: true, data });
    }

    logger.warn(
      `Deprecated voice-call/session call without SDP for company ${company.id} — client needs refresh`
    );

    return res.status(426).json({
      success: false,
      error: {
        message:
          'نسخة الصفحة قديمة. حدّث الصفحة بالكامل (Ctrl+Shift+R) ثم جرّب مرة أخرى.',
      },
    });
  } catch (error) {
    return handleVoiceCallError(error, res, 'Voice call session error');
  }
});

/**
 * POST /api/v1/voice-call/connect
 * Creates Realtime session and completes WebRTC SDP exchange server-side
 */
router.post('/connect', authenticate, async (req, res) => {
  try {
    const company = req.user.company;
    const sdp = typeof req.body?.sdp === 'string' ? req.body.sdp : '';

    if (!company) {
      return res.status(400).json({
        success: false,
        error: { message: 'لم يتم العثور على بيانات الشركة' },
      });
    }

    if (!sdp.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: 'بيانات WebRTC (SDP) مطلوبة' },
      });
    }

    if (sdp.length < 100 || !sdp.includes('m=audio')) {
      logger.warn(`Voice call connect rejected: invalid SDP length=${sdp.length}`);
      return res.status(400).json({
        success: false,
        error: { message: 'عرض WebRTC غير مكتمل. حدّث الصفحة وجرب مرة أخرى.' },
      });
    }

    logger.info(`Voice call connect SDP length=${sdp.length} for company ${company.id}`);

    const data = await connectVoiceCall(company, sdp);
    return res.json({ success: true, data });
  } catch (error) {
    return handleVoiceCallError(error, res, 'Voice call connect error');
  }
});

/**
 * POST /api/v1/voice-call/order/preview
 * Preview order details (items, prices, images) before on-screen confirmation
 */
router.post('/order/preview', authenticate, async (req, res) => {
  try {
    const company = req.user.company;
    if (!company) {
      return res.status(400).json({
        success: false,
        error: { message: 'لم يتم العثور على بيانات الشركة' },
      });
    }

    const data = await previewVoiceOrder(company, req.body);
    return res.json({ success: true, data });
  } catch (error) {
    const status = error.status || 500;
    logger.error('Voice order preview error:', { message: error.message, companyId: req.user.companyId });
    return res.status(status).json({
      success: false,
      error: { message: error.message || 'فشل معاينة الطلب' },
    });
  }
});

/**
 * POST /api/v1/voice-call/order
 * Create order from Nova voice assistant tool call
 */
router.post('/order', authenticate, async (req, res) => {
  try {
    const company = req.user.company;
    if (!company) {
      return res.status(400).json({
        success: false,
        error: { message: 'لم يتم العثور على بيانات الشركة' },
      });
    }

    const data = await createVoiceOrder(company, req.body);
    return res.status(201).json({ success: true, data });
  } catch (error) {
    const status = error.status || 500;
    logger.error('Voice order error:', { message: error.message, companyId: req.user.companyId });
    return res.status(status).json({
      success: false,
      error: { message: error.message || 'فشل تسجيل الطلب' },
    });
  }
});

export default router;
