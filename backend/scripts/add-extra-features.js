import { prisma } from '../src/config/database.js';
import { logger } from '../src/config/logger.js';

async function addExtraFeatures() {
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

    // Define extra features
    // Note: Prices are stored in piasters (قرش) not EGP (جنيه)
    // 1 EGP = 100 piasters
    // So 125 EGP = 12500 piasters, 100 EGP = 10000 piasters
    const extraFeatures = [
      {
        id: 'scarf_face_protection',
        name: 'سكارف لحماية الوجه',
        nameAr: 'سكارف لحماية الوجه',
        price: 12500, // 125 EGP in piasters
        description: 'سكارف لحماية الوجه من الشمس والغبار'
      },
      {
        id: 'tshirt_name_logo',
        name: 'إضافة اسم على التيشرت أو لوجو',
        nameAr: 'إضافة اسم على التيشرت أو لوجو',
        price: 10000, // 100 EGP in piasters
        description: 'إضافة اسم العميل أو لوجو على التيشرت'
      }
    ];

    let updatedCount = 0;

    // Update each product
    for (const product of products) {
      let currentExtraFeatures = [];

      // Parse existing extraFeatures if any
      if (product.extraFeatures) {
        try {
          currentExtraFeatures = JSON.parse(product.extraFeatures);
          if (!Array.isArray(currentExtraFeatures)) {
            currentExtraFeatures = [];
          }
        } catch (e) {
          currentExtraFeatures = [];
        }
      }

      // Check if features already exist
      const existingIds = currentExtraFeatures.map(f => f.id);
      const newFeatures = extraFeatures.filter(f => !existingIds.includes(f.id));

      if (newFeatures.length > 0) {
        // Add new features
        const updatedFeatures = [...currentExtraFeatures, ...newFeatures];

        await prisma.product.update({
          where: { id: product.id },
          data: {
            extraFeatures: JSON.stringify(updatedFeatures)
          }
        });

        updatedCount++;
        console.log(`✅ Updated product: ${product.title}`);
      } else {
        console.log(`⏭️  Skipped product (features already exist): ${product.title}`);
      }
    }

    console.log(`\n✅ Successfully updated ${updatedCount} products with extra features`);
    console.log(`\n📋 Extra Features Added (prices in piasters):`);
    extraFeatures.forEach(feature => {
      const priceInEGP = feature.price / 100;
      console.log(`   - ${feature.nameAr}: ${feature.price} قرش (${priceInEGP} جنيه)`);
    });

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

addExtraFeatures();












