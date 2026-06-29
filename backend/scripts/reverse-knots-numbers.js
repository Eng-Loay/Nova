/**
 * Script to reverse Knots product numbering
 * Changes product names from "منتج Knots 1" to "منتج Knots 113" (reverse order)
 * 
 * This script:
 * 1. Finds all Knots products for the specified company
 * 2. Orders them by creation date (oldest first)
 * 3. Reverses the numbering (first product becomes last number)
 * 4. Updates product titles accordingly
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function reverseKnotsProductNumbers() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    console.log('🔄 Starting to reverse Knots product numbering...\n');
    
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
    console.log(`✅ Found company: ${user.company.name} (ID: ${companyId})\n`);

    // Get all Knots products ordered by creation date (oldest first)
    // This ensures we reverse them in the correct order
    const products = await prisma.product.findMany({
      where: { 
        companyId,
        title: { startsWith: 'منتج Knots' }
      },
      orderBy: { createdAt: 'asc' }
    });

    console.log(`📦 Found ${products.length} Knots products\n`);

    if (products.length === 0) {
      console.log('⚠️  No Knots products found to update');
      process.exit(0);
    }

    // Reverse the numbering
    const totalProducts = products.length;
    let updatedCount = 0;
    let errorCount = 0;

    console.log('🔄 Updating product names (reversing numbers)...\n');
    console.log('   Example: "منتج Knots 1" → "منتج Knots ' + totalProducts + '"\n');

    // Update products with reversed numbers and set updatedAt so higher numbers appear first
    // Higher numbers (113, 112...) get more recent updatedAt to appear first in catalog
    const now = new Date();
    
    for (let i = 0; i < products.length; i++) {
      const product = products[i];
      // Reverse number: 
      // - First product (index 0, originally "منتج Knots 1") becomes last number (totalProducts)
      // - Last product (index totalProducts-1, originally "منتج Knots N") becomes first number (1)
      const newNumber = totalProducts - i;
      const newTitle = `منتج Knots ${newNumber}`;

      // Calculate updatedAt: higher numbers get more recent dates
      // This ensures "منتج Knots 113" appears first, then 112, etc.
      const timeOffset = (totalProducts - newNumber) * 1000; // 1 second per product
      const newUpdatedAt = new Date(now.getTime() - timeOffset);

      // Skip if already correct
      if (product.title === newTitle) {
        // Still update updatedAt to ensure correct order
        try {
          await prisma.product.update({
            where: { id: product.id },
            data: { 
              updatedAt: newUpdatedAt
            }
          });
          console.log(`🔄 Updated timestamp: "${product.title}" (to appear in correct order)`);
          updatedCount++;
        } catch (error) {
          console.error(`❌ Error updating timestamp for ${product.id}: ${error.message}`);
          errorCount++;
        }
        continue;
      }

      try {
        await prisma.product.update({
          where: { id: product.id },
          data: { 
            title: newTitle,
            // Update updatedAt so higher numbers appear first
            updatedAt: newUpdatedAt
          }
        });

        console.log(`✅ Updated: "${product.title}" → "${newTitle}"`);
        updatedCount++;
      } catch (error) {
        console.error(`❌ Error updating product ${product.id}: ${error.message}`);
        errorCount++;
      }
    }

    console.log(`\n✅ Done!`);
    console.log(`   Successfully updated: ${updatedCount} products`);
    console.log(`   Errors: ${errorCount}`);
    console.log(`   Total products: ${totalProducts}`);
    console.log(`\n📝 Note: Products are now ordered by createdAt DESC in catalog`);
    console.log(`   So "منتج Knots ${totalProducts}" will appear first, then ${totalProducts - 1}, etc.`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
reverseKnotsProductNumbers()
  .then(() => {
    console.log('\n✨ Script completed successfully!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });

