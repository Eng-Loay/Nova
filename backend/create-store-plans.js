import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Creating store plans...');

  const storePlans = [
    {
      name: 'Free Store',
      nameAr: 'متجر مجاني',
      description: 'Perfect for small stores just getting started',
      descriptionAr: 'مثالي للمتاجر الصغيرة التي تبدأ للتو',
      price: 0,
      currency: 'EGP',
      billingCycle: 'MONTHLY',
      messageLimit: 1000,
      productLimit: 5,
      orderLimit: 20,
      trialDays: null,
      allowedUserTypes: 'ecommerce',
      whatsappEnabled: true,
      facebookEnabled: true,
      webChatEnabled: true,
      apiEnabled: false,
      basicDashboard: true,
      advancedDashboard: false,
      basicTraining: true,
      unlimitedTraining: false,
      customModelTuning: false,
      webhooksEnabled: false,
      woocommerceEnabled: false,
      adminRoles: false,
      multiAgents: false,
      slaSupport: false,
      advancedAI: false,
      supportLevel: 'EMAIL',
      isActive: true,
      isPopular: false,
      sortOrder: 1,
    },
    {
      name: 'Store Starter',
      nameAr: 'متجر مبتدئ',
      description: 'For growing stores with more products',
      descriptionAr: 'للمتاجر النامية مع المزيد من المنتجات',
      price: 599,
      currency: 'EGP',
      billingCycle: 'MONTHLY',
      messageLimit: 5000,
      productLimit: 50,
      orderLimit: null, // unlimited
      trialDays: 7,
      allowedUserTypes: 'ecommerce',
      whatsappEnabled: true,
      facebookEnabled: true,
      webChatEnabled: true,
      apiEnabled: false,
      basicDashboard: true,
      advancedDashboard: false,
      basicTraining: true,
      unlimitedTraining: false,
      customModelTuning: false,
      webhooksEnabled: false,
      woocommerceEnabled: true,
      adminRoles: false,
      multiAgents: false,
      slaSupport: false,
      advancedAI: false,
      supportLevel: 'EMAIL',
      isActive: true,
      isPopular: true,
      sortOrder: 2,
    },
    {
      name: 'Store Pro',
      nameAr: 'متجر احترافي',
      description: 'Unlimited products for established stores',
      descriptionAr: 'منتجات غير محدودة للمتاجر الراسخة',
      price: 999,
      currency: 'EGP',
      billingCycle: 'MONTHLY',
      messageLimit: 10000,
      productLimit: null, // unlimited
      orderLimit: null, // unlimited
      trialDays: 14,
      allowedUserTypes: 'ecommerce',
      whatsappEnabled: true,
      facebookEnabled: true,
      webChatEnabled: true,
      apiEnabled: true,
      basicDashboard: true,
      advancedDashboard: true,
      basicTraining: true,
      unlimitedTraining: true,
      customModelTuning: false,
      webhooksEnabled: true,
      woocommerceEnabled: true,
      adminRoles: true,
      multiAgents: false,
      slaSupport: false,
      advancedAI: true,
      supportLevel: 'VIP',
      isActive: true,
      isPopular: false,
      sortOrder: 3,
    },
    {
      name: 'Store Enterprise',
      nameAr: 'متجر مؤسسي',
      description: 'Everything unlimited - Best value for large stores',
      descriptionAr: 'كل شيء غير محدود - أفضل قيمة للمتاجر الكبيرة',
      price: 2999,
      currency: 'EGP',
      billingCycle: 'YEARLY',
      messageLimit: 50000,
      productLimit: null, // unlimited
      orderLimit: null, // unlimited
      trialDays: 30,
      allowedUserTypes: 'ecommerce',
      whatsappEnabled: true,
      facebookEnabled: true,
      webChatEnabled: true,
      apiEnabled: true,
      basicDashboard: true,
      advancedDashboard: true,
      basicTraining: true,
      unlimitedTraining: true,
      customModelTuning: true,
      webhooksEnabled: true,
      woocommerceEnabled: true,
      adminRoles: true,
      multiAgents: true,
      slaSupport: true,
      advancedAI: true,
      supportLevel: 'DEDICATED',
      isActive: true,
      isPopular: false,
      sortOrder: 4,
    },
  ];

  for (const plan of storePlans) {
    try {
      const created = await prisma.subscriptionPlan.upsert({
        where: { name: plan.name },
        update: plan,
        create: plan,
      });
      console.log(`✅ ${plan.name} - ${plan.nameAr} created/updated`);
    } catch (error) {
      console.error(`❌ Error creating ${plan.name}:`, error.message);
    }
  }

  console.log('✅ All store plans created successfully!');
}

main()
  .catch((e) => {
    console.error('Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

