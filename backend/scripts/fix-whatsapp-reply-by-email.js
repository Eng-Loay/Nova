/**
 * Fix WhatsApp not replying for a company by user email.
 * Checks: User -> Company -> botEnabled, Channel (WhatsApp) status.
 * If botEnabled is false, enables it.
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

const USER_EMAIL = 'karim.samir.m.h.m@gmail.com';

async function main() {
  console.log('🔍 Looking up user:', USER_EMAIL, '\n');

  const user = await prisma.user.findUnique({
    where: { email: USER_EMAIL },
    include: {
      company: {
        include: {
          channels: {
            where: { type: 'WHATSAPP' },
            select: { id: true, type: true, status: true, phoneNumber: true, lastActiveAt: true },
          },
        },
      },
    },
  });

  if (!user) {
    console.log('❌ No user found with email:', USER_EMAIL);
    process.exit(1);
  }

  if (!user.companyId || !user.company) {
    console.log('❌ User has no company linked.');
    process.exit(1);
  }

  const company = user.company;
  const whatsappChannel = company.channels && company.channels[0] ? company.channels[0] : null;

  console.log('📋 Company:', company.name);
  console.log('   ID:', company.id);
  console.log('   botEnabled:', company.botEnabled);
  console.log('   isActive:', company.isActive);
  console.log('   messageLimit:', company.messageLimit);
  console.log('   messagesUsed:', company.messagesUsed);
  console.log('   openaiApiKey:', company.openaiApiKey && company.openaiApiKey.trim() ? 'SET (company)' : 'using env');
  console.log('   WhatsApp channel:', whatsappChannel ? `${whatsappChannel.status} (phone: ${whatsappChannel.phoneNumber || 'N/A'})` : 'NOT FOUND');
  if (whatsappChannel?.lastActiveAt) {
    console.log('   WhatsApp lastActiveAt:', whatsappChannel.lastActiveAt.toISOString());
  }
  console.log('');

  if (!company.botEnabled) {
    console.log('⚠️  Bot is DISABLED for this company. Enabling it now...');
    await prisma.company.update({
      where: { id: company.id },
      data: { botEnabled: true },
    });
    console.log('✅ botEnabled set to true. WhatsApp should now reply to customers.\n');
  } else {
    console.log('ℹ️  Bot is already enabled. If WhatsApp still does not reply, check:');
    console.log('   - WhatsApp channel status (should be CONNECTED)');
    console.log('   - Backend logs: pm2 logs chatbot-backend');
    console.log('   - Subscription plan has whatsappEnabled: true\n');
  }

  if (!whatsappChannel) {
    console.log('⚠️  No WhatsApp channel found for this company. They need to connect WhatsApp in the dashboard.');
  } else if (whatsappChannel.status !== 'CONNECTED') {
    console.log('⚠️  WhatsApp channel status is', whatsappChannel.status, '- reconnecting in the dashboard may fix replies.');
  }

  if (company.messagesUsed >= company.messageLimit) {
    console.log('⚠️  Message limit reached (' + company.messagesUsed + '/' + company.messageLimit + '). Bot will send limit message only. Upgrade plan or reset usage.');
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
