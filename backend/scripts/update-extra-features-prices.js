import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function updateExtraFeaturesPrices() {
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

    console.log(`📦 Found ${products.length} products\n`);

    if (products.length === 0) {
      console.log('⚠️ No products found to update');
      process.exit(0);
    }

    let updatedCount = 0;

    // Update each product
    for (const product of products) {
      if (!product.extraFeatures) continue;

      try {
        const extras = JSON.parse(product.extraFeatures);
        if (!Array.isArray(extras) || extras.length === 0) continue;

        let hasChanges = false;
        const updatedExtras = extras.map(extra => {
          // Check if price is less than 1000 (likely in EGP, not piasters)
          // Convert from EGP to piasters (multiply by 100)
          if (extra.price && extra.price < 1000) {
            const oldPrice = extra.price;
            extra.price = extra.price * 100; // Convert to piasters
            hasChanges = true;
            console.log(`  ${product.title}: ${extra.nameAr || extra.name} - ${oldPrice} EGP → ${extra.price} piasters`);
          }
          return extra;
        });

        if (hasChanges) {
          await prisma.product.update({
            where: { id: product.id },
            data: {
              extraFeatures: JSON.stringify(updatedExtras)
            }
          });
          updatedCount++;
        }
      } catch (e) {
        console.log(`  ⚠️  Error parsing extraFeatures for ${product.title}: ${e.message}`);
      }
    }

    console.log(`\n✅ Successfully updated ${updatedCount} products`);
    console.log(`\n📋 Prices converted from EGP to piasters (×100)`);
    console.log(`   - سكارف لحماية الوجه: 125 EGP → 12500 piasters`);
    console.log(`   - إضافة اسم على التيشرت أو لوجو: 100 EGP → 10000 piasters`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

updateExtraFeaturesPrices();












