/**
 * ===========================================
 * Order Routes
 * ===========================================
 */

import express from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { CHANNEL_TYPES } from '../config/constants.js';
import { facebookService } from '../services/facebook.service.js';
import { whatsappService } from '../services/whatsapp.service.js';

const router = express.Router();

// Helper function to convert Arabic/Indic numerals to English and normalize phone for WhatsApp
function normalizePhoneNumber(phone) {
  if (!phone) return '';
  // Convert Arabic-Indic numerals (٠-٩) to English (0-9)
  const arabicToEnglish = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
  };
  let normalized = phone.replace(/[٠-٩]/g, (char) => arabicToEnglish[char] || char)
              .replace(/[\s\-\.]/g, '');
  
  // Remove any leading + sign
  normalized = normalized.replace(/^\+/, '');
  
  // Add Egypt country code (20) if the number starts with 01 (Egyptian local format)
  // Egyptian mobile numbers are 01X-XXXX-XXXX (11 digits starting with 01)
  if (normalized.startsWith('01') && normalized.length === 11) {
    normalized = '20' + normalized;
  }
  
  return normalized;
}

// Helper function to normalize email address
function normalizeEmail(email) {
  if (!email) return '';
  // Convert Arabic-Indic numerals in email to English
  const arabicToEnglish = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'
  };
  return email.replace(/[٠-٩]/g, (char) => arabicToEnglish[char] || char)
              .toLowerCase()
              .trim();
}

// Configure multer for file uploads (in-memory storage for import)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];
    const allowedExts = ['.csv', '.xls', '.xlsx'];
    const fileExt = file.originalname.split('.').pop().toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes('.' + fileExt)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only CSV, XLS, and XLSX files are allowed.'), false);
    }
  },
});

// Configure multer for image uploads (payment screenshots)
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images are allowed.'), false);
    }
  },
});

/**
 * Generate status update message based on order status
 * Uses custom messages if available, otherwise uses default messages
 */
async function generateStatusMessage(order, status, companyId = null) {
  // Try to get custom message first
  if (companyId) {
    try {
      const customMessage = await prisma.orderStatusMessage.findUnique({
        where: {
          companyId_status: {
            companyId,
            status: status.toUpperCase()
          }
        }
      });

      if (customMessage && customMessage.isActive) {
        // Replace placeholders in custom message
        let message = customMessage.message;
        
        // Parse items for placeholders
        let items = [];
        try {
          items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
          if (!Array.isArray(items)) items = [];
        } catch (e) {
          items = [];
        }

        const itemsText = items.length > 0
          ? items.map((item) => `- ${item.name || 'منتج'} (${item.quantity || 1} × ${item.price || 0} ${order.currency || 'EGP'})`).join('\n')
          : '- لا توجد منتجات';

        // Replace placeholders
        message = message
          .replace(/\{\{orderNumber\}\}/g, order.orderNumber || '')
          .replace(/\{\{customerName\}\}/g, order.customerName || 'عزيزي العميل')
          .replace(/\{\{customerPhone\}\}/g, order.customerPhone || '')
          .replace(/\{\{customerAddress\}\}/g, order.customerAddress || 'سيتم التواصل معك')
          .replace(/\{\{total\}\}/g, order.total?.toString() || '0')
          .replace(/\{\{currency\}\}/g, order.currency || 'EGP')
          .replace(/\{\{items\}\}/g, itemsText)
          .replace(/\{\{status\}\}/g, status);

        return message;
      }
    } catch (error) {
      logger.error('Error fetching custom status message:', error);
      // Fall through to default messages
    }
  }

  // Default messages (fallback)
  // Parse items safely
  let items = [];
  try {
    items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
    if (!Array.isArray(items)) items = [];
  } catch (e) {
    items = [];
  }

  const itemsText = items.length > 0
    ? items.map((item) => `- ${item.name || 'منتج'} (${item.quantity || 1} × ${item.price || 0} ${order.currency || 'EGP'})`).join('\n')
    : '- لا توجد منتجات';

  const statusMessages = {
    PENDING: `🆔 رقم الطلب: ${order.orderNumber}

مرحباً ${order.customerName || 'عزيزي العميل'} 👋

تم استلام طلبك بنجاح! ✅

📦 **تفاصيل الطلب:**
${itemsText}

💰 **الإجمالي:** ${order.total} ${order.currency}

📍 **عنوان التسليم:** ${order.customerAddress || 'سيتم التواصل معك'}

⏳ **الحالة:** قيد المراجعة

سيتم مراجعة طلبك والتواصل معك قريباً لتأكيد التفاصيل.

شكراً لثقتك بنا! 🙏`,

    PROCESSING: `🆔 رقم الطلب: ${order.orderNumber}

مرحباً ${order.customerName || 'عزيزي العميل'} 👋

✅ **تم تأكيد طلبك!**

📦 **تفاصيل الطلب:**
${itemsText}

💰 **الإجمالي:** ${order.total} ${order.currency}

🔄 **الحالة:** قيد التحضير

نحن الآن نجهز طلبك بعناية. سيتم إشعارك فور اكتمال التحضير.

شكراً لصبرك! 🙏`,

    SHIPPED: `🆔 رقم الطلب: ${order.orderNumber}

مرحباً ${order.customerName || 'عزيزي العميل'} 👋

🚚 **تم شحن طلبك!**

📦 **تفاصيل الطلب:**
${itemsText}

💰 **الإجمالي:** ${order.total} ${order.currency}

📍 **عنوان التسليم:** ${order.customerAddress || 'سيتم التواصل معك'}

🚚 **الحالة:** تم الشحن

طلبك الآن في الطريق إليك! سيتم التسليم خلال 2-5 أيام عمل.

يمكنك متابعة حالة الشحن من خلال رقم الطلب.

شكراً لثقتك بنا! 🙏`,

    DELIVERED: `🆔 رقم الطلب: ${order.orderNumber}

مرحباً ${order.customerName || 'عزيزي العميل'} 👋

🎉 **تم تسليم طلبك بنجاح!**

📦 **تفاصيل الطلب:**
${itemsText}

💰 **الإجمالي:** ${order.total} ${order.currency}

✅ **الحالة:** تم التسليم

نأمل أن تكون راضياً عن طلبك! 

إذا كان لديك أي استفسار أو ملاحظة، لا تتردد في التواصل معنا.

شكراً لثقتك بنا! 🙏`,

    CANCELLED: `🆔 رقم الطلب: ${order.orderNumber}

مرحباً ${order.customerName || 'عزيزي العميل'} 👋

❌ **تم إلغاء طلبك**

📦 **تفاصيل الطلب:**
${itemsText}

💰 **الإجمالي:** ${order.total} ${order.currency}

❌ **الحالة:** تم الإلغاء

إذا كان لديك أي استفسار حول الإلغاء، يرجى التواصل معنا.

نعتذر عن أي إزعاج. 🙏`
  };

  return statusMessages[status] || `تم تحديث حالة طلبك ${order.orderNumber} إلى: ${status}`;
}

/**
 * Get all orders for company
 */
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, search } = req.query;

    const where = {
      companyId: req.user.companyId
    };

    if (status && status !== 'all') {
      where.status = status.toUpperCase();
    }

    if (search) {
      where.OR = [
        { orderNumber: { contains: search } },
        { customerName: { contains: search } },
        { customerPhone: { contains: search } },
        { customerEmail: { contains: search } }
      ];
    }

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          conversations: {
            select: { id: true, status: true, lastMessageAt: true, channelType: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip: (parseInt(page) - 1) * parseInt(limit),
        take: parseInt(limit)
      }),
      prisma.order.count({ where })
    ]);

    // Parse customerImages and add to metadata for frontend
    const ordersWithParsedImages = orders.map(order => {
      let customerImages = [];
      try {
        if (order.customerImages) {
          customerImages = typeof order.customerImages === 'string' 
            ? JSON.parse(order.customerImages) 
            : order.customerImages;
        }
      } catch (e) {
        customerImages = [];
      }
      
      // Merge customerImages into metadata for backward compatibility
      let metadata = {};
      try {
        if (order.metadata) {
          metadata = typeof order.metadata === 'string' 
            ? JSON.parse(order.metadata) 
            : order.metadata;
        }
      } catch (e) {
        metadata = {};
      }
      
      metadata.customerImages = customerImages.map(img => ({
        url: typeof img === 'string' ? img : img.url,
        addedAt: typeof img === 'object' ? img.addedAt : null
      }));
      
      return {
        ...order,
        metadata: JSON.stringify(metadata),
        _customerImages: customerImages // Additional field for direct access
      };
    });

    res.json({
      success: true,
      data: ordersWithParsedImages,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Get order by ID
 */
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      },
      include: {
        conversations: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' },
              take: 50
            }
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    // Parse customerImages
    let customerImages = [];
    try {
      if (order.customerImages) {
        customerImages = typeof order.customerImages === 'string' 
          ? JSON.parse(order.customerImages) 
          : order.customerImages;
      }
    } catch (e) {
      customerImages = [];
    }
    
    // Merge customerImages into metadata
    let metadata = {};
    try {
      if (order.metadata) {
        metadata = typeof order.metadata === 'string' 
          ? JSON.parse(order.metadata) 
          : order.metadata;
      }
    } catch (e) {
      metadata = {};
    }
    
    metadata.customerImages = customerImages.map(img => ({
      url: typeof img === 'string' ? img : img.url,
      addedAt: typeof img === 'object' ? img.addedAt : null
    }));

    res.json({ 
      success: true, 
      data: {
        ...order,
        metadata: JSON.stringify(metadata),
        _customerImages: customerImages
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/orders/public
 * Create order from public catalog (no authentication required)
 */
router.post('/public', imageUpload.fields([
  { name: 'paymentScreenshot', maxCount: 1 }
]), async (req, res, next) => {
  try {
    const {
      companySlug,
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      customerGovernorate,
      items,
      notes,
      paymentMethod // 'cod' or 'paymob'
    } = req.body;
    
    // Parse items if it's a string
    let itemsArray = items;
    if (typeof items === 'string') {
      try {
        itemsArray = JSON.parse(items);
      } catch (e) {
        itemsArray = [];
      }
    }

    if (!companySlug) {
      return res.status(400).json({
        success: false,
        error: { message: 'Company slug is required' }
      });
    }

    // Get company by slug with shipping settings
    const company = await prisma.company.findUnique({
      where: { slug: companySlug }
    });

    if (!company || !company.isActive) {
      return res.status(404).json({
        success: false,
        error: { message: 'Company not found' }
      });
    }

    // Validate required fields
    if (!customerName || !customerPhone || !itemsArray || itemsArray.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Name, phone, and items are required' }
      });
    }
    
    // Check if payment screenshot is provided and save it
    // Save payment screenshot as base64 in customerImages for display in dashboard
    let paymentScreenshotBase64 = null;
    let paymentScreenshotUrl = null;
    let paymentScreenshotDataUrl = null;
    if (req.files && req.files.paymentScreenshot && req.files.paymentScreenshot[0]) {
      // For AI validation, we need base64 temporarily
      paymentScreenshotBase64 = req.files.paymentScreenshot[0].buffer.toString('base64');
      const imageMimeType = req.files.paymentScreenshot[0].mimetype || 'image/jpeg';
      // Create data URL for storage in customerImages
      paymentScreenshotDataUrl = `data:${imageMimeType};base64,${paymentScreenshotBase64}`;
      // Mark that payment was verified
      paymentScreenshotUrl = 'verified';
    }

    // Fetch full product details from database and calculate prices in EGP correctly
    const processedItems = [];
    let hasNonFreeShippingItem = false;
    
    for (const item of itemsArray) {
      let productData = null;
      
      // Fetch product from database if productId is provided
      if (item.productId) {
        productData = await prisma.product.findFirst({
          where: { id: item.productId, companyId: company.id }
        });
      } else if (item.id) {
        productData = await prisma.product.findFirst({
          where: { id: item.id, companyId: company.id }
        });
      }
      
      // Use database product data or fallback to provided data
      const productId = productData?.id || item.productId || item.id || null;
      const productName = productData?.title || item.name || 'منتج';
      // IMPORTANT: Price should already be in EGP (not piasters)
      // Ensure we use the correct price from the database
      let productPrice = productData ? parseFloat(productData.price) : parseFloat(item.price || 0);
      const productImage = productData?.image || item.image || null;
      const quantity = parseInt(item.quantity) || 1;
      const currency = productData?.currency || item.currency || 'EGP';
      const freeShipping = productData?.freeShipping || item.freeShipping || false;
      
      // Handle extra features/options price additions (in EGP, not piasters)
      let extraFeaturesTotal = 0;
      const selectedExtras = [];
      
      if (item.selectedExtras && Array.isArray(item.selectedExtras)) {
        for (const extra of item.selectedExtras) {
          // Extra prices should already be in EGP
          let extraPrice = parseFloat(extra.price) || 0;
          // Normalize piasters to EGP if needed
          if (extraPrice >= 1000) extraPrice = Math.round(extraPrice) / 100;
          extraFeaturesTotal += extraPrice;
          const extraData = {
            name: extra.name,
            price: extraPrice
          };
          
          // Include customization data if available
          if (extra.customization) {
            extraData.customization = extra.customization;
          }
          
          selectedExtras.push(extraData);
        }
      }
      
      // Also check for customizations in item.extraFees (alternative format)
      if (item.extraFees && Array.isArray(item.extraFees)) {
        for (const extra of item.extraFees) {
          // Check if this extra is not already in selectedExtras
          const existingExtra = selectedExtras.find(e => e.name === (extra.nameAr || extra.name));
          if (!existingExtra) {
            let extraPrice = parseFloat(extra.price) || 0;
            // Normalize piasters to EGP if needed
            if (extraPrice >= 1000) extraPrice = Math.round(extraPrice) / 100;
            extraFeaturesTotal += extraPrice;
            const extraData = {
              name: extra.nameAr || extra.name,
              price: extraPrice
            };
            
            // Include customization data if available
            // Keep logoBase64 for display in order details
            if (extra.customization) {
              extraData.customization = extra.customization;
            }
            
            selectedExtras.push(extraData);
          } else if (extra.customization && !existingExtra.customization) {
            // Add customization to existing extra if not already present
            // Keep logoBase64 for display in order details
            existingExtra.customization = extra.customization;
          }
        }
      }
      
      // Total price per unit including extras (all in EGP)
      const unitPrice = productPrice + extraFeaturesTotal;
      const lineTotal = unitPrice * quantity;
      
      // Check if this product doesn't have free shipping
      if (!freeShipping) {
        hasNonFreeShippingItem = true;
      }
      
      processedItems.push({
        productId,
        name: productName,
        price: unitPrice, // Already in EGP
        basePrice: productPrice,
        image: productImage,
        quantity,
        lineTotal,
        currency,
        freeShipping,
        size: item.size || item.selectedSize || undefined,
        color: item.color || item.selectedColor || undefined,
        selectedExtras: selectedExtras.length > 0 ? selectedExtras : undefined
      });
    }
    
    // Check if order has customization (for karim.samir.m.h.m@gmail.com)
    const hasCustomization = processedItems.some(item => 
      item.selectedExtras?.some(extra => extra.customization?.text || extra.customization?.hasLogo)
    );
    
    // Calculate totals early (needed for payment validation) - defensive parse
    const subtotalEarly = processedItems.reduce((sum, item) => sum + item.lineTotal, 0);
    let shippingEarly = 0;
    let shippingSettingsEarly = null;
    if (company.shippingSettings) {
      try {
        shippingSettingsEarly = typeof company.shippingSettings === 'string'
          ? JSON.parse(company.shippingSettings)
          : company.shippingSettings;
      } catch (e) {
        logger.warn('Invalid shippingSettings JSON (early) for company', company.id, e?.message);
      }
    }
    if (shippingSettingsEarly) {
      if (shippingSettingsEarly.type === 'fixed') {
        shippingEarly = parseFloat(shippingSettingsEarly.fixedPrice) || 0;
      } else if (shippingSettingsEarly.type === 'governorate' && customerGovernorate) {
        const govShipping = shippingSettingsEarly.governorates?.find((g) => g.name === customerGovernorate);
        shippingEarly = govShipping ? parseFloat(govShipping.price) : (parseFloat(shippingSettingsEarly.defaultPrice) || 0);
      }
    }
    const totalForValidation = subtotalEarly + shippingEarly;
    
    // If company requires payment verification and has customization, validate payment
    // karim.samir.m.h.m@gmail.com: no screenshot required (COD only when no add-ons on frontend)
    const requireScreenshot = company.slug === 'fananko-4b888c6e' && hasCustomization && company.email !== 'karim.samir.m.h.m@gmail.com';
    if (requireScreenshot) {
      if (!paymentScreenshotBase64) {
        return res.status(400).json({
          success: false,
          error: { message: 'Payment screenshot is required for custom orders' }
        });
      }

      // Extract payment amount using OpenAI Vision and compare with order total
      try {
        logger.info(`Validating payment screenshot for order. Expected total: ${totalForValidation} EGP`);
        
        if (!process.env.OPENAI_API_KEY) {
          logger.error('OPENAI_API_KEY not configured');
          return res.status(500).json({
            success: false,
            error: { message: 'نظام التحقق من الدفع غير متوفر حالياً. يرجى المحاولة لاحقاً.' }
          });
        }

        const imageMimeType = req.files?.paymentScreenshot?.[0]?.mimetype || 'image/jpeg';
        const imageSize = paymentScreenshotBase64.length;
        logger.info(`Payment image size: ${imageSize} bytes, mime: ${imageMimeType}`);
        
        const OpenAI = (await import('openai')).default;
        const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

        const prompt = `أنت محلل صور للتحويلات البنكية. قم بتحليل هذه الصورة واستخراج المبلغ المدفوع بالجنيه المصري (EGP).

الرجاء:
1. البحث عن أي مبلغ مالي مكتوب في الصورة
2. استخراج المبلغ بالجنيه المصري (EGP) فقط
3. إرجاع المبلغ كرقم فقط بدون رموز (مثال: 150 أو 150.50)

إذا لم تجد مبلغاً واضحاً، أعد 0.`;

        const aiRes = await openai.chat.completions.create({
          model: 'gpt-4o',
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                {
                  type: 'image_url',
                  image_url: { url: `data:${imageMimeType};base64,${paymentScreenshotBase64}` }
                }
              ]
            }
          ],
          max_tokens: 100
        });

        const extractedText = aiRes.choices?.[0]?.message?.content?.trim() || '';
        logger.info(`AI extracted text: "${extractedText}"`);
        
        const amountMatch = extractedText.match(/[\d,]+\.?\d*/);
        let extractedAmount = 0;
        if (amountMatch) {
          extractedAmount = parseFloat(amountMatch[0].replace(/,/g, '')) || 0;
        }
        
        logger.info(`Extracted amount: ${extractedAmount} EGP, Order total: ${totalForValidation} EGP`);

        if (!extractedAmount || extractedAmount < totalForValidation) {
          const errorMsg = extractedAmount 
            ? `المبلغ المدفوع (${extractedAmount} جنيه) أقل من إجمالي الطلب (${totalForValidation} جنيه). يرجى التأكد من المبلغ المحول.`
            : `لم يتم العثور على مبلغ واضح في صورة التحويل. يرجى رفع صورة واضحة تحتوي على المبلغ المدفوع (${totalForValidation} جنيه).`;
          
          return res.status(400).json({
            success: false,
            error: { message: errorMsg }
          });
        }
        
        logger.info(`Payment validation successful: ${extractedAmount} EGP >= ${totalForValidation} EGP`);
      } catch (e) {
        logger.error('Payment AI validation failed:', e?.message || e, e?.stack);
        return res.status(500).json({
          success: false,
          error: { 
            message: 'فشل التحقق من صورة الدفع. يرجى التأكد من وضوح الصورة والمبلغ، أو التواصل مع الدعم الفني.'
          }
        });
      }
    }

    // Calculate subtotal (all prices already in EGP)
    const subtotal = processedItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const tax = 0;
    
    // Calculate shipping cost (defensive parse for shippingSettings)
    let shipping = 0;
    if (hasNonFreeShippingItem) {
      let shippingSettings = null;
      if (company.shippingSettings) {
        try {
          shippingSettings = typeof company.shippingSettings === 'string'
            ? JSON.parse(company.shippingSettings)
            : company.shippingSettings;
        } catch (e) {
          logger.warn('Invalid shippingSettings JSON for company', company.id, e?.message);
        }
      }
      if (shippingSettings) {
        if (shippingSettings.type === 'fixed') {
          shipping = parseFloat(shippingSettings.fixedPrice) || 0;
        } else if (shippingSettings.type === 'governorate' && customerGovernorate) {
          const govShipping = shippingSettings.governorates?.find(
            (g) => g.name === customerGovernorate
          );
          shipping = govShipping ? parseFloat(govShipping.price) : (parseFloat(shippingSettings.defaultPrice) || 0);
        }
      }
    }
    
    const total = subtotal + tax + shipping;

    // Generate order number
    const orderCount = await prisma.order.count({
      where: { companyId: company.id }
    });
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

    // Prepare customerImages array with payment screenshot if available
    const customerImages = paymentScreenshotDataUrl ? [{
      url: paymentScreenshotDataUrl,
      type: 'payment_screenshot',
      addedAt: new Date().toISOString()
    }] : null;

    const order = await prisma.order.create({
      data: {
        companyId: company.id,
        orderNumber,
        customerName,
        customerEmail: customerEmail || null,
        customerPhone: customerPhone.replace(/[\s\-\.]/g, ''),
        customerAddress: customerAddress || null,
        items: JSON.stringify(processedItems),
        customerImages: customerImages ? JSON.stringify(customerImages) : null,
        subtotal,
        tax,
        shipping,
        total,
        notes: notes || `طلب من الكتالوج العام`,
        status: 'PENDING',
        channelType: 'WEB',
        metadata: JSON.stringify({
          source: 'public_catalog',
          createdAt: new Date().toISOString(),
          customerGovernorate: customerGovernorate || null,
          paymentScreenshotVerified: paymentScreenshotUrl || null, // Flag indicating payment was verified
        })
      }
    });

    logger.info(`Public order created: ${orderNumber} for company ${company.id}, Total: ${total} EGP`);

    // Get active payment gateway from company settings
    // First check company.activePaymentGateway, if not set, determine from active gateways
    let activePaymentGateway = company.activePaymentGateway;
    
    // If activePaymentGateway is not set in company, determine it from active gateways
    if (!activePaymentGateway || activePaymentGateway === 'cod') {
      const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
        where: { companyId: company.id },
        select: { isActive: true }
      });
      
      const fawaterakConfig = await prisma.fawaterakPaymentConfig.findUnique({
        where: { companyId: company.id },
        select: { isActive: true }
      });
      
      // Determine active gateway based on which one is active
      if (fawaterakConfig?.isActive) {
        activePaymentGateway = 'fawaterak';
      } else if (paymobConfig?.isActive) {
        activePaymentGateway = 'paymob';
      } else {
        activePaymentGateway = 'cod';
      }
    }
    
    // Determine which payment gateway to use based on activePaymentGateway
    // This overrides the paymentMethod sent from frontend
    let finalPaymentMethod = activePaymentGateway;
    
    // If activePaymentGateway is 'cod', respect the paymentMethod from frontend
    if (activePaymentGateway === 'cod') {
      finalPaymentMethod = paymentMethod || 'cod';
    }
    
    logger.info(`Payment processing: company.activeGateway=${company.activePaymentGateway}, determinedGateway=${activePaymentGateway}, frontendMethod=${paymentMethod}, finalMethod=${finalPaymentMethod}`);
    
    // Check if payment gateway is configured and active for this company
    let paymentUrl = null;
    
    let paymobUseIframe = false;

    // If final payment method is Paymob, we MUST create the payment intention or iframe payment key
    if (finalPaymentMethod === 'paymob') {
      try {
        const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
          where: { companyId: company.id },
        });

        // Paymob: we only support iframe flow (Accept API). iframeId is required.
        const hasIframe = paymobConfig?.iframeId && paymobConfig.iframeId.trim() !== '';
        if (!paymobConfig || !paymobConfig.isActive || !paymobConfig.apiKey) {
          await prisma.order.delete({ where: { id: order.id } });
          return res.status(400).json({
            success: false,
            error: { 
              message: 'Paymob payment is not configured for this store. Please use cash on delivery or contact support.',
              messageAr: 'الدفع عبر Paymob غير متاح لهذا المتجر. يرجى استخدام الدفع عند الاستلام أو التواصل مع الدعم.'
            }
          });
        }
        if (!hasIframe) {
          await prisma.order.delete({ where: { id: order.id } });
          logger.warn(`Paymob iframe ID missing for company ${company.id}`);
          return res.status(400).json({
            success: false,
            error: { 
              message: 'Paymob Iframe ID is required. In Dashboard go to Payment Settings → Paymob Integration, set "Iframe ID" (e.g. 830559 from your Paymob iframe link), then save.',
              messageAr: 'معرف Iframe لـ Paymob مطلوب. من لوحة التحكم: إعدادات الدفع → تكامل Paymob → أدخل Iframe ID (مثل 830559 من رابط iframe في Paymob) ثم احفظ.'
            }
          });
        }

        // Initialize Paymob service
        const { paymobService } = await import('../services/paymob.service.js');
        const service = await paymobService.init(company.id);

        // Create payment intention
        // Paymob API requires Integration ID (numeric ID from Payment Integrations page)
        // The Integration ID is NOT 'card' or 'online_card' - it's the actual numeric ID from the dashboard
        // Note: Integration ID must exist in Paymob dashboard under Developers → Payment Integrations
        // The Type shown in dashboard (like "Online Card") is just a label, not the ID to use
        
        // Check if Integration ID is provided and valid
        const integrationIdStr = paymobConfig.integrationId != null ? String(paymobConfig.integrationId).trim() : '';
        if (!integrationIdStr) {
          await prisma.order.delete({ where: { id: order.id } });
          logger.error(`Paymob Integration ID is missing for company ${company.id}`);
          return res.status(400).json({
            success: false,
            error: { 
              message: 'Paymob Integration ID is required. Please configure it in your Paymob settings. You can find your Integration ID in Paymob Dashboard under Developers → Payment Integrations Tab (it\'s the numeric ID in the ID column, not the Type name).',
              messageAr: 'معرف التكامل Paymob مطلوب. يرجى إعداده في إعدادات Paymob. يمكنك العثور على معرف التكامل في لوحة تحكم Paymob تحت Developers → Payment Integrations Tab (إنه الرقم في عمود ID، وليس اسم النوع).'
            }
          });
        }
        // PayMob API expects payment_methods as array of integers (Integration IDs from dashboard)
        const integrationIdNum = parseInt(integrationIdStr, 10);
        if (Number.isNaN(integrationIdNum) || integrationIdNum <= 0) {
          await prisma.order.delete({ where: { id: order.id } });
          logger.error(`Paymob Integration ID must be a positive number for company ${company.id}: ${integrationIdStr}`);
          return res.status(400).json({
            success: false,
            error: { 
              message: 'Paymob Integration ID must be a number from Paymob Dashboard (Developers → Payment Integrations → ID column).',
              messageAr: 'معرف التكامل Paymob يجب أن يكون رقماً من لوحة Paymob (Developers → Payment Integrations → عمود ID).'
            }
          });
        }
        const paymentMethods = [integrationIdNum];

        const billingData = {
          first_name: (customerName.split(' ')[0] || customerName).substring(0, 50),
          last_name: (customerName.split(' ').slice(1).join(' ') || 'Customer').substring(0, 50),
          email: normalizeEmail(customerEmail || `${normalizePhoneNumber(customerPhone)}@example.com`).substring(0, 100),
          phone_number: normalizePhoneNumber(customerPhone).substring(0, 20),
          street: (customerAddress || 'NA').substring(0, 200),
          city: (customerGovernorate || 'Cairo').substring(0, 50),
          country: 'EG',
          state: (customerGovernorate || 'Cairo').substring(0, 50),
          apartment: 'NA',
          building: 'NA',
          floor: 'NA',
        };

        // PayMob Iframe flow (Accept API: auth → order → payment_key → iframe URL)
        if (hasIframe) {
          try {
            const iframeData = {
              amount_cents: Math.round(total * 100),
              billing_data: billingData,
              merchant_order_id: orderNumber,
              notification_url: service.getNotificationUrl(order.id),
              redirection_url: service.getRedirectionUrl(order.id),
            };
            const iframeResult = await service.createPaymentKeyForIframe(iframeData);
            paymentUrl = iframeResult.iframe_url;
            paymobUseIframe = true;
            await prisma.order.update({
              where: { id: order.id },
              data: {
                metadata: JSON.stringify({
                  ...JSON.parse(order.metadata || '{}'),
                  paymobOrderId: iframeResult.order_id,
                  paymobIframe: true,
                }),
              },
            });
            logger.info(`Paymob iframe payment created for order ${orderNumber}: iframe_url`);
          } catch (iframeError) {
            const errMsg = iframeError.message || '';
            const status = iframeError.status || iframeError.response?.status;
            const paymobData = iframeError.paymobData || iframeError.response?.data;
            await prisma.order.delete({ where: { id: order.id } }).catch(() => {});
            logger.error(`Paymob iframe payment failed for order ${orderNumber}: ${errMsg}`, { status, paymobData });
            return res.status(status && status >= 400 && status < 600 ? status : 500).json({
              success: false,
              error: {
                message: errMsg || 'فشل إنشاء الدفع. جرب مرة أخرى أو الدفع عند الاستلام.',
                messageAr: errMsg || 'فشل إنشاء الدفع. جرب مرة أخرى أو الدفع عند الاستلام.',
                paymobDetail: typeof paymobData?.detail === 'string' ? paymobData.detail : Array.isArray(paymobData) ? paymobData[0] : null,
              },
            });
          }
        } else {
          // Intention API (Unified Checkout redirect)
          const intentionData = {
            amount: Math.round(total * 100), // Convert to cents (piastres)
            currency: 'EGP',
            payment_methods: paymentMethods,
            items: processedItems.map(item => ({
              name: (item.name || 'منتج').substring(0, 100),
              amount: Math.round(item.lineTotal * 100),
              description: (item.name || '').substring(0, 500),
              quantity: item.quantity || 1,
            })),
            billing_data: billingData,
            special_reference: orderNumber,
            notification_url: service.getNotificationUrl(order.id),
            redirection_url: service.getRedirectionUrl(order.id),
            expiration: 3600,
          };

          let intention;
          try {
            intention = await service.createIntention(intentionData);
          } catch (firstAttemptError) {
          const errorMessage = firstAttemptError.message || '';
          const status = firstAttemptError.status || firstAttemptError.response?.status;
          const paymobData = firstAttemptError.paymobData || firstAttemptError.response?.data;
          await prisma.order.delete({ where: { id: order.id } }).catch(() => {});
          logger.error(`Paymob intention creation failed for order ${orderNumber}: ${errorMessage}`, { status, paymobData });

          // 401 = wrong Secret Key or token
          if (status === 401) {
            return res.status(400).json({
              success: false,
              error: {
                message: 'Paymob authentication failed. Please check that the Secret Key in store settings is the correct one from Paymob (Accept Dashboard → same account as Integration ID). Use the key that starts with sk_test_ or sk_live_.',
                messageAr: 'فشل التحقق من Paymob. تأكد أن المفتاح السري (Secret Key) في إعدادات المتجر هو نفسه من لوحة Paymob لنفس الحساب. استخدم المفتاح الذي يبدأ بـ sk_test_ أو sk_live_.',
                paymobDetail: typeof paymobData?.detail === 'string' ? paymobData.detail : null,
              },
            });
          }
          if (errorMessage.includes('Integration ID') || (paymobData && JSON.stringify(paymobData).includes('Integration ID'))) {
            return res.status(400).json({
              success: false,
              error: {
                message: 'The Paymob Integration ID does not exist for this account. Copy the numeric ID from Paymob Dashboard → Developers → Payment Integrations (ID column). Ensure Secret Key and Integration ID are from the same Paymob account and environment (test/live).',
                messageAr: 'معرف التكامل غير موجود لهذا الحساب. انسخ الرقم من لوحة Paymob → Developers → Payment Integrations (عمود ID). تأكد أن المفتاح السري ومعرف التكامل من نفس حساب Paymob ونفس البيئة (test/live).',
                paymobDetail: typeof paymobData?.detail === 'string' ? paymobData.detail : null,
              },
            });
          }
          return res.status(status && status >= 400 && status < 600 ? status : 500).json({
            success: false,
            error: {
              message: errorMessage || 'Failed to create payment session. Try again or use cash on delivery.',
              messageAr: 'فشل إنشاء جلسة الدفع. يرجى المحاولة مرة أخرى أو الدفع عند الاستلام.',
              paymobDetail: typeof paymobData?.detail === 'string' ? paymobData.detail : null,
            },
          });
        }
        
        if (!intention || !intention.client_secret) {
          // Delete the order if Paymob intention creation failed
          await prisma.order.delete({ where: { id: order.id } });
          logger.error(`Paymob intention creation failed for order ${orderNumber}: No client_secret returned`);
          return res.status(500).json({
            success: false,
            error: { 
              message: 'Failed to create payment session. Please try again or use cash on delivery.',
              messageAr: 'فشل إنشاء جلسة الدفع. يرجى المحاولة مرة أخرى أو استخدام الدفع عند الاستلام.'
            }
          });
        }
        
        paymentUrl = service.getCheckoutUrl(intention.client_secret);
        
          // Update order metadata with Paymob intention ID
          await prisma.order.update({
            where: { id: order.id },
            data: {
              metadata: JSON.stringify({
                ...JSON.parse(order.metadata || '{}'),
                paymobIntentionId: intention.id,
                paymobClientSecret: intention.client_secret,
              }),
            },
          });

          logger.info(`Paymob payment intention created for order ${orderNumber}: ${intention.id}`);
        }
      } catch (paymobError) {
        // Delete the order if Paymob fails
        await prisma.order.delete({ where: { id: order.id } }).catch(() => {});
        
        logger.error('Error creating Paymob payment intention:', {
          error: paymobError.message,
          stack: paymobError.stack,
          status: paymobError.status,
          response: paymobError.response?.data,
          companyId: company.id,
          orderNumber: orderNumber,
          total: total,
        });
        
        // Extract error message
        let errorMessage = 'Failed to process payment. Please try again or use cash on delivery.';
        let errorMessageAr = 'فشل معالجة الدفع. يرجى المحاولة مرة أخرى أو استخدام الدفع عند الاستلام.';
        
        if (paymobError.response?.data) {
          if (paymobError.response.data.message) {
            errorMessage = paymobError.response.data.message;
            errorMessageAr = paymobError.response.data.message;
          } else if (paymobError.response.data.detail) {
            errorMessage = paymobError.response.data.detail;
            errorMessageAr = paymobError.response.data.detail;
          } else if (typeof paymobError.response.data === 'string') {
            errorMessage = paymobError.response.data;
            errorMessageAr = paymobError.response.data;
          }
        } else if (paymobError.message) {
          errorMessage = paymobError.message;
          errorMessageAr = paymobError.message;
        }
        
        return res.status(500).json({
          success: false,
          error: { 
            message: errorMessage,
            messageAr: errorMessageAr
          }
        });
      }
    } else if (finalPaymentMethod === 'fawaterak') {
      // If payment method is Fawaterak, we MUST create the payment invoice successfully
      try {
        const fawaterakConfig = await prisma.fawaterakPaymentConfig.findUnique({
          where: { companyId: company.id },
        });

        // Check if Fawaterak is configured
        if (!fawaterakConfig || !fawaterakConfig.isActive || !fawaterakConfig.apiKey || !fawaterakConfig.vendorKey) {
          // Delete the order if Fawaterak is not configured
          await prisma.order.delete({ where: { id: order.id } });
          return res.status(400).json({
            success: false,
            error: { 
              message: 'Fawaterak payment is not configured for this store. Please use cash on delivery or contact support.',
              messageAr: 'الدفع عبر Fawaterak غير متاح لهذا المتجر. يرجى استخدام الدفع عند الاستلام أو التواصل مع الدعم.'
            }
          });
        }

        // Initialize Fawaterak service
        const { fawaterakService } = await import('../services/fawaterak.service.js');
        const service = await fawaterakService.init(company.id);

        // Create payment invoice
        const invoiceResult = await service.createInvoice({
          amount: total,
          currency: 'EGP',
          customer: {
            firstName: customerName.split(' ')[0] || customerName,
            lastName: customerName.split(' ').slice(1).join(' ') || 'Customer',
            email: customerEmail || `${normalizePhoneNumber(customerPhone)}@example.com`,
            phone: normalizePhoneNumber(customerPhone),
            address: customerAddress || customerGovernorate || 'Egypt'
          },
          items: processedItems.map(item => ({
            name: item.name || 'منتج',
            price: item.lineTotal,
            quantity: item.quantity || 1
          })),
          orderId: order.id,
          orderNumber: orderNumber
        });

        if (!invoiceResult.paymentUrl && !invoiceResult.useIframe) {
          // Delete the order if Fawaterak invoice creation failed
          await prisma.order.delete({ where: { id: order.id } });
          logger.error(`Fawaterak invoice creation failed for order ${orderNumber}: No payment URL returned`);
          return res.status(500).json({
            success: false,
            error: { 
              message: 'Failed to create payment session. Please try again or use cash on delivery.',
              messageAr: 'فشل إنشاء جلسة الدفع. يرجى المحاولة مرة أخرى أو استخدام الدفع عند الاستلام.'
            }
          });
        }

        paymentUrl = invoiceResult.paymentUrl;
        
        // Prepare metadata update
        const metadataUpdate = {
          ...JSON.parse(order.metadata || '{}'),
          fawaterakInvoiceId: invoiceResult.fawaterakInvoiceId,
          fawaterakUseIframe: invoiceResult.useIframe || false,
        };
        
        // Store iframe config if available
        if (invoiceResult.iframeConfig) {
          metadataUpdate.fawaterakIframeConfig = invoiceResult.iframeConfig;
        }
        
        // Update order metadata with Fawaterak invoice ID
        await prisma.order.update({
          where: { id: order.id },
          data: {
            metadata: JSON.stringify(metadataUpdate),
          },
        });

        logger.info(`Fawaterak payment invoice created for order ${orderNumber}: ${invoiceResult.fawaterakInvoiceId}`);
      } catch (fawaterakError) {
        // Delete the order if Fawaterak fails
        await prisma.order.delete({ where: { id: order.id } }).catch(() => {});
        
        logger.error('Error creating Fawaterak payment invoice:', {
          error: fawaterakError.message,
          stack: fawaterakError.stack,
          status: fawaterakError.status,
          response: fawaterakError.response?.data,
          companyId: company.id,
          orderNumber: orderNumber,
          total: total,
        });
        
        // Extract error message
        let errorMessage = 'Failed to process payment. Please try again or use cash on delivery.';
        let errorMessageAr = 'فشل معالجة الدفع. يرجى المحاولة مرة أخرى أو استخدام الدفع عند الاستلام.';
        
        if (fawaterakError.response?.data) {
          if (fawaterakError.response.data.message) {
            errorMessage = fawaterakError.response.data.message;
            errorMessageAr = fawaterakError.response.data.message;
          } else if (typeof fawaterakError.response.data === 'string') {
            errorMessage = fawaterakError.response.data;
            errorMessageAr = fawaterakError.response.data;
          }
        } else if (fawaterakError.message) {
          errorMessage = fawaterakError.message;
          errorMessageAr = fawaterakError.message;
        }
        
        return res.status(500).json({
          success: false,
          error: { 
            message: errorMessage,
            messageAr: errorMessageAr
          }
        });
      }
    }

    // Get iframe config from order metadata if available
    let iframeConfig = null;
    let useIframe = paymobUseIframe;
    if (finalPaymentMethod === 'fawaterak' && !paymentUrl) {
      try {
        const updatedOrder = await prisma.order.findUnique({
          where: { id: order.id },
        });
        if (updatedOrder) {
          const metadata = JSON.parse(updatedOrder.metadata || '{}');
          iframeConfig = metadata.fawaterakIframeConfig || null;
          useIframe = metadata.fawaterakUseIframe || false;
        }
      } catch (e) {
        logger.warn('Error reading iframe config from order metadata:', e);
      }
    }
    // Paymob iframe: paymentUrl is the iframe src
    if (finalPaymentMethod === 'paymob' && paymentUrl && useIframe) {
      iframeConfig = { url: paymentUrl, type: 'paymob' };
    }

    res.status(201).json({ 
      success: true, 
      message: 'Order created successfully',
      messageAr: 'تم إنشاء الطلب بنجاح',
      data: {
        ...order,
        paymentUrl, // Include payment URL if payment gateway is configured
        useIframe, // Indicate if iframe should be used
        iframeConfig, // Include iframe config if available
      }
    });
  } catch (error) {
    logger.error('Error creating public order:', error);
    const message = error?.message || 'فشل اتمام الطلب';
    return res.status(500).json({
      success: false,
      error: {
        message,
        messageAr: message || 'فشل اتمام الطلب'
      }
    });
  }
});

/**
 * GET /api/v1/orders/public/:orderId
 * Get order details by ID for public order success page (no authentication required)
 */
router.get('/public/:orderId', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { slug } = req.query;

    if (!orderId) {
      return res.status(400).json({
        success: false,
        error: { message: 'Order ID is required' }
      });
    }

    // Build the where clause
    const whereClause = { id: orderId };

    // If slug is provided, verify the order belongs to that company
    if (slug) {
      const company = await prisma.company.findUnique({
        where: { slug },

        select: { id: true, name: true, logo: true, phone: true, email: true }
      });

      if (company) {
        whereClause.companyId = company.id;
      }
    }

    const order = await prisma.order.findFirst({
      where: whereClause,
      include: {
        company: {
          select: {
            name: true,
            logo: true,
            phone: true,
            email: true
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    // Only return orders from public catalog (WEB channel)
    if (order.channelType !== 'WEB') {
      return res.status(403).json({
        success: false,
        error: { message: 'This order cannot be accessed publicly' }
      });
    }

    // Parse items if stored as string
    let items = order.items;
    if (typeof items === 'string') {
      try {
        items = JSON.parse(items);
      } catch (e) {
        items = [];
      }
    }

    res.json({
      success: true,
      data: {
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerAddress: order.customerAddress,
        items,
        subtotal: parseFloat(order.subtotal) || 0,
        shipping: parseFloat(order.shipping) || 0,
        tax: parseFloat(order.tax) || 0,
        total: parseFloat(order.total) || 0,
        status: order.status,
        createdAt: order.createdAt,
        store: order.company ? {
          name: order.company.name,
          logo: order.company.logo,
          phone: order.company.phone,
          email: order.company.email
        } : null
      }
    });
  } catch (error) {
    logger.error('Error fetching public order:', error);
    next(error);
  }
});

/**
 * Create new order
 */
router.post('/', authenticate, async (req, res, next) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      items,
      notes,
      conversationId
    } = req.body;

    // Calculate totals
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const tax = 0; // Can be calculated based on company settings
    const shipping = 0; // Can be calculated based on address
    const total = subtotal + tax + shipping;

    // Generate order number
    const orderCount = await prisma.order.count({
      where: { companyId: req.user.companyId }
    });
    const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1).toString().padStart(4, '0')}`;

    const order = await prisma.order.create({
      data: {
        companyId: req.user.companyId,
        orderNumber,
        customerName,
        customerEmail,
        customerPhone,
        customerAddress,
        items: JSON.stringify(items),
        subtotal,
        tax,
        shipping,
        total,
        notes,
        status: 'PENDING'
      }
    });

    // Link conversation if provided
    if (conversationId) {
      await prisma.conversation.update({
        where: { id: conversationId },
        data: { orderId: order.id }
      });
    }

    logger.info(`Order created: ${orderNumber} for company ${req.user.companyId}`);

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
});

/**
 * Update order status
 */
router.put('/:id/status', authenticate, async (req, res, next) => {
  try {
    const { status, sendNotification } = req.body;

    const validStatuses = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid status' }
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      },
      include: {
        conversations: true
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status }
    });

    logger.info(`Order ${order.orderNumber} status updated to ${status}`);

    // Send notification automatically when status changes
    // Only skip if explicitly set to false
    const shouldSendNotification = sendNotification !== false;
    
    if (shouldSendNotification) {
      const message = await generateStatusMessage(updated, status, req.user.companyId);
      let notificationSent = false;
      
      // Try to send via conversations first
      if (order.conversations && order.conversations.length > 0) {
        for (const conversation of order.conversations) {
          try {
            // Find channel by companyId and channelType
            const channel = await prisma.channel.findFirst({
              where: {
                companyId: req.user.companyId,
                type: conversation.channelType,
                status: 'CONNECTED'
              }
            });
            
            if (channel) {
              if (channel.type === CHANNEL_TYPES.FACEBOOK && channel.accessToken) {
                try {
                  await facebookService.sendMessage(
                    channel.accessToken,
                    conversation.userIdentifier,
                    message
                  );
                  logger.info(`Status notification sent via Facebook for order ${order.orderNumber}`);
                  notificationSent = true;
                } catch (fbError) {
                  logger.error(`Facebook send failed for order ${order.orderNumber}:`, fbError.message);
                  // Continue to try WhatsApp if Facebook fails
                }
              } else if (channel.type === CHANNEL_TYPES.WHATSAPP) {
                // Use phone from conversation or order
                const phoneNumber = conversation.userPhone || conversation.userIdentifier || order.customerPhone;
                if (phoneNumber) {
                  try {
                    await whatsappService.sendMessage(
                      req.user.companyId,
                      phoneNumber,
                      message
                    );
                    logger.info(`Status notification sent via WhatsApp for order ${order.orderNumber}`);
                    notificationSent = true;
                  } catch (waError) {
                    logger.error(`WhatsApp send failed for order ${order.orderNumber}:`, waError.message);
                    // Continue to try direct WhatsApp
                  }
                } else {
                  logger.warn(`No phone number found for WhatsApp conversation ${conversation.id}`);
                }
              }
            } else {
              logger.warn(`Channel not found for conversation ${conversation.id}, type: ${conversation.channelType}`);
            }
          } catch (notificationError) {
            logger.error(`Failed to send status notification via conversation:`, notificationError);
            // Continue trying other methods
          }
        }
      }
      
      // If no conversation found, try to send via WhatsApp using customer phone
      if (!notificationSent && order.customerPhone) {
        try {
          logger.info(`Attempting to send notification via WhatsApp for order ${order.orderNumber}, phone: ${order.customerPhone}`);
          
          // Check if WhatsApp channel is connected
          const whatsappChannel = await prisma.channel.findFirst({
            where: {
              companyId: req.user.companyId,
              type: CHANNEL_TYPES.WHATSAPP,
              status: 'CONNECTED'
            }
          });
          
          if (whatsappChannel) {
            logger.info(`WhatsApp channel found for company ${req.user.companyId}, sending message...`);
            await whatsappService.sendMessage(
              req.user.companyId,
              order.customerPhone,
              message
            );
            logger.info(`Status notification sent via WhatsApp (direct) for order ${order.orderNumber}`);
            notificationSent = true;
          } else {
            logger.warn(`WhatsApp channel not found or not connected for company ${req.user.companyId}`);
          }
        } catch (notificationError) {
          logger.error(`Failed to send status notification via WhatsApp:`, notificationError);
          logger.error(`Error details:`, {
            message: notificationError.message,
            stack: notificationError.stack,
            companyId: req.user.companyId,
            phone: order.customerPhone
          });
        }
      } else if (!notificationSent && !order.customerPhone) {
        logger.warn(`Cannot send notification for order ${order.orderNumber} - no customer phone number`);
      }
      
      if (!notificationSent) {
        logger.warn(`Could not send status notification for order ${order.orderNumber} - no active channels or phone number`, {
          hasConversations: order.conversations && order.conversations.length > 0,
          hasPhone: !!order.customerPhone,
          conversationsCount: order.conversations ? order.conversations.length : 0
        });
      }
    }

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * Update order details
 */
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const {
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      items,
      notes,
      status
    } = req.body;

    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    const updateData = {};

    if (customerName !== undefined) updateData.customerName = customerName;
    if (customerEmail !== undefined) updateData.customerEmail = customerEmail;
    if (customerPhone !== undefined) updateData.customerPhone = customerPhone;
    if (customerAddress !== undefined) updateData.customerAddress = customerAddress;
    if (notes !== undefined) updateData.notes = notes;
    if (status !== undefined) updateData.status = status;

    if (items) {
      const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      updateData.items = JSON.stringify(items);
      updateData.subtotal = subtotal;
      updateData.total = subtotal + (order.tax || 0) + (order.shipping || 0);
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: updateData
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete order
 */
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    // Unlink conversations
    await prisma.conversation.updateMany({
      where: { orderId: order.id },
      data: { orderId: null }
    });

    await prisma.order.delete({
      where: { id: order.id }
    });

    res.json({ success: true, message: 'Order deleted successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * Get order statistics
 */
router.get('/stats/summary', authenticate, async (req, res, next) => {
  try {
    const [
      totalOrders,
      pendingOrders,
      processingOrders,
      completedOrders,
      cancelledOrders,
      totalRevenue
    ] = await Promise.all([
      prisma.order.count({ where: { companyId: req.user.companyId } }),
      prisma.order.count({ where: { companyId: req.user.companyId, status: 'PENDING' } }),
      prisma.order.count({ where: { companyId: req.user.companyId, status: 'PROCESSING' } }),
      prisma.order.count({ where: { companyId: req.user.companyId, status: 'DELIVERED' } }),
      prisma.order.count({ where: { companyId: req.user.companyId, status: 'CANCELLED' } }),
      prisma.order.aggregate({
        where: { companyId: req.user.companyId, status: { not: 'CANCELLED' } },
        _sum: { total: true }
      })
    ]);

    res.json({
      success: true,
      data: {
        totalOrders,
        pendingOrders,
        processingOrders,
        completedOrders,
        cancelledOrders,
        totalRevenue: totalRevenue._sum.total || 0
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Link conversation to order
 */
router.post('/:id/conversation', authenticate, async (req, res, next) => {
  try {
    const { conversationId } = req.body;

    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    const conversation = await prisma.conversation.findFirst({
      where: {
        id: conversationId,
        companyId: req.user.companyId
      }
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: { message: 'Conversation not found' }
      });
    }

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { orderId: order.id }
    });

    res.json({ success: true, message: 'Conversation linked to order' });
  } catch (error) {
    next(error);
  }
});

/**
 * Get order conversations/chat with images
 */
router.get('/:id/chat', authenticate, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      },
      include: {
        conversations: {
          include: {
            messages: {
              orderBy: { createdAt: 'asc' }
            }
          }
        }
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    // Process conversations to include images from message metadata
    const conversationsWithImages = order.conversations.map(conv => ({
      ...conv,
      messages: conv.messages.map(msg => {
        let images = [];
        
        // Extract images from message metadata
        if (msg.metadata) {
          try {
            const metadata = typeof msg.metadata === 'string' 
              ? JSON.parse(msg.metadata) 
              : msg.metadata;
            
            // Check various image fields
            if (metadata.imageUrl) images.push(metadata.imageUrl);
            if (metadata.image_url) images.push(metadata.image_url);
            if (metadata.image) images.push(metadata.image);
            if (metadata.mediaInfo?.url) images.push(metadata.mediaInfo.url);
            if (metadata.mediaInfo?.imageUrl) images.push(metadata.mediaInfo.imageUrl);
            if (metadata.mediaInfo?.images && Array.isArray(metadata.mediaInfo.images)) {
              metadata.mediaInfo.images.forEach(img => {
                images.push(typeof img === 'string' ? img : img.url);
              });
            }
            if (metadata.customerImages && Array.isArray(metadata.customerImages)) {
              metadata.customerImages.forEach(img => {
                images.push(typeof img === 'string' ? img : img.url);
              });
            }
          } catch (e) {
            // Ignore parse errors
          }
        }
        
        // Remove duplicates and filter valid URLs
        images = [...new Set(images)].filter(url => 
          url && (url.startsWith('data:image') || url.startsWith('http') || url.startsWith('/'))
        );
        
        return {
          ...msg,
          images: images.length > 0 ? images : undefined,
          hasImages: images.length > 0
        };
      })
    }));

    res.json({ success: true, data: conversationsWithImages });
  } catch (error) {
    next(error);
  }
});

/**
 * Delete multiple orders
 */
router.post('/delete-batch', authenticate, async (req, res, next) => {
  try {
    const { orderIds } = req.body;

    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Order IDs array is required' }
      });
    }

    // Verify all orders belong to the company
    const orders = await prisma.order.findMany({
      where: {
        id: { in: orderIds },
        companyId: req.user.companyId
      }
    });

    if (orders.length !== orderIds.length) {
      return res.status(403).json({
        success: false,
        error: { message: 'Some orders not found or do not belong to your company' }
      });
    }

    // Unlink conversations
    await prisma.conversation.updateMany({
      where: { orderId: { in: orderIds } },
      data: { orderId: null }
    });

    // Delete orders
    await prisma.order.deleteMany({
      where: {
        id: { in: orderIds },
        companyId: req.user.companyId
      }
    });

    logger.info(`Deleted ${orderIds.length} orders for company ${req.user.companyId}`);

    res.json({
      success: true,
      message: `Successfully deleted ${orderIds.length} order(s)`,
      deletedCount: orderIds.length
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Import orders from CSV/Excel file
 */
router.post('/import', authenticate, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { message: 'No file uploaded' }
      });
    }

    const file = req.file;
    const fileExtension = file.originalname.split('.').pop().toLowerCase();
    
    // Check file type
    if (!['csv', 'xlsx', 'xls'].includes(fileExtension)) {
      return res.status(400).json({
        success: false,
        error: { message: 'Invalid file type. Only CSV, XLSX, and XLS files are supported' }
      });
    }

    // Parse file based on extension
    const XLSX = await import('xlsx');
    const fs = await import('fs/promises');
    const path = await import('path');
    const os = await import('os');

    // Save uploaded file temporarily
    const tempDir = os.tmpdir();
    const tempFilePath = path.join(tempDir, `import_${Date.now()}_${file.originalname}`);
    await fs.writeFile(tempFilePath, file.buffer);

    try {
      let workbook;
      
      if (fileExtension === 'csv') {
        // Read CSV file
        const csvContent = await fs.readFile(tempFilePath, 'utf-8');
        workbook = XLSX.read(csvContent, { type: 'string' });
      } else {
        // Read Excel file
        workbook = XLSX.readFile(tempFilePath);
      }

      // Get first worksheet
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // Convert to JSON
      const data = XLSX.utils.sheet_to_json(worksheet);

      // Process each row
      let importedCount = 0;
      let errorCount = 0;
      const errors = [];

      for (let i = 0; i < data.length; i++) {
        try {
          const row = data[i];
          
          // Extract order data
          const customerName = row.customerName || row['Customer Name'] || row['اسم العميل'] || null;
          const customerEmail = row.customerEmail || row['Customer Email'] || row['البريد الإلكتروني'] || null;
          const customerPhone = row.customerPhone || row['Customer Phone'] || row['رقم الهاتف'] || null;
          const customerAddress = row.customerAddress || row['Customer Address'] || row['العنوان'] || null;
          const total = parseFloat(row.total || row.Total || row['الإجمالي'] || 0);
          const currency = row.currency || row.Currency || row['العملة'] || 'EGP';
          const status = (row.status || row.Status || row['الحالة'] || 'PENDING').toUpperCase();
          const notes = row.notes || row.Notes || row['ملاحظات'] || null;

          // Parse items - can be JSON string or separate columns
          let items = [];
          if (row.items) {
            try {
              items = typeof row.items === 'string' ? JSON.parse(row.items) : row.items;
            } catch {
              // If not JSON, try to build from item columns
              if (row.itemName || row['Item Name']) {
                items = [{
                  name: row.itemName || row['Item Name'] || row['اسم المنتج'] || 'Product',
                  quantity: parseInt(row.quantity || row.Quantity || row['الكمية'] || 1),
                  price: parseFloat(row.price || row.Price || row['السعر'] || 0),
                }];
              }
            }
          }

          // Validate required fields
          if (!customerPhone || !items || items.length === 0) {
            errorCount++;
            errors.push(`Row ${i + 2}: Missing required fields (phone or items)`);
            continue;
          }

          // Calculate totals if not provided
          let subtotal = 0;
          if (items.length > 0) {
            subtotal = items.reduce((sum, item) => {
              const price = parseFloat(item.price || 0);
              const quantity = parseInt(item.quantity || 1);
              return sum + (price * quantity);
            }, 0);
          }

          const finalTotal = total > 0 ? total : subtotal;

          // Generate order number
          const orderCount = await prisma.order.count({
            where: { companyId: req.user.companyId }
          });
          const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${(orderCount + 1 + importedCount).toString().padStart(4, '0')}`;

          // Create order
          await prisma.order.create({
            data: {
              companyId: req.user.companyId,
              orderNumber,
              customerName,
              customerEmail,
              customerPhone: customerPhone.toString(),
              customerAddress,
              items: JSON.stringify(items),
              subtotal,
              tax: 0,
              shipping: 0,
              total: finalTotal,
              currency,
              status: ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'].includes(status) 
                ? status 
                : 'PENDING',
              notes,
            }
          });

          importedCount++;
        } catch (rowError) {
          errorCount++;
          errors.push(`Row ${i + 2}: ${rowError.message}`);
        }
      }

      // Clean up temp file
      try {
        await fs.unlink(tempFilePath);
      } catch (cleanupError) {
        logger.warn('Failed to delete temp file:', cleanupError);
      }

      logger.info(`Imported ${importedCount} orders for company ${req.user.companyId}`);

      res.json({
        success: true,
        data: {
          imported: importedCount,
          errors: errorCount,
          errorDetails: errors.length > 0 ? errors.slice(0, 10) : undefined // Limit error details
        },
        message: `Successfully imported ${importedCount} order(s)${errorCount > 0 ? `, ${errorCount} error(s)` : ''}`
      });
    } catch (parseError) {
      // Clean up temp file
      try {
        await fs.unlink(tempFilePath);
      } catch (cleanupError) {
        logger.warn('Failed to delete temp file:', cleanupError);
      }

      logger.error('Error parsing import file:', parseError);
      return res.status(400).json({
        success: false,
        error: { message: `Failed to parse file: ${parseError.message}` }
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * Send status notification to customer
 */
router.post('/:id/send-status-notification', authenticate, async (req, res, next) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        companyId: req.user.companyId
      },
      include: {
        conversations: true
      }
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        error: { message: 'Order not found' }
      });
    }

    if (!order.conversations || order.conversations.length === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'No conversations linked to this order' }
      });
    }

    const message = await generateStatusMessage(order, order.status, req.user.companyId);
    let sentCount = 0;
    const errors = [];

    for (const conversation of order.conversations) {
      try {
        // Find channel by companyId and channelType
        const channel = await prisma.channel.findFirst({
          where: {
            companyId: req.user.companyId,
            type: conversation.channelType,
            status: 'CONNECTED'
          }
        });
        
        if (channel) {
          if (channel.type === CHANNEL_TYPES.FACEBOOK && channel.accessToken) {
            await facebookService.sendMessage(
              channel.accessToken,
              conversation.userIdentifier,
              message
            );
            sentCount++;
            logger.info(`Status notification sent via Facebook for order ${order.orderNumber}`);
          } else if (channel.type === CHANNEL_TYPES.WHATSAPP && order.customerPhone) {
            await whatsappService.sendMessage(
              req.user.companyId,
              order.customerPhone,
              message
            );
            sentCount++;
            logger.info(`Status notification sent via WhatsApp for order ${order.orderNumber}`);
          }
        }
      } catch (notificationError) {
        logger.error(`Failed to send status notification:`, notificationError);
        errors.push(notificationError.message);
      }
    }

    if (sentCount === 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Failed to send notification. No active channels found.' }
      });
    }

    res.json({ 
      success: true, 
      message: `Notification sent to ${sentCount} channel(s)`,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/orders/validate-payment
 * Validate payment screenshot using AI
 */
router.post('/validate-payment', imageUpload.single('screenshot'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: { message: 'Payment screenshot is required' }
      });
    }

    const orderTotal = parseFloat(req.body.orderTotal) || 0;
    if (!orderTotal || orderTotal <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: 'Order total is required' }
      });
    }

    // Convert image to base64
    const imageBase64 = req.file.buffer.toString('base64');
    const imageMimeType = req.file.mimetype;

    // Use OpenAI Vision API to extract payment amount
    const OpenAI = (await import('openai')).default;
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const prompt = `أنت محلل صور للتحويلات البنكية. قم بتحليل هذه الصورة واستخراج المبلغ المدفوع بالجنيه المصري (EGP).

الرجاء:
1. البحث عن أي مبلغ مكتوب في الصورة
2. استخراج المبلغ بالجنيه المصري فقط (EGP)
3. تجاهل أي عملات أخرى
4. إرجاع المبلغ كرقم فقط بدون أي رموز أو نصوص

إذا لم تجد مبلغاً واضحاً، أعد "0".

أعد المبلغ فقط كرقم (مثال: 150 أو 150.50)`;

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: prompt
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${imageMimeType};base64,${imageBase64}`
              }
            }
          ]
        }
      ],
      max_tokens: 100
    });

    const extractedText = response.choices[0]?.message?.content?.trim() || '';
    
    // Extract number from response (handle various formats)
    const amountMatch = extractedText.match(/[\d,]+\.?\d*/);
    let extractedAmount = 0;
    
    if (amountMatch) {
      // Remove commas and convert to number
      extractedAmount = parseFloat(amountMatch[0].replace(/,/g, ''));
    }

    // Validate amount
    const isValid = extractedAmount > 0 && extractedAmount >= orderTotal;

    logger.info(`Payment validation: Order Total: ${orderTotal}, Extracted Amount: ${extractedAmount}, Valid: ${isValid}`);

    res.json({
      success: true,
      data: {
        isValid,
        amount: extractedAmount,
        orderTotal,
        extractedText: extractedText.substring(0, 200) // For debugging
      }
    });
  } catch (error) {
    logger.error('Error validating payment screenshot:', error);
    next(error);
  }
});

/**
 * POST /api/v1/orders/webhook/fawaterak_json/:companyId
 * Fawaterak webhook endpoint (JSON format - URL must end with _json)
 * IMPORTANT: This endpoint must be publicly accessible (no authentication)
 */
router.post('/webhook/fawaterak_json/:companyId', async (req, res, next) => {
  try {
    const { companyId } = req.params;
    const { orderId } = req.query; // May be in URL query params
    const webhookData = req.body;

    logger.info('🔔 Fawaterak webhook received for order:', {
      companyId,
      orderIdFromQuery: orderId,
      webhookData: JSON.stringify(webhookData, null, 2),
    });

    // Respond immediately to Fawaterak (within 5 seconds)
    res.status(200).json({ success: true, message: 'Webhook received' });

    // Process webhook asynchronously
    try {
      // Try to get orderId from multiple sources:
      // 1. Query parameters (if Fawaterak preserves them)
      // 2. Payload data (payLoad.orderId)
      // 3. Find by fawaterakInvoiceId
      let finalOrderId = orderId;
      
      if (!finalOrderId && webhookData.payLoad) {
        finalOrderId = webhookData.payLoad.orderId;
      }
      
      if (!finalOrderId && webhookData.pay_load) {
        finalOrderId = webhookData.pay_load.orderId;
      }
      
      if (!finalOrderId && webhookData.payload) {
        finalOrderId = webhookData.payload.orderId;
      }

      // If still no orderId, try to find order by fawaterakInvoiceId
      let order = null;
      const fawaterakInvoiceId = webhookData.invoice_id || webhookData.invoiceId;
      
      if (finalOrderId) {
        order = await prisma.order.findUnique({
          where: { id: finalOrderId },
        });
      } else if (fawaterakInvoiceId) {
        // Search for order by fawaterakInvoiceId in metadata
        const orders = await prisma.order.findMany({
          where: {
            companyId: companyId,
            status: { in: ['PENDING', 'CONFIRMED'] },
          },
        });
        
        for (const o of orders) {
          const metadata = JSON.parse(o.metadata || '{}');
          if (metadata.fawaterakInvoiceId === fawaterakInvoiceId.toString()) {
            order = o;
            finalOrderId = o.id;
            break;
          }
        }
      }

      if (!order) {
        logger.warn(`Order not found. orderId: ${finalOrderId}, fawaterakInvoiceId: ${fawaterakInvoiceId}, companyId: ${companyId}`);
        return;
      }

      // Extract payment status from Fawaterak webhook
      // Fawaterak uses 'invoice_status' field
      const invoiceStatus = webhookData.invoice_status || webhookData.status || webhookData.invoiceStatus;
      const isPaid = invoiceStatus === 'paid' || invoiceStatus === 'success' || invoiceStatus === 'completed';

      if (isPaid && (order.status === 'PENDING' || order.status === 'CONFIRMED')) {
        // Update order status to PAID (not just CONFIRMED)
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: 'PAID',
            paymentMethod: 'fawaterak',
            paymentId: (fawaterakInvoiceId || webhookData.invoice_id || webhookData.invoiceId)?.toString(),
            paidAt: new Date(),
            metadata: JSON.stringify({
              ...JSON.parse(order.metadata || '{}'),
              fawaterakInvoiceId: fawaterakInvoiceId || webhookData.invoice_id || webhookData.invoiceId,
              fawaterakPaymentMethod: webhookData.payment_method || webhookData.paymentMethod,
              fawaterakReferenceNumber: webhookData.referenceNumber || webhookData.reference_number,
              fawaterakWebhookData: webhookData, // Store full webhook data for debugging
              paidAt: new Date().toISOString(),
            }),
          },
        });

        logger.info(`✅ Order ${order.orderNumber} marked as PAID via Fawaterak webhook`, {
          orderId: order.id,
          fawaterakInvoiceId: fawaterakInvoiceId || webhookData.invoice_id,
          invoiceStatus,
        });
      } else {
        logger.info(`Fawaterak webhook received but order not updated`, {
          orderId: order.id,
          orderStatus: order.status,
          invoiceStatus,
          isPaid,
        });
      }
    } catch (webhookError) {
      logger.error('Error processing Fawaterak webhook:', {
        companyId,
        orderId,
        error: webhookError.message,
      });
    }
  } catch (error) {
    logger.error('Fawaterak webhook error:', error);
    // Still respond 200 to prevent Fawaterak retries
    res.status(200).json({
      success: false,
      message: error.message,
    });
  }
});

export default router;

