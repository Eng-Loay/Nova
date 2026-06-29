import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function add5XLSize() {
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
      let sizes = [];

      // Parse sizes from metadata or sizes field
      try {
        if (product.metadata) {
          const metadata = JSON.parse(product.metadata);
          if (metadata.variations?.sizes && Array.isArray(metadata.variations.sizes)) {
            sizes = [...metadata.variations.sizes];
          }
        }
        
        // If no sizes in metadata, check sizes field
        if (sizes.length === 0 && product.sizes) {
          sizes = JSON.parse(product.sizes);
        }
      } catch (e) {
        console.log(`⚠️ Error parsing sizes for product ${product.id}: ${e.message}`);
        sizes = [];
      }

      // Check if 5XL already exists
      if (sizes.includes('5XL')) {
        console.log(`⏭️  Skipped product (5XL already exists): ${product.title}`);
        continue;
      }

      // Add 5XL to sizes
      sizes.push('5XL');

      // Update product - try metadata first, then sizes field
      try {
        let metadata = {};
        if (product.metadata) {
          metadata = JSON.parse(product.metadata);
        }

        if (metadata.variations) {
          metadata.variations.sizes = sizes;
          await prisma.product.update({
            where: { id: product.id },
            data: {
              metadata: JSON.stringify(metadata)
            }
          });
        } else {
          // Update sizes field directly
          await prisma.product.update({
            where: { id: product.id },
            data: {
              sizes: JSON.stringify(sizes)
            }
          });
        }

        updatedCount++;
        console.log(`✅ Updated product: ${product.title} - Added 5XL`);
      } catch (e) {
        console.error(`❌ Error updating product ${product.id}: ${e.message}`);
      }
    }

    console.log(`\n✅ Successfully updated ${updatedCount} products with 5XL size`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

add5XLSize();




