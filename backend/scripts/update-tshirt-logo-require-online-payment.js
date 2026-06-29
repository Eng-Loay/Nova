import { prisma } from '../src/config/database.js';

/**
 * Script: Update "إضافة اسم على التيشرت أو لوجو" to require online payment
 * 
 * This script updates the extra feature "إضافة اسم على التيشرت أو لوجو" (tshirt_name_logo)
 * to have requireOnlinePayment: true, which means COD will be disabled when this option is selected.
 * 
 * The other extra feature "سكارف لحماية الوجه" (scarf_face_protection) will NOT require online payment,
 * so COD will remain available when only this option is selected.
 * 
 * For company: karim.samir.m.h.m@gmail.com
 */

async function updateTshirtLogoRequireOnlinePayment() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    // Find user and company
    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      include: { company: true }
    });

    if (!user || !user.companyId) {
      console.error(`❌ User not found or has no company: ${userEmail}`);
      process.exit(1);
    }

    const companyId = user.companyId;
    console.log(`✅ Found company: ${user.company.name} (ID: ${companyId})`);

    // Get all products for this company
    const products = await prisma.product.findMany({
      where: { companyId }
    });

    console.log(`📦 Found ${products.length} products`);

    if (products.length === 0) {
      console.log('⚠️ No products found to update');
      process.exit(0);
    }

    let updatedCount = 0;

    // Update each product
    for (const product of products) {
      let extraFeatures = [];

      // Parse existing extraFeatures
      if (product.extraFeatures) {
        try {
          extraFeatures = JSON.parse(product.extraFeatures);
          if (!Array.isArray(extraFeatures)) {
            extraFeatures = [];
            continue;
          }
        } catch (e) {
          continue;
        }
      } else {
        continue;
      }

      let needsUpdate = false;

      // Find and update the tshirt_name_logo feature
      extraFeatures = extraFeatures.map(feature => {
        if (feature.id === 'tshirt_name_logo') {
          if (!feature.requireOnlinePayment) {
            needsUpdate = true;
            console.log(`  📝 Product "${product.title}": Setting requireOnlinePayment=true for "إضافة اسم على التيشرت أو لوجو"`);
            return {
              ...feature,
              requireOnlinePayment: true,
              requiresCustomization: true  // Also ensure this is set for logo/text input
            };
          }
        }
        // For scarf, explicitly set requireOnlinePayment to false
        if (feature.id === 'scarf_face_protection') {
          if (feature.requireOnlinePayment) {
            needsUpdate = true;
            console.log(`  📝 Product "${product.title}": Setting requireOnlinePayment=false for "سكارف لحماية الوجه"`);
            return {
              ...feature,
              requireOnlinePayment: false
            };
          }
        }
        return feature;
      });

      if (needsUpdate) {
        await prisma.product.update({
          where: { id: product.id },
          data: {
            extraFeatures: JSON.stringify(extraFeatures)
          }
        });

        updatedCount++;
        console.log(`✅ Updated product: ${product.title}`);
      } else {
        console.log(`⏭️  Skipped product (already configured): ${product.title}`);
      }
    }

    console.log(`\n✅ Successfully updated ${updatedCount} products`);
    console.log(`\n📋 Configuration:`);
    console.log(`   - "إضافة اسم على التيشرت أو لوجو": requireOnlinePayment=true (COD disabled)`);
    console.log(`   - "سكارف لحماية الوجه": requireOnlinePayment=false (COD available)`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

updateTshirtLogoRequireOnlinePayment();
