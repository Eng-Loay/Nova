/**
 * Script to add Knots products for a specific user
 */

import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

// Product description (same for all products)
const PRODUCT_DESCRIPTION = `لماذا تعتبر أقمشة Knots الخيار الأمثل لك؟

1️⃣ حماية متقدمة من الأشعة فوق البنفسجية

توفر أقمشة Knots حماية فائقة من الأشعة فوق البنفسجية الضارة، مما يعزز أداء جسمك، يقلل من الشعور بالاحتباس الحراري، ويطيل فترة الصيد براحة تامة.

2️⃣ مقاومة الاتساخ

تتميز أقمشة Knots بقدرتها العالية على مقاومة الاتساخ، مما يضمن لك مظهراً أنيقاً ونظيفاً طوال اليوم.

3️⃣ تجفيف فائق السرعة

لا مزيد من الانتظار! تجف ملابسك في أقل من 10 دقائق بعد الغسيل، لتكون مستعداً للصيد فوراً.

4️⃣ تهوية محسّنة

مزودة بفتحات تهوية دقيقة وشبكة جانبية مبتكرة، تسمح بتدفق الهواء إلى داخل الجسم، مما يعزز الشعور بالراحة والتبريد أثناء النشاط.

5️⃣ مضادة للبكتيريا

تمت معالجة أقمشة Knots بتقنية مضادة للبكتيريا، مما يحافظ على نضارة مظهرك وانتعاش رائحتك أثناء الأداء الرياضي.

اختر Knots… لأن الأداء والراحة يستحقان الأفضل!`;

// Base prices
const BASE_PRICE = 450; // EGP
const T_SHIRT_WITH_PRINT_PRICE = 550; // EGP

// Keywords to identify T-shirts with printing
const T_SHIRT_KEYWORDS = ['تيشرت', 't-shirt', 'tshirt', 'طباعة', 'print', 'logo', 'لوجو'];

async function addKnotsProducts() {
  try {
    const userEmail = 'karim.samir.m.h.m@gmail.com';
    
    console.log(`🔍 Searching for user: ${userEmail}`);
    
    // Find user
    const user = await prisma.user.findUnique({
      where: { email: userEmail },
      include: { company: true },
    });

    if (!user) {
      console.error(`❌ User not found with email: ${userEmail}`);
      process.exit(1);
    }

    if (!user.companyId) {
      console.error(`❌ User has no company associated`);
      process.exit(1);
    }

    console.log(`✅ User found: ${user.name}`);
    console.log(`   Company: ${user.company?.name || 'N/A'}`);
    console.log(`   Company ID: ${user.companyId}`);

    // Extract RAR file
    const rarPath = path.join(__dirname, '../../knots.rar');
    const extractPath = path.join(__dirname, '../../knots-extracted');
    
    if (!fs.existsSync(rarPath)) {
      console.error(`❌ RAR file not found: ${rarPath}`);
      process.exit(1);
    }

    console.log(`\n📦 Extracting RAR file...`);
    
    // Create extract directory
    if (!fs.existsSync(extractPath)) {
      fs.mkdirSync(extractPath, { recursive: true });
    }

    // Extract RAR file
    try {
      execSync(`unrar x -o+ "${rarPath}" "${extractPath}/"`, { stdio: 'inherit' });
    } catch (error) {
      console.error(`❌ Failed to extract RAR file: ${error.message}`);
      process.exit(1);
    }

    // Get all image files
    const imagesDir = path.join(extractPath, 'knots');
    if (!fs.existsSync(imagesDir)) {
      console.error(`❌ Extracted directory not found: ${imagesDir}`);
      process.exit(1);
    }

    const imageFiles = fs.readdirSync(imagesDir)
      .filter(file => /\.(jpg|jpeg|png|gif|webp)$/i.test(file))
      .sort((a, b) => {
        // Sort by number in filename
        const numA = parseInt(a.match(/\d+/)?.[0] || '0');
        const numB = parseInt(b.match(/\d+/)?.[0] || '0');
        return numA - numB;
      });

    console.log(`\n📸 Found ${imageFiles.length} image files`);

    // Add first image (WhatsApp Image)
    const firstImagePath = path.join(__dirname, '../../WhatsApp Image 2025-12-04 at 3.54.43 PM.jpeg');
    if (fs.existsSync(firstImagePath)) {
      imageFiles.unshift('WhatsApp Image 2025-12-04 at 3.54.43 PM.jpeg');
    }

    // Ensure uploads/products directory exists
    const uploadsDir = path.join(__dirname, 'uploads/products');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    console.log(`\n📤 Copying images and creating products...`);

    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < imageFiles.length; i++) {
      const imageFile = imageFiles[i];
      let sourcePath;

      if (imageFile === 'WhatsApp Image 2025-12-04 at 3.54.43 PM.jpeg') {
        sourcePath = path.join(__dirname, '../../WhatsApp Image 2025-12-04 at 3.54.43 PM.jpeg');
      } else {
        sourcePath = path.join(imagesDir, imageFile);
      }

      if (!fs.existsSync(sourcePath)) {
        console.log(`⚠️  Skipping missing file: ${imageFile}`);
        errorCount++;
        continue;
      }

      try {
        // Copy image to uploads directory
        const ext = path.extname(imageFile);
        const newFileName = `${uuidv4()}${ext}`;
        const destPath = path.join(uploadsDir, newFileName);
        
        fs.copyFileSync(sourcePath, destPath);
        
        const imageUrl = `/uploads/products/${newFileName}`;

        // Determine product name and price
        const productNumber = i + 1;
        const productName = `منتج Knots ${productNumber}`;
        
        // Check if it's a T-shirt with printing
        const isTShirtWithPrint = T_SHIRT_KEYWORDS.some(keyword => 
          imageFile.toLowerCase().includes(keyword.toLowerCase())
        );
        
        const price = isTShirtWithPrint ? T_SHIRT_WITH_PRINT_PRICE : BASE_PRICE;

        // Generate externalId
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8).toUpperCase();
        const externalId = `PROD-${timestamp}-${random}`;

        // Create product
        const product = await prisma.product.create({
          data: {
            companyId: user.companyId,
            externalId: externalId,
            title: productName,
            description: PRODUCT_DESCRIPTION,
            price: price,
            currency: 'EGP',
            image: imageUrl,
            category: isTShirtWithPrint ? 'تيشرت مع طباعة' : 'منتج Knots',
            inStock: true,
            metadata: JSON.stringify({
              quantity: 0,
              variations: {},
            }),
          },
        });

        console.log(`✅ Created product ${productNumber}: ${productName} - ${price} EGP`);
        successCount++;

      } catch (error) {
        console.error(`❌ Error processing ${imageFile}: ${error.message}`);
        errorCount++;
      }
    }

    // Cleanup extracted files
    console.log(`\n🧹 Cleaning up extracted files...`);
    try {
      fs.rmSync(extractPath, { recursive: true, force: true });
    } catch (error) {
      console.warn(`⚠️  Could not clean up extracted files: ${error.message}`);
    }

    console.log(`\n✅ Done!`);
    console.log(`   Successfully created: ${successCount} products`);
    console.log(`   Errors: ${errorCount}`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
addKnotsProducts();

