/**
 * ===========================================
 * Database Seed Script
 * ===========================================
 * Run: npm run db:seed
 */

import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // ===========================================
  // Create Subscription Plans
  // ===========================================
  const subscriptionPlans = [
    {
      name: 'Basic',
      nameAr: 'أساسي',
      description: 'Perfect for small businesses starting with AI chatbots',
      descriptionAr: 'مثالي للأعمال الصغيرة التي تبدأ مع روبوتات الدردشة',
      price: 2999.00,
      currency: 'EGP',
      billingCycle: 'YEARLY',
      messageLimit: 10000,
      features: JSON.stringify({
        channels: ['whatsapp', 'facebook', 'webchat'],
        basicDashboard: true,
        basicTraining: true,
        emailSupport: true,
      }),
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
      sortOrder: 1,
    },
    {
      name: 'Pro',
      nameAr: 'احترافي',
      description: 'For growing businesses with higher demands',
      descriptionAr: 'للأعمال المتنامية ذات المتطلبات الأعلى',
      price: 5999.00,
      currency: 'EGP',
      billingCycle: 'YEARLY',
      messageLimit: 50000,
      features: JSON.stringify({
        channels: ['whatsapp', 'facebook', 'webchat', 'api', 'website'],
        advancedDashboard: true,
        unlimitedTraining: true,
        vipSupport: true,
        webhooks: true,
        integrations: true,
        advancedAI: true,
      }),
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
      adminRoles: false,
      multiAgents: false,
      slaSupport: false,
      advancedAI: true,
      supportLevel: 'VIP',
      sortOrder: 2,
    },
    {
      name: 'Enterprise',
      nameAr: 'مؤسسي',
      description: 'For large organizations with enterprise needs',
      descriptionAr: 'للمؤسسات الكبيرة ذات الاحتياجات المؤسسية',
      price: 12000.00,
      currency: 'EGP',
      billingCycle: 'YEARLY',
      messageLimit: 200000,
      features: JSON.stringify({
        channels: ['whatsapp', 'facebook', 'webchat', 'api', 'website', 'custom'],
        advancedDashboard: true,
        unlimitedTraining: true,
        dedicatedSupport: true,
        webhooks: true,
        integrations: true,
        advancedAI: true,
        customModelTuning: true,
        adminRoles: true,
        multiAgents: true,
        sla: true,
      }),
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
      sortOrder: 3,
    },
  ];

  for (const plan of subscriptionPlans) {
    await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: plan,
      create: plan,
    });
  }

  console.log('✅ Subscription Plans created:', subscriptionPlans.length);

  // ===========================================
  // Create Super Admin
  // ===========================================
  const adminPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@123456', 12);
  
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@anmka.com').trim().toLowerCase();
  const superAdmin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      password: adminPassword,
      role: 'SUPER_ADMIN',
      isActive: true,
      companyId: null,
    },
    create: {
      email: adminEmail,
      password: adminPassword,
      name: 'مدير النظام',
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });

  console.log('✅ Super Admin created:', superAdmin.email);

  const { seedNovaDemos, DEMO_PASSWORD, NOVA_DEMO_ACCOUNTS } = await import('./seed-demo.js');
  await seedNovaDemos(prisma);
  console.log('✅ Nova demo accounts seeded:', NOVA_DEMO_ACCOUNTS.length);

  console.log('\n🎉 Database seeded successfully!\n');
  console.log('Default credentials:');
  console.log('- Super Admin: admin@anmka.com / Admin@123456');
  console.log(`- Nova demos (password: ${DEMO_PASSWORD}):`);
  for (const a of NOVA_DEMO_ACCOUNTS) {
    console.log(`  • ${a.userEmail} — ${a.company.name}`);
  }
  console.log('\nSubscription Plans:');
  console.log('- Basic: 2,999 EGP/year (10,000 messages)');
  console.log('- Pro: 5,999 EGP/year (50,000 messages)');
  console.log('- Enterprise: 12,000+ EGP/year (200,000 messages)');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
