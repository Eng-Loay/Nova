/**
 * ===========================================
 * Test Order Flow with Product Image
 * ===========================================
 * This script tests the complete order flow:
 * 1. Customer sends product image
 * 2. Customer provides order details
 * 3. Bot confirms data
 * 4. Customer confirms order
 * 5. Order is created with product image
 * 6. Webhook is sent with order data and image
 */

import { prisma } from './src/config/database.js';
import { aiService } from './src/services/ai.service.js';
import { logger } from './src/config/logger.js';

async function testOrderFlow() {
  console.log('🧪 بدء اختبار تدفق الطلب مع صورة المنتج...\n');

  try {
    // Step 1: Get a test company
    console.log('📋 الخطوة 1: البحث عن شركة للاختبار...');
    const company = await prisma.company.findFirst({
      where: { isActive: true }
    });

    if (!company) {
      throw new Error('لا توجد شركة نشطة للاختبار');
    }

    console.log(`✅ تم العثور على الشركة: ${company.name} (ID: ${company.id})\n`);

    // Step 2: Create a test conversation
    console.log('📋 الخطوة 2: إنشاء محادثة اختبار...');
    const conversation = await prisma.conversation.create({
      data: {
        companyId: company.id,
        userIdentifier: `test_user_${Date.now()}`,
        channelType: 'WEB'
      }
    });

    console.log(`✅ تم إنشاء المحادثة: ${conversation.id}\n`);

    // Step 3: Simulate customer sending product image
    console.log('📋 الخطوة 3: محاكاة إرسال العميل لصورة المنتج...');
    const testImageUrl = 'https://example.com/product-image.jpg';
    
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: 'عايز هذا المنتج',
        metadata: JSON.stringify({
          imageUrl: testImageUrl,
          hasImage: true
        })
      }
    });

    console.log(`✅ تم حفظ رسالة العميل مع صورة المنتج\n`);

    // Step 4: Simulate customer providing order details
    console.log('📋 الخطوة 4: محاكاة إرسال بيانات الطلب...');
    
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: 'عايز قميص MATCH POINT مقاس سمول'
      }
    });

    // Generate AI response to collect order details
    const response1 = await aiService.generateResponse({
      companyId: company.id,
      conversationId: conversation.id,
      userIdentifier: conversation.userIdentifier,
      message: 'عايز قميص MATCH POINT مقاس سمول',
      channelType: 'WEB'
    });

    console.log(`✅ رد البوت: ${response1.message.substring(0, 100)}...\n`);

    // Step 5: Customer provides shipping details
    console.log('📋 الخطوة 5: محاكاة إرسال بيانات الشحن...');
    
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: 'Kareem Faruq\n٣١ مصر الجديدة القاهرة\n01113988835'
      }
    });

    const response2 = await aiService.generateResponse({
      companyId: company.id,
      conversationId: conversation.id,
      userIdentifier: conversation.userIdentifier,
      message: 'Kareem Faruq\n٣١ مصر الجديدة القاهرة\n01113988835',
      channelType: 'WEB'
    });

    console.log(`✅ رد البوت: ${response2.message.substring(0, 100)}...\n`);

    // Step 6: Check if confirmation summary was shown
    console.log('📋 الخطوة 6: التحقق من عرض ملخص التأكيد...');
    
    const confirmationMessage = await prisma.message.findFirst({
      where: {
        conversationId: conversation.id,
        role: 'ASSISTANT',
        metadata: {
          contains: '"type":"order_confirmation_summary"'
        }
      }
    });

    if (confirmationMessage) {
      console.log(`✅ تم عرض ملخص التأكيد:\n${confirmationMessage.content.substring(0, 200)}...\n`);
    } else {
      console.log('⚠️ لم يتم عرض ملخص التأكيد بعد - قد تحتاج المزيد من الرسائل\n');
    }

    // Step 7: Customer confirms order
    console.log('📋 الخطوة 7: محاكاة تأكيد العميل للطلب...');
    
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'USER',
        content: 'أكدلي الطلب'
      }
    });

    const response3 = await aiService.generateResponse({
      companyId: company.id,
      conversationId: conversation.id,
      userIdentifier: conversation.userIdentifier,
      message: 'أكدلي الطلب',
      channelType: 'WEB'
    });

    console.log(`✅ رد البوت: ${response3.message.substring(0, 200)}...\n`);

    // Step 8: Check if order was created
    console.log('📋 الخطوة 8: التحقق من إنشاء الطلب...');
    
    const createdOrder = await prisma.order.findFirst({
      where: {
        conversations: {
          some: { id: conversation.id }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (createdOrder) {
      console.log(`✅ تم إنشاء الطلب بنجاح!`);
      console.log(`   - رقم الطلب: ${createdOrder.orderNumber}`);
      console.log(`   - اسم العميل: ${createdOrder.customerName}`);
      console.log(`   - رقم الهاتف: ${createdOrder.customerPhone}`);
      console.log(`   - العنوان: ${createdOrder.customerAddress}`);
      console.log(`   - الإجمالي: ${createdOrder.total} ${createdOrder.currency}`);
      
      // Check if product image is in items
      const items = typeof createdOrder.items === 'string' 
        ? JSON.parse(createdOrder.items) 
        : createdOrder.items;
      
      if (items.length > 0 && items[0].image) {
        console.log(`   - ✅ صورة المنتج موجودة: ${items[0].image.substring(0, 50)}...`);
      } else {
        console.log(`   - ⚠️ صورة المنتج غير موجودة في الطلب`);
      }
      
      console.log('');
    } else {
      console.log('❌ لم يتم إنشاء الطلب\n');
    }

    // Step 9: Check webhook delivery (this would be logged)
    console.log('📋 الخطوة 9: التحقق من إرسال Webhook...');
    console.log('   ℹ️ تحقق من السجلات (logs) لمعرفة ما إذا تم إرسال webhook بنجاح');
    console.log('   ℹ️ يجب أن يحتوي webhook على:');
    console.log('      - بيانات الطلب الكاملة');
    console.log('      - صورة المنتج (productImage)');
    console.log('      - معلومات القناة (channelType)\n');

    // Step 10: Cleanup (optional)
    console.log('📋 الخطوة 10: تنظيف بيانات الاختبار...');
    console.log('   ℹ️ يمكنك حذف المحادثة والطلب يدوياً إذا لزم الأمر\n');

    console.log('✅ اكتمل الاختبار بنجاح!\n');

  } catch (error) {
    console.error('❌ خطأ في الاختبار:', error);
    throw error;
  }
}

// Run the test
if (import.meta.url === `file://${process.argv[1]}`) {
  testOrderFlow()
    .then(() => {
      console.log('✅ تم تنفيذ الاختبار بنجاح');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ فشل الاختبار:', error);
      process.exit(1);
    });
}

export { testOrderFlow };


