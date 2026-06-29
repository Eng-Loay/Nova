/**
 * Script to add 15 tech products (AirPods and phone accessories)
 * for company: admin@workflow.anmka.com
 */

import { prisma } from '../src/config/database.js';

const products = [
  // AirPods Products
  {
    title: 'Apple AirPods Pro 2',
    titleAr: 'أبل ايربودز برو 2',
    description: 'AirPods Pro 2 مع تقنية Active Noise Cancellation المتقدمة، صوت واضح وجودة عالية. مقاوم للماء IPX4، بطارية تدوم حتى 6 ساعات مع الشحن السريع.',
    descriptionAr: 'ايربودز برو 2 من أبل مع تقنية إلغاء الضوضاء النشطة المتقدمة، صوت واضح وجودة عالية. مقاوم للماء IPX4، بطارية تدوم حتى 6 ساعات مع الشحن السريع.',
    price: 8999,
    currency: 'EGP',
    category: 'سماعات',
    image: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 25,
  },
  {
    title: 'Apple AirPods 3rd Generation',
    titleAr: 'أبل ايربودز الجيل الثالث',
    description: 'AirPods الجيل الثالث مع Spatial Audio، صوت استريو ديناميكي، مقاوم للماء IPX4، بطارية تدوم حتى 6 ساعات.',
    descriptionAr: 'ايربودز الجيل الثالث من أبل مع Spatial Audio، صوت استريو ديناميكي، مقاوم للماء IPX4، بطارية تدوم حتى 6 ساعات.',
    price: 6499,
    currency: 'EGP',
    category: 'سماعات',
    image: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 30,
  },
  {
    title: 'Samsung Galaxy Buds2 Pro',
    titleAr: 'سامسونج جالاكسي بودز 2 برو',
    description: 'سماعات Galaxy Buds2 Pro مع Active Noise Cancellation، صوت Hi-Fi 360، مقاوم للماء IPX7، بطارية تدوم حتى 8 ساعات.',
    descriptionAr: 'سماعات جالاكسي بودز 2 برو من سامسونج مع إلغاء الضوضاء النشطة، صوت Hi-Fi 360، مقاوم للماء IPX7، بطارية تدوم حتى 8 ساعات.',
    price: 7499,
    currency: 'EGP',
    category: 'سماعات',
    image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 20,
  },
  {
    title: 'Sony WF-1000XM5',
    titleAr: 'سوني WF-1000XM5',
    description: 'سماعات Sony WF-1000XM5 مع تقنية Noise Cancellation المتقدمة، صوت Hi-Res Audio، بطارية تدوم حتى 8 ساعات مع الشحن السريع.',
    descriptionAr: 'سماعات سوني WF-1000XM5 مع تقنية إلغاء الضوضاء المتقدمة، صوت Hi-Res Audio، بطارية تدوم حتى 8 ساعات مع الشحن السريع.',
    price: 8499,
    currency: 'EGP',
    category: 'سماعات',
    image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 15,
  },
  {
    title: 'Xiaomi Redmi Buds 4 Pro',
    titleAr: 'شاومي ريدمي بودز 4 برو',
    description: 'سماعات Redmi Buds 4 Pro مع Active Noise Cancellation، صوت ديناميكي واضح، مقاوم للماء IPX4، بطارية تدوم حتى 9 ساعات.',
    descriptionAr: 'سماعات ريدمي بودز 4 برو من شاومي مع إلغاء الضوضاء النشطة، صوت ديناميكي واضح، مقاوم للماء IPX4، بطارية تدوم حتى 9 ساعات.',
    price: 1999,
    currency: 'EGP',
    category: 'سماعات',
    image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 40,
  },
  
  // Phone Accessories
  {
    title: 'iPhone 15 Pro Max Case - Clear',
    titleAr: 'جراب آيفون 15 برو ماكس - شفاف',
    description: 'جراب شفاف مقاوم للصدمات لآيفون 15 Pro Max، حماية كاملة مع الحفاظ على المظهر الأنيق، مصنوع من TPU عالي الجودة.',
    descriptionAr: 'جراب شفاف مقاوم للصدمات لآيفون 15 برو ماكس، حماية كاملة مع الحفاظ على المظهر الأنيق، مصنوع من TPU عالي الجودة.',
    price: 299,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 100,
  },
  {
    title: 'Samsung Galaxy S24 Ultra Case - Leather',
    titleAr: 'جراب سامسونج جالاكسي S24 الترا - جلد',
    description: 'جراب جلدي فاخر لسامسونج Galaxy S24 Ultra، حماية ممتازة مع مظهر أنيق، تصميم رفيع لا يضيف حجم إضافي.',
    descriptionAr: 'جراب جلدي فاخر لسامسونج جالاكسي S24 الترا، حماية ممتازة مع مظهر أنيق، تصميم رفيع لا يضيف حجم إضافي.',
    price: 499,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 80,
  },
  {
    title: 'Wireless Charging Pad - Fast Charge',
    titleAr: 'شاحن لاسلكي - شحن سريع',
    description: 'شاحن لاسلكي سريع 15W متوافق مع جميع الهواتف الذكية، تصميم أنيق مع LED indicator، حماية من الشحن الزائد.',
    descriptionAr: 'شاحن لاسلكي سريع 15W متوافق مع جميع الهواتف الذكية، تصميم أنيق مع مؤشر LED، حماية من الشحن الزائد.',
    price: 799,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 60,
  },
  {
    title: 'USB-C Fast Charging Cable 2m',
    titleAr: 'كابل USB-C شحن سريع 2 متر',
    description: 'كابل USB-C للشحن السريع بطول 2 متر، يدعم الشحن السريع حتى 100W ونقل البيانات بسرعة عالية، متين ومقاوم للانحناء.',
    descriptionAr: 'كابل USB-C للشحن السريع بطول 2 متر، يدعم الشحن السريع حتى 100W ونقل البيانات بسرعة عالية، متين ومقاوم للانحناء.',
    price: 199,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1587825140708-dfaf72ae4b04?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 150,
  },
  {
    title: 'Phone Stand - Adjustable',
    titleAr: 'حامل هاتف - قابل للتعديل',
    description: 'حامل هاتف قابل للتعديل بزوايا متعددة، مناسب للعمل والاستخدام اليومي، تصميم أنيق ومتين، يدعم جميع أحجام الهواتف.',
    descriptionAr: 'حامل هاتف قابل للتعديل بزوايا متعددة، مناسب للعمل والاستخدام اليومي، تصميم أنيق ومتين، يدعم جميع أحجام الهواتف.',
    price: 249,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 90,
  },
  {
    title: 'Screen Protector - Tempered Glass',
    titleAr: 'حماية الشاشة - زجاج مقسى',
    description: 'حماية شاشة من الزجاج المقسى 9H، حماية كاملة من الخدوش والكسر، شفافية عالية 99.9%، سهل التركيب.',
    descriptionAr: 'حماية شاشة من الزجاج المقسى 9H، حماية كاملة من الخدوش والكسر، شفافية عالية 99.9%، سهل التركيب.',
    price: 149,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 200,
  },
  {
    title: 'Power Bank 20000mAh - Fast Charge',
    titleAr: 'شاحن محمول 20000 مللي أمبير - شحن سريع',
    description: 'شاحن محمول بسعة 20000mAh مع شحن سريع 22.5W، يدعم الشحن السريع لجميع الأجهزة، تصميم أنيق مع شاشة LED لعرض البطارية.',
    descriptionAr: 'شاحن محمول بسعة 20000 مللي أمبير مع شحن سريع 22.5W، يدعم الشحن السريع لجميع الأجهزة، تصميم أنيق مع شاشة LED لعرض البطارية.',
    price: 1299,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 50,
  },
  {
    title: 'Car Phone Mount - Magnetic',
    titleAr: 'حامل هاتف للسيارة - مغناطيسي',
    description: 'حامل هاتف مغناطيسي للسيارة، تثبيت قوي وآمن، يدور 360 درجة، سهل التركيب والاستخدام، مناسب لجميع الهواتف.',
    descriptionAr: 'حامل هاتف مغناطيسي للسيارة، تثبيت قوي وآمن، يدور 360 درجة، سهل التركيب والاستخدام، مناسب لجميع الهواتف.',
    price: 349,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 70,
  },
  {
    title: 'Bluetooth Car Adapter',
    titleAr: 'محول بلوتوث للسيارة',
    description: 'محول بلوتوث للسيارة، يحول الراديو إلى نظام صوتي لاسلكي، جودة صوت عالية، سهل التركيب، يدعم جميع الهواتف.',
    descriptionAr: 'محول بلوتوث للسيارة، يحول الراديو إلى نظام صوتي لاسلكي، جودة صوت عالية، سهل التركيب، يدعم جميع الهواتف.',
    price: 599,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 45,
  },
  {
    title: 'Phone Camera Lens Kit',
    titleAr: 'عدسة كاميرا للهاتف',
    description: 'عدسة كاميرا احترافية للهاتف، مجموعة 3 عدسات (Wide, Macro, Fisheye)، جودة عالية، سهل التركيب، تحسين جودة الصور بشكل كبير.',
    descriptionAr: 'عدسة كاميرا احترافية للهاتف، مجموعة 3 عدسات (Wide, Macro, Fisheye)، جودة عالية، سهل التركيب، تحسين جودة الصور بشكل كبير.',
    price: 899,
    currency: 'EGP',
    category: 'اكسسورات',
    image: 'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800&h=800&fit=crop',
    inStock: true,
    quantity: 35,
  },
];

async function main() {
  try {
    // Find company by email
    const user = await prisma.user.findUnique({
      where: { email: 'admin@workflow.anmka.com' },
      include: { company: true },
    });

    if (!user || !user.companyId) {
      throw new Error('Company not found for admin@workflow.anmka.com');
    }

    const companyId = user.companyId;
    console.log(`Found company: ${user.company.name} (ID: ${companyId})`);

    // Add products
    let created = 0;
    let errors = 0;

    for (const productData of products) {
      try {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8).toUpperCase();
        const externalId = `PROD-${timestamp}-${random}`;

        const metadata = {
          quantity: productData.quantity || 0,
          variations: {},
        };

        const product = await prisma.product.create({
          data: {
            companyId,
            externalId,
            title: productData.title,
            description: productData.description,
            price: productData.price,
            currency: productData.currency || 'EGP',
            image: productData.image,
            category: productData.category,
            inStock: productData.inStock !== false,
            freeShipping: false,
            metadata: JSON.stringify(metadata),
          },
        });

        console.log(`✅ Created: ${product.title} (${product.price} ${product.currency})`);
        created++;
      } catch (error) {
        console.error(`❌ Error creating ${productData.title}:`, error.message);
        errors++;
      }
    }

    console.log(`\n✅ Done! Created ${created} products, ${errors} errors.`);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
