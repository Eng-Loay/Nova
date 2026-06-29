/**
 * ===========================================
 * Script to get last chat and last 20 messages
 * ===========================================
 */

import { prisma } from './src/config/database.js';
import { logger } from './src/config/logger.js';

async function getLastChat() {
  try {
    console.log('🔍 جاري البحث عن آخر محادثة...\n');

    // Get the last conversation (ordered by lastMessageAt)
    const lastConversation = await prisma.conversation.findFirst({
      orderBy: { lastMessageAt: 'desc' },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 20, // Get last 20 messages
        },
      },
    });

    if (!lastConversation) {
      console.log('❌ لا توجد محادثات في قاعدة البيانات');
      return;
    }

    console.log('✅ تم العثور على آخر محادثة!\n');
    console.log('═══════════════════════════════════════════════════════════');
    console.log('📋 معلومات المحادثة:');
    console.log('═══════════════════════════════════════════════════════════');
    console.log(`🆔 معرف المحادثة: ${lastConversation.id}`);
    console.log(`🏢 الشركة: ${lastConversation.company.name} (${lastConversation.company.slug})`);
    console.log(`👤 معرف المستخدم: ${lastConversation.userIdentifier}`);
    console.log(`📛 الاسم: ${lastConversation.userName || 'غير محدد'}`);
    console.log(`📧 البريد الإلكتروني: ${lastConversation.userEmail || 'غير محدد'}`);
    console.log(`📱 الهاتف: ${lastConversation.userPhone || 'غير محدد'}`);
    console.log(`📺 القناة: ${lastConversation.channelType}`);
    console.log(`📊 الحالة: ${lastConversation.status}`);
    console.log(`✅ تم الحل: ${lastConversation.isResolved ? 'نعم' : 'لا'}`);
    console.log(`📅 تاريخ الإنشاء: ${lastConversation.createdAt.toLocaleString('ar-EG')}`);
    console.log(`🕐 آخر رسالة: ${lastConversation.lastMessageAt.toLocaleString('ar-EG')}`);
    console.log(`💬 عدد الرسائل الإجمالي: ${lastConversation.messages.length}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    // Reverse messages to show from oldest to newest
    const messages = lastConversation.messages.reverse();

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`💬 آخر ${messages.length} رسالة:`);
    console.log('═══════════════════════════════════════════════════════════\n');

    messages.forEach((message, index) => {
      const roleEmoji = message.role === 'USER' ? '👤' : message.role === 'ASSISTANT' ? '🤖' : '⚙️';
      const roleName = message.role === 'USER' ? 'المستخدم' : message.role === 'ASSISTANT' ? 'المساعد' : 'النظام';
      
      console.log(`[${index + 1}] ${roleEmoji} ${roleName}`);
      console.log(`    الوقت: ${message.createdAt.toLocaleString('ar-EG')}`);
      console.log(`    المحتوى:`);
      console.log(`    ${message.content}`);
      
      if (message.isVoice) {
        console.log(`    🔊 رسالة صوتية (المدة: ${message.voiceDuration || 'غير محدد'} ثانية)`);
        if (message.transcription) {
          console.log(`    📝 النص: ${message.transcription}`);
        }
      }
      
      if (message.tokens) {
        console.log(`    🪙 الرموز المستخدمة: ${message.tokens}`);
      }
      
      console.log('');
    });

    console.log('═══════════════════════════════════════════════════════════');
    console.log('✅ تم الانتهاء من قراءة المحادثة');
    console.log('═══════════════════════════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ خطأ في جلب المحادثة:', error);
    logger.error('Error getting last chat:', error);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
getLastChat();

