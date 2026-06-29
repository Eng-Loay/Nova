import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function clearWhatsAppSessions() {
  try {
    console.log('\n🧹 بدء مسح جلسات الواتساب...\n');

    // Delete all WhatsApp sessions from database
    const deletedSessions = await prisma.whatsAppSession.deleteMany({});
    console.log(`✅ تم حذف ${deletedSessions.count} جلسة من قاعدة البيانات`);

    // Also update channel status to DISCONNECTED for all WhatsApp channels
    const { CHANNEL_TYPES, CHANNEL_STATUS } = await import('../src/config/constants.js');
    
    const updatedChannels = await prisma.channel.updateMany({
      where: {
        type: CHANNEL_TYPES.WHATSAPP,
        status: { not: CHANNEL_STATUS.DISCONNECTED }
      },
      data: {
        status: CHANNEL_STATUS.DISCONNECTED,
        accessToken: null,
      }
    });
    console.log(`✅ تم تحديث حالة ${updatedChannels.count} قناة واتساب إلى منفصلة`);

    console.log('\n✅ تم مسح جميع جلسات الواتساب بنجاح!\n');
    console.log('📝 ملاحظة: سيحتاج المستخدمون إلى إعادة ربط حساب واتساب عن طريق مسح QR Code جديد');
    
    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ خطأ في مسح الجلسات:', error.message);
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

clearWhatsAppSessions();
