/**
 * ===========================================
 * Enable "hide COD when add-ons" for all products
 * ===========================================
 * تفعيل خيار "الخيارات الإضافية غير مصرح لها بالدفع عند الاستلام"
 * لجميع منتجات شركة karim.samir.m.h.m@gmail.com
 *
 * عند تفعيل هذا الخيار، يختفي خيار الدفع عند الاستلام إذا اختار العميل
 * أي خيار إضافي لهذا المنتج.
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

const COMPANY_USER_EMAIL = 'karim.samir.m.h.m@gmail.com';

async function enableHideCodWhenAddOnsForCompany() {
  try {
    console.log('🔍 جاري البحث عن الشركة...\n');

    const user = await prisma.user.findUnique({
      where: { email: COMPANY_USER_EMAIL },
      include: { company: true },
    });

    if (!user || !user.companyId) {
      console.error(`❌ المستخدم غير موجود أو ليس لديه شركة: ${COMPANY_USER_EMAIL}`);
      process.exit(1);
    }

    const companyId = user.companyId;
    console.log(`✅ تم العثور على الشركة: ${user.company.name} (ID: ${companyId})\n`);

    const allProducts = await prisma.product.findMany({
      where: { companyId },
      orderBy: { title: 'asc' },
    });

    if (allProducts.length === 0) {
      console.log('⚠️  لا توجد منتجات في قاعدة البيانات');
      process.exit(0);
    }

    console.log(`📦 تم العثور على ${allProducts.length} منتج(ات)\n`);
    console.log('🔄 تفعيل "إخفاء الدفع عند الاستلام عند اختيار إضافات" لكل المنتجات...\n');

    let updatedCount = 0;

    for (const product of allProducts) {
      let existingMetadata = {};
      if (product.metadata) {
        try {
          existingMetadata = JSON.parse(product.metadata);
        } catch (e) {
          existingMetadata = {};
        }
      }

      if (existingMetadata.hideCodWhenAddOns === true) {
        console.log(`   ⏭️  ${product.title} — مفعّل مسبقاً`);
        continue;
      }

      const updatedMetadata = {
        ...existingMetadata,
        hideCodWhenAddOns: true,
      };

      await prisma.product.update({
        where: { id: product.id },
        data: { metadata: JSON.stringify(updatedMetadata) },
      });

      console.log(`   ✅ ${product.title}`);
      updatedCount++;
    }

    console.log('\n═══════════════════════════════════════════════════════════');
    console.log(`✅ تم الانتهاء! تم تفعيل الخيار لـ ${updatedCount} منتج(ات)`);
    console.log('   الخيارات الإضافية غير مصرح لها بالدفع عند الاستلام');
    console.log('═══════════════════════════════════════════════════════════\n');

    logger.info(`Enabled hideCodWhenAddOns for ${updatedCount} products, company ${companyId}`);
  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    logger.error('Error enabling hideCodWhenAddOns for company products:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

enableHideCodWhenAddOnsForCompany();
