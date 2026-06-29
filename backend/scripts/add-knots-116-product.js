/**
 * ===========================================
 * Script: Add product "منتج Knots 116" for karim.samir.m.h.m@gmail.com
 * ===========================================
 * Adds the product with:
 * - Image from PHOTO-2026-01-31-14-36-14.jpg
 * - Sizes: S, M, L, XL, XXL, 3XL, 4XL, 5XL
 * - Extra options: سكارف لحماية الوجه، إضافة اسم على التيشرت أو لوجو
 */

import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const prisma = new PrismaClient();

const USER_EMAIL = 'karim.samir.m.h.m@gmail.com';
const PRODUCT_TITLE = 'منتج Knots 116';
const BASE_PRICE = 450; // EGP
const CATEGORY = 'منتج Knots';

// Same description as other Knots products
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

// Sizes (مقاسات) - same as Knots 114/115
const SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL'];

// Extra options (خيارات إضافية) - prices in piasters (1 EGP = 100 قرش)
const EXTRA_FEATURES = [
  {
    id: 'scarf_face_protection',
    name: 'سكارف لحماية الوجه',
    nameAr: 'سكارف لحماية الوجه',
    price: 12500, // 125 EGP
    description: 'سكارف لحماية الوجه من الشمس والغبار'
  },
  {
    id: 'tshirt_name_logo',
    name: 'إضافة اسم على التيشرت أو لوجو',
    nameAr: 'إضافة اسم على التيشرت أو لوجو',
    price: 10000, // 100 EGP
    description: 'إضافة اسم العميل أو لوجو على التيشرت'
  }
];

async function addKnots116() {
  try {
    console.log('🔍 جاري البحث عن الشركة...\n');

    const user = await prisma.user.findUnique({
      where: { email: USER_EMAIL },
      include: { company: true }
    });

    if (!user || !user.companyId) {
      console.error(`❌ المستخدم غير موجود أو ليس لديه شركة: ${USER_EMAIL}`);
      process.exit(1);
    }

    const companyId = user.companyId;
    console.log(`✅ تم العثور على الشركة: ${user.company.name} (ID: ${companyId})\n`);

    // Check if product already exists
    const existing = await prisma.product.findFirst({
      where: { companyId, title: PRODUCT_TITLE }
    });
    if (existing) {
      console.log(`⚠️ المنتج "${PRODUCT_TITLE}" موجود مسبقاً (ID: ${existing.id})`);
      process.exit(0);
    }

    // Copy image: public_html/PHOTO-2026-01-31-14-36-14.jpg -> backend/uploads/products/
    const sourceImage = path.join(__dirname, '../../../PHOTO-2026-01-31-14-36-14.jpg');
    const uploadsDir = path.join(__dirname, '../uploads/products');

    if (!fs.existsSync(sourceImage)) {
      console.error(`❌ ملف الصورة غير موجود: ${sourceImage}`);
      process.exit(1);
    }

    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const ext = path.extname(sourceImage) || '.jpg';
    const newFileName = `${uuidv4()}${ext}`;
    const destPath = path.join(uploadsDir, newFileName);
    fs.copyFileSync(sourceImage, destPath);
    const imageUrl = `/uploads/products/${newFileName}`;
    console.log(`📷 تم نسخ الصورة: ${imageUrl}\n`);

    // Create product with sizes and extra features
    const externalId = `PROD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const metadata = {
      quantity: 0,
      variations: { sizes: SIZES }
    };

    const product = await prisma.product.create({
      data: {
        companyId,
        externalId,
        title: PRODUCT_TITLE,
        description: PRODUCT_DESCRIPTION,
        price: BASE_PRICE,
        currency: 'EGP',
        image: imageUrl,
        category: CATEGORY,
        inStock: true,
        freeShipping: false,
        sizes: JSON.stringify(SIZES),
        metadata: JSON.stringify(metadata),
        extraFeatures: JSON.stringify(EXTRA_FEATURES)
      }
    });

    console.log('═══════════════════════════════════════════════════════════');
    console.log(`✅ تم إنشاء المنتج: ${product.title}`);
    console.log(`   ID: ${product.id}`);
    console.log(`   السعر: ${product.price} ${product.currency}`);
    console.log(`   المقاسات: ${SIZES.join(', ')}`);
    console.log(`   خيارات إضافية: سكارف لحماية الوجه (125 ج.م)، إضافة اسم/لوجو (100 ج.م)`);
    console.log('═══════════════════════════════════════════════════════════\n');

  } catch (error) {
    console.error('❌ حدث خطأ:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

addKnots116();
