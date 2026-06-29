/**
 * Script to send test SMS to last user in system
 * Usage: node scripts/send-sms-to-last-user.js
 */

import { prisma } from '../src/config/database.js';
import { smsService } from '../src/services/sms.service.js';
import { logger } from '../src/config/logger.js';
import dotenv from 'dotenv';

dotenv.config();

async function sendSmsToLastUser() {
  try {
    console.log('🔍 Searching for last user in system...\n');

    // Get last user (most recently created)
    const lastUser = await prisma.user.findFirst({
      orderBy: { createdAt: 'desc' },
      include: { company: true }
    });

    if (!lastUser) {
      console.error('❌ No users found in system');
      process.exit(1);
    }

    console.log('✅ Found last user:');
    console.log(`   ID: ${lastUser.id}`);
    console.log(`   Name: ${lastUser.name}`);
    console.log(`   Email: ${lastUser.email}`);
    console.log(`   User Phone: ${lastUser.phone || 'N/A'}`);
    console.log(`   Company Phone: ${lastUser.company?.phone || 'N/A'}\n`);

    // Get phone number (user phone or company phone)
    const phone = lastUser.phone || lastUser.company?.phone;

    if (!phone) {
      console.error('❌ Last user does not have a phone number');
      console.log('\nUser details:');
      console.log(JSON.stringify({
        id: lastUser.id,
        name: lastUser.name,
        email: lastUser.email,
        hasUserPhone: !!lastUser.phone,
        hasCompanyPhone: !!lastUser.company?.phone
      }, null, 2));
      process.exit(1);
    }

    const userName = lastUser.name || 'عميل';
    const testPlanName = 'باقة الاختبار';
    const companyId = lastUser.companyId || lastUser.company?.id;

    console.log(`📱 Sending SMS to: ${phone}`);
    console.log(`   User: ${userName}`);
    console.log(`   Plan: ${testPlanName}\n`);

    const result = await smsService.sendSubscriptionActivatedSms(
      phone,
      userName,
      testPlanName,
      companyId
    );

    if (result.success) {
      console.log('✅ SMS sent successfully!');
      console.log(`   SMS ID: ${result.smsId || 'N/A'}`);
      console.log(`   Response Code: ${result.code || 'N/A'}`);
      console.log(`   Message: ${result.message || 'Success'}\n`);
      console.log('📨 SMS Content:');
      console.log(`   "تم تفعيل اشتراك ${testPlanName} بنجاح! 🎉"\n`);
    } else {
      console.error('❌ Failed to send SMS');
      console.error(`   Error Code: ${result.code || 'N/A'}`);
      console.error(`   Error Message: ${result.message || 'Unknown error'}\n`);
      process.exit(1);
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
sendSmsToLastUser();

