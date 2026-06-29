/**
 * ===========================================
 * Script to Copy Extra Features to All Products
 * ===========================================
 * This script copies extraFeatures (additional options) from one product
 * to all other products for karim.samir.m.h.m@gmail.com company
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function copyExtraFeaturesToAllProducts() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    console.log('🔍 جاري البحث عن الشركة...\n');
    
    // Find user and company
    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      include: { company: true }
    });

    if (!user || !user.companyId) {
      console.error(`❌ المستخدم غير موجود أو ليس لديه شركة: ${userEmail}`);
      process.exit(1);
    }

    const companyId = user.companyId;
    console.log(`✅ تم العثور على الشركة: ${user.company.name} (ID: ${companyId})\n`);

    // Get all products for this company
    const allProducts = await prisma.product.findMany({
      where: { companyId },
      orderBy: { createdAt: 'desc' }
    });

    if (allProducts.length === 0) {
      console.log('⚠️  لا توجد منتجات في قاعدة البيانات');
      process.exit(0);
    }

    console.log(`📦 تم العثور على ${allProducts.length} منتج(ات)\n`);

    // Find a product that has extraFeatures
    const sourceProduct = allProducts.find(p => p.extraFeatures && p.extraFeatures.trim() !== '');

    if (!sourceProduct) {
      console.log('⚠️  لا يوجد منتج يحتوي على خيارات إضافية لنسخها');
      console.log('   يرجى إضافة خيارات إضافية لأحد المنتجات أولاً');
      process.exit(0);
    }

    console.log('📋 المنتج المصدر (الذي سيتم نسخ الخيارات الإضافية منه):');
    console.log(`   الاسم: ${sourceProduct.title}`);
    console.log(`   ID: ${sourceProduct.id}`);
    console.log(`   External ID: ${sourceProduct.externalId}`);
    
    // Parse extraFeatures to show what will be copied
    let extraFeaturesData = null;
    try {
      extraFeaturesData = typeof sourceProduct.extraFeatures === 'string'
        ? JSON.parse(sourceProduct.extraFeatures)
        : sourceProduct.extraFeatures;
      console.log(`   الخيارات الإضافية: ${JSON.stringify(extraFeaturesData, null, 2)}\n`);
    } catch (e) {
      console.log(`   الخيارات الإضافية: ${sourceProduct.extraFeatures}\n`);
    }

    // Copy extraFeatures to all other products
    let updatedCount = 0;
    const productsToUpdate = allProducts.filter(p => p.id !== sourceProduct.id);

    console.log(`🔄 جاري نسخ الخيارات الإضافية إلى ${productsToUpdate.length} منتج(ات) أخرى...\n`);

    for (const product of productsToUpdate) {
      console.log(`📝 تحديث المنتج: ${product.title} (ID: ${product.id})`);
      
      await prisma.product.update({
        where: { id: product.id },
        data: { extraFeatures: sourceProduct.extraFeatures }
      });
      
      console.log(`   ✅ تم التحديث بنجاح\n`);
      updatedCount++;
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`✅ تم الانتهاء! تم تحديث ${updatedCount} منتج(ات)`);
    console.log(`   جميع المنتجات الآن تحتوي على نفس الخيارات الإضافية`);
    console.log('═══════════════════════════════════════════════════════════\n');

    logger.info(`Copied extraFeatures to ${updatedCount} products for company ${companyId}`);
  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    logger.error('Error copying extra features to all products:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
copyExtraFeaturesToAllProducts();

