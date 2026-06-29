/**
 * ===========================================
 * Script to Add Sizes to Knots 114 and 115
 * ===========================================
 * This script adds sizes to products "منتج Knots 114" and "منتج Knots 115"
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function addSizesToKnots114115() {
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

    // Common sizes for T-shirts
    const sizes = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'];
    const sizesJSON = JSON.stringify(sizes);

    // Find products 114 and 115
    const product114 = await prisma.product.findFirst({
      where: {
        companyId,
        title: { contains: 'منتج Knots 114' }
      }
    });

    const product115 = await prisma.product.findFirst({
      where: {
        companyId,
        title: { contains: 'منتج Knots 115' }
      }
    });

    if (!product114 && !product115) {
      console.log('⚠️  لم يتم العثور على المنتجين 114 و 115');
      process.exit(0);
    }

    let updatedCount = 0;

    // Update product 115
    if (product115) {
      console.log(`📝 تحديث المنتج: ${product115.title}`);
      console.log(`   ID: ${product115.id}`);
      
      // Parse existing metadata
      let metadata = {};
      if (product115.metadata) {
        try {
          metadata = JSON.parse(product115.metadata);
        } catch (e) {
          metadata = {};
        }
      }
      
      // Ensure variations object exists
      if (!metadata.variations) {
        metadata.variations = {};
      }
      
      // Add sizes to variations
      metadata.variations.sizes = sizes;
      
      await prisma.product.update({
        where: { id: product115.id },
        data: { 
          sizes: sizesJSON,
          metadata: JSON.stringify(metadata)
        }
      });
      
      console.log(`   ✅ تم إضافة المقاسات: ${sizes.join(', ')}\n`);
      updatedCount++;
    }

    // Update product 114
    if (product114) {
      console.log(`📝 تحديث المنتج: ${product114.title}`);
      console.log(`   ID: ${product114.id}`);
      
      // Parse existing metadata
      let metadata = {};
      if (product114.metadata) {
        try {
          metadata = JSON.parse(product114.metadata);
        } catch (e) {
          metadata = {};
        }
      }
      
      // Ensure variations object exists
      if (!metadata.variations) {
        metadata.variations = {};
      }
      
      // Add sizes to variations
      metadata.variations.sizes = sizes;
      
      await prisma.product.update({
        where: { id: product114.id },
        data: { 
          sizes: sizesJSON,
          metadata: JSON.stringify(metadata)
        }
      });
      
      console.log(`   ✅ تم إضافة المقاسات: ${sizes.join(', ')}\n`);
      updatedCount++;
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`✅ تم الانتهاء! تم تحديث ${updatedCount} منتج(ات)`);
    console.log(`   المقاسات المضافة: ${sizes.join(', ')}`);
    console.log('═══════════════════════════════════════════════════════════\n');

    logger.info(`Added sizes to Knots 114 and 115 for company ${companyId}`);
  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    logger.error('Error adding sizes to Knots 114 and 115:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
addSizesToKnots114115();

