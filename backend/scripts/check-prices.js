import { prisma } from '../src/config/database.js';

async function checkPrices() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      include: { 
        company: { 
          include: { 
            products: { 
              take: 3,
              select: {
                id: true,
                title: true,
                price: true,
                extraFeatures: true
              }
            } 
          } 
        } 
      }
    });

    if (!user || !user.companyId) {
      console.error(`❌ User not found: ${userEmail}`);
      process.exit(1);
    }

    console.log(`\n📦 Sample Products from ${user.company.name}:\n`);
    
    user.company.products.forEach(product => {
      console.log(`Product: ${product.title}`);
      console.log(`  Base Price: ${product.price} (type: ${typeof product.price})`);
      
      if (product.extraFeatures) {
        try {
          const extras = JSON.parse(product.extraFeatures);
          console.log(`  Extra Features:`);
          extras.forEach(extra => {
            console.log(`    - ${extra.nameAr || extra.name}: ${extra.price} (type: ${typeof extra.price})`);
          });
        } catch (e) {
          console.log(`  Extra Features: Parse error`);
        }
      }
      console.log('');
    });

    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

checkPrices();












