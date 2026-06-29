/**
 * Fix Extra Features Prices Script
 * =================================
 * This script fixes the prices that were incorrectly converted from EGP to piasters.
 * It divides prices that are >= 1000 by 100 to convert them back to EGP.
 * 
 * Run: node scripts/fix-extra-features-prices.js
 */

import { prisma } from '../src/config/database.js';

async function fixExtraFeaturesPrices() {
  try {
    console.log('🔧 Starting to fix extra features prices...\n');

    // Get all products with extra features
    const products = await prisma.product.findMany({
      where: {
        extraFeatures: { not: null }
      },
      include: {
        company: true
      }
    });

    console.log(`📦 Found ${products.length} products with extra features\n`);

    if (products.length === 0) {
      console.log('⚠️ No products with extra features found');
      process.exit(0);
    }

    let updatedCount = 0;
    let productsFixed = [];

    // Update each product
    for (const product of products) {
      try {
        const extras = JSON.parse(product.extraFeatures);
        if (!Array.isArray(extras) || extras.length === 0) continue;

        let hasChanges = false;
        const updatedExtras = extras.map(extra => {
          // Check if price is >= 1000 (likely was incorrectly converted to piasters)
          // Convert back from piasters to EGP (divide by 100)
          if (extra.price && extra.price >= 1000) {
            const oldPrice = extra.price;
            const newPrice = extra.price / 100; // Convert back to EGP
            extra.price = newPrice;
            hasChanges = true;
            console.log(`  📌 ${product.company?.name || 'Unknown'} - ${product.title}:`);
            console.log(`     ${extra.nameAr || extra.name}: ${oldPrice} → ${newPrice} EGP`);
            productsFixed.push({
              company: product.company?.name || 'Unknown',
              product: product.title,
              extra: extra.nameAr || extra.name,
              oldPrice,
              newPrice
            });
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
        console.log(`  ⚠️ Error parsing extraFeatures for ${product.title}: ${e.message}`);
      }
    }

    console.log(`\n${'='.repeat(60)}`);
    console.log(`✅ Successfully fixed ${updatedCount} products`);
    console.log(`${'='.repeat(60)}`);

    if (productsFixed.length > 0) {
      console.log('\n📋 Summary of fixes:');
      productsFixed.forEach(fix => {
        console.log(`   - ${fix.company}: ${fix.product} - ${fix.extra}: ${fix.oldPrice} → ${fix.newPrice} EGP`);
      });
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

fixExtraFeaturesPrices();



