/**
 * Clean WhatsApp for one company by user email:
 * - Delete session folder on disk
 * - Clear ResponseCache (RAG cache)
 * - Delete WhatsAppSession records for company
 * - Update Channel: DISCONNECTED, clear sessionData & qrCode
 * Run from backend dir: node scripts/cleanup-company-whatsapp.js
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();
const USER_EMAIL = 'karim.samir.m.h.m@gmail.com';

const SESSION_BASE = process.env.WHATSAPP_SESSION_PATH || './sessions/whatsapp';

async function main() {
  console.log('\n🧹 تنظيف الواتساب لشركة:', USER_EMAIL, '\n');

  const user = await prisma.user.findUnique({
    where: { email: USER_EMAIL },
    include: { company: true },
  });

  if (!user?.companyId || !user.company) {
    console.log('❌ لا يوجد مستخدم أو شركة مرتبطة بهذا البريد.');
    process.exit(1);
  }

  const companyId = user.company.id;
  const companyName = user.company.name;
  console.log('📋 الشركة:', companyName, '| ID:', companyId);

  // 1) Delete session folder on disk
  const sessionDir = path.join(SESSION_BASE, `session-${companyId}`);
  if (fs.existsSync(sessionDir)) {
    fs.rmSync(sessionDir, { recursive: true, force: true });
    console.log('✅ تم حذف مجلد الجلسة:', sessionDir);
  } else {
    console.log('ℹ️  مجلد الجلسة غير موجود:', sessionDir);
  }

  // 2) Clear ResponseCache for company
  const cacheDeleted = await prisma.responseCache.deleteMany({
    where: { companyId },
  });
  console.log('✅ تم مسح', cacheDeleted.count, 'سجل كاش ردود (RAG) للشركة');

  // 3) Delete WhatsAppSession records for company
  const sessionDeleted = await prisma.whatsAppSession.deleteMany({
    where: { companyId },
  });
  console.log('✅ تم حذف', sessionDeleted.count, 'سجل جلسة واتساب من DB');

  // 4) Update WhatsApp channel: DISCONNECTED, clear sessionData & qrCode
  const channel = await prisma.channel.findFirst({
    where: { companyId, type: 'WHATSAPP' },
  });
  if (channel) {
    await prisma.channel.update({
      where: { id: channel.id },
      data: {
        status: 'DISCONNECTED',
        sessionData: null,
        qrCode: null,
        phoneNumber: null,
      },
    });
    console.log('✅ تم تحديث قناة الواتساب: منفصلة ومسح sessionData و qrCode');
  } else {
    console.log('ℹ️  لا توجد قناة واتساب للشركة في DB');
  }

  console.log('\n✅ انتهى التنظيف. الخطوة التالية:');
  console.log('   1) أعد تشغيل السيرفر: pm2 restart chatbot-backend');
  console.log('   2) من لوحة الشركة: اربط واتساب من جديد (مسح QR برقم جديد إذا لزم)\n');
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('❌ خطأ:', e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
