/**
 * سكريبت للتحقق من حالة اتصال إنستغرام
 * يفحص: الاتصال، الإرسال، الاستقبال، والصلاحيات
 */

import { prisma } from '../src/config/database.js';
import { instagramService } from '../src/services/instagram.service.js';
import axios from 'axios';
import { logger } from '../src/config/logger.js';

async function checkInstagramConnection() {
  try {
    console.log('\n========================================');
    console.log('🔍 فحص اتصال إنستغرام');
    console.log('========================================\n');

    // الحصول على جميع الشركات
    const companies = await prisma.company.findMany({
      select: { id: true, name: true }
    });

    if (companies.length === 0) {
      console.log('❌ لا توجد شركات في النظام');
      return;
    }

    for (const company of companies) {
      console.log(`\n📋 الشركة: ${company.name} (${company.id})`);
      console.log('─'.repeat(50));

      // 1. فحص حالة الاتصال
      console.log('\n1️⃣ فحص حالة الاتصال...');
      const status = await instagramService.getStatus(company.id);
      console.log('   الحالة:', status.status);
      
      if (status.status === 'connected') {
        console.log('   ✅ الحساب متصل');
        console.log('   👤 اسم المستخدم:', status.username);
        console.log('   📸 ID الحساب:', status.pageId);
      } else if (status.status === 'error') {
        console.log('   ❌ خطأ:', status.message);
      } else {
        console.log('   ⚠️  الحساب غير متصل');
        continue;
      }

      // 2. فحص القناة في قاعدة البيانات
      console.log('\n2️⃣ فحص القناة في قاعدة البيانات...');
      const channel = await prisma.channel.findFirst({
        where: {
          companyId: company.id,
          type: 'INSTAGRAM'
        }
      });

      if (!channel) {
        console.log('   ⚠️  لا توجد قناة إنستغرام');
        continue;
      }

      console.log('   ✅ القناة موجودة');
      console.log('   🔑 Access Token:', channel.accessToken ? 'موجود' : 'غير موجود');
      console.log('   📱 Instagram Account ID:', channel.pageId);
      console.log('   📊 الحالة:', channel.status);

      if (!channel.accessToken || !channel.pageId) {
        console.log('   ❌ البيانات غير كاملة');
        continue;
      }

      // 3. فحص صلاحية الـ Token والصلاحيات (debug_token)
      console.log('\n3️⃣ فحص صلاحية الـ Access Token والصلاحيات...');
      const appToken = channel.appId && channel.appSecret
        ? Buffer.from(`${channel.appId}:${channel.appSecret}`).toString('base64')
        : null;
      try {
        const debugUrl = `https://graph.facebook.com/v18.0/debug_token?` +
          `input_token=${channel.accessToken}` +
          `&access_token=${channel.appId}|${channel.appSecret}`;
        const tokenDebug = await axios.get(debugUrl);
        const data = tokenDebug.data?.data;
        if (data) {
          console.log('   ✅ الـ Token صالح');
          console.log('   📅 ينتهي في:', data.expires_at ? new Date(data.expires_at * 1000).toISOString() : 'لا ينتهي');
          console.log('   📋 الصلاحيات:', data.scopes?.join(', ') || '(غير متوفرة)');
          const hasManage = data.scopes?.includes('instagram_manage_messages');
          console.log('   instagram_manage_messages:', hasManage ? '✅' : '❌ غير موجودة - استخدم التطبيق التجريبي');
        }
      } catch (tokenError) {
        console.log('   ❌ الـ Token غير صالح أو منتهي الصلاحية');
        if (tokenError.response?.data) {
          console.log('   📄 تفاصيل الخطأ:', JSON.stringify(tokenError.response.data, null, 2));
        }
      }

      // 4. فحص معلومات حساب إنستغرام
      console.log('\n4️⃣ فحص معلومات حساب إنستغرام...');
      try {
        const accountInfo = await instagramService.getAccountInfo(
          channel.accessToken,
          channel.pageId
        );
        if (accountInfo) {
          console.log('   ✅ تم الحصول على معلومات الحساب');
          console.log('   👤 اسم المستخدم:', accountInfo.username);
          console.log('   📛 الاسم:', accountInfo.name);
          console.log('   👥 عدد المتابعين:', accountInfo.followers_count);
        } else {
          console.log('   ❌ فشل الحصول على معلومات الحساب');
        }
      } catch (error) {
        console.log('   ❌ خطأ في الحصول على معلومات الحساب:', error.message);
      }

      // 5. فحص الصلاحيات المطلوبة
      console.log('\n5️⃣ فحص الصلاحيات...');
      try {
        const permissionsResponse = await axios.get(
          `https://graph.facebook.com/v18.0/${channel.pageId}/subscribed_apps`,
          {
            params: {
              access_token: channel.accessToken
            }
          }
        );
        console.log('   ✅ التطبيقات المشتركة:', permissionsResponse.data);
      } catch (permError) {
        console.log('   ⚠️  لا يمكن فحص الصلاحيات:', permError.message);
      }

      // 6. فحص Webhook
      console.log('\n6️⃣ فحص Webhook...');
      const webhookUrl = process.env.INSTAGRAM_WEBHOOK_URL || process.env.WEBHOOK_BASE_URL;
      if (webhookUrl) {
        console.log('   🔗 رابط Webhook:', webhookUrl);
        console.log('   ✅ Webhook URL موجود');
      } else {
        console.log('   ⚠️  Webhook URL غير محدد');
      }

      // 7. فحص أحدث المحادثات
      console.log('\n7️⃣ فحص أحدث المحادثات...');
      const recentConversations = await prisma.conversation.findMany({
        where: {
          companyId: company.id,
          channelType: 'INSTAGRAM'
        },
        orderBy: {
          lastMessageAt: 'desc'
        },
        take: 5,
        include: {
          messages: {
            orderBy: {
              createdAt: 'desc'
            },
            take: 1
          }
        }
      });

      if (recentConversations.length > 0) {
        console.log(`   ✅ يوجد ${recentConversations.length} محادثة حديثة`);
        recentConversations.forEach((conv, index) => {
          console.log(`   ${index + 1}. محادثة ${conv.id}: ${conv.userName || conv.userIdentifier}`);
          if (conv.messages.length > 0) {
            const lastMsg = conv.messages[0];
            console.log(`      آخر رسالة: ${lastMsg.role} - ${lastMsg.content.substring(0, 50)}...`);
          }
        });
      } else {
        console.log('   ⚠️  لا توجد محادثات حديثة');
      }

      console.log('\n' + '='.repeat(50));
    }

    console.log('\n✅ انتهى الفحص\n');

  } catch (error) {
    console.error('❌ خطأ في الفحص:', error);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// تشغيل السكريبت
checkInstagramConnection();
