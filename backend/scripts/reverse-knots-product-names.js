/**
 * Script to reverse Knots product numbering
 * Changes product names from "منتج Knots 1" to "منتج Knots 113" (reverse order)
 */

import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function reverseKnotsProductNames() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    console.log('🔄 Starting to reverse Knots product names...\n');
    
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

    console.log('🔄 Updating product names...\n');

    for (let i = 0; i < products.length; i++) {
      const product = products[i];
      // Reverse number: first product (index 0) becomes last number (totalProducts)
      // Last product (index totalProducts-1) becomes first number (1)
      const newNumber = totalProducts - i;
      const newTitle = `منتج Knots ${newNumber}`;

      try {
        await prisma.product.update({
          where: { id: product.id },
          data: { title: newTitle }
        });

        console.log(`✅ Updated: "${product.title}" → "${newTitle}"`);
        updatedCount++;
      } catch (error) {
        console.error(`❌ Error updating product ${product.id}: ${error.message}`);
      }
    }

    console.log(`\n✅ Done!`);
    console.log(`   Successfully updated: ${updatedCount} products`);
    console.log(`   Total products: ${totalProducts}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
reverseKnotsProductNames();



