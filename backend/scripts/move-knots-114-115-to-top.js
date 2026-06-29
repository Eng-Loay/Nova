/**
 * ===========================================
 * Script to Move Knots 114 and 115 to Top
 * ===========================================
 * This script updates the updatedAt timestamp for products
 * "منتج Knots 114" and "منتج Knots 115" to make them appear first
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function moveKnots114115ToTop() {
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

    // Get the most recent updatedAt from all products to ensure we're ahead
    const mostRecentProduct = await prisma.product.findFirst({
      where: { companyId },
      orderBy: { updatedAt: 'desc' }
    });

    const now = new Date();
    // Set updatedAt to be 1 hour in the future to ensure they appear first
    const futureDate = new Date(now.getTime() + 60 * 60 * 1000);

    let updatedCount = 0;

    // Update product 115 first (so it appears before 114)
    if (product115) {
      console.log(`📝 تحديث المنتج: ${product115.title}`);
      console.log(`   ID: ${product115.id}`);
      
      await prisma.product.update({
        where: { id: product115.id },
        data: { 
          updatedAt: new Date(futureDate.getTime() + 1000) // 1 second after futureDate
        }
      });
      
      console.log(`   ✅ تم التحديث - سيظهر في المقدمة\n`);
      updatedCount++;
    }

    // Update product 114 (so it appears after 115 but before others)
    if (product114) {
      console.log(`📝 تحديث المنتج: ${product114.title}`);
      console.log(`   ID: ${product114.id}`);
      
      await prisma.product.update({
        where: { id: product114.id },
        data: { 
          updatedAt: futureDate
        }
      });
      
      console.log(`   ✅ تم التحديث - سيظهر في المقدمة\n`);
      updatedCount++;
    }

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`✅ تم الانتهاء! تم تحديث ${updatedCount} منتج(ات)`);
    console.log(`   المنتجين 114 و 115 سيظهران الآن في أول الصفحة`);
    console.log(`   الترتيب: منتج Knots 115 (أولاً) → منتج Knots 114 (ثانياً)`);
    console.log('═══════════════════════════════════════════════════════════\n');

    logger.info(`Moved Knots 114 and 115 to top for company ${companyId}`);
  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    logger.error('Error moving Knots 114 and 115 to top:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
moveKnots114115ToTop();

