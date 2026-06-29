/**
 * ===========================================
 * ترتيب منتجات Knots بحيث يبدأ بـ "منتج Knots 116"
 * ===========================================
 * يحدّث حقول updatedAt للمنتجات بحيث:
 * - منتج Knots 116 يظهر أولاً
 * - ثم 115، 114، 113 ... إلى الأصغر
 * - أي منتج آخر (غير منتج Knots N) يظهر في النهاية
 *
 * التشغيل: node scripts/sort-knots-products-116-first.js
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

const KNOTS_TITLE_REGEX = /منتج\s*Knots\s*(\d+)/i;

function extractKnotsNumber(title) {
  const m = (title || '').match(KNOTS_TITLE_REGEX);
  return m ? parseInt(m[1], 10) : null;
}

async function sortKnotsProducts116First() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';

    console.log('🔍 جاري البحث عن الشركة...\n');

    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      include: { company: true },
    });

    if (!user || !user.companyId) {
      console.error(`❌ المستخدم غير موجود أو ليس لديه شركة: ${userEmail}`);
      process.exit(1);
    }

    const companyId = user.companyId;
    console.log(`✅ تم العثور على الشركة: ${user.company.name} (ID: ${companyId})\n`);

    const allProducts = await prisma.product.findMany({
      where: { companyId, inStock: true },
      orderBy: { updatedAt: 'desc' },
    });

    console.log(`📦 إجمالي المنتجات (متوفرة): ${allProducts.length}\n`);

    const withNumber = allProducts
      .map((p) => ({ product: p, num: extractKnotsNumber(p.title) }))
      .filter((x) => x.num !== null);
    const withoutNumber = allProducts.filter((p) => extractKnotsNumber(p.title) === null);

    // ترتيب: الأكبر أولاً (116، 115، 114 ...)
    withNumber.sort((a, b) => b.num - a.num);

    const sortedForUpdate = [...withNumber.map((x) => x.product), ...withoutNumber];
    const now = new Date();

    console.log('🔄 تحديث الترتيب (updatedAt) بحيث يظهر منتج Knots 116 أولاً:\n');

    let updatedCount = 0;
    for (let i = 0; i < sortedForUpdate.length; i++) {
      const product = sortedForUpdate[i];
      const num = extractKnotsNumber(product.title);
      // الأحدث أولاً في API: أول منتج يأخذ أحدث وقت
      const newUpdatedAt = new Date(now.getTime() - (sortedForUpdate.length - 1 - i) * 1000);

      await prisma.product.update({
        where: { id: product.id },
        data: { updatedAt: newUpdatedAt },
      });

      const label = num !== null ? `Knots ${num}` : '(منتج آخر)';
      console.log(`   ${updatedCount + 1}. ${product.title} → ${label}`);
      updatedCount++;
    }

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log(`✅ تم الانتهاء! تم تحديث ترتيب ${updatedCount} منتج(ات)`);
    console.log('   الترتيب الآن: منتج Knots 116 (أولاً) ← ثم 115، 114، 113 ...');
    console.log('═══════════════════════════════════════════════════════════\n');

    logger.info(`Sorted Knots products 116-first for company ${companyId}, updated ${updatedCount} products`);
  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    logger.error('Error sorting Knots products 116-first:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

sortKnotsProducts116First();
