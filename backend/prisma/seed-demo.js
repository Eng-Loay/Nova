/**
 * Shared Nova demo account seeding (used by seed.js and scripts).
 */
import bcrypt from 'bcryptjs';
import { DEMO_PASSWORD, NOVA_DEMO_ACCOUNTS } from './demo-accounts.js';

const SHARED_COMPANY_FIELDS = {
  country: 'EG',
  timezone: 'Africa/Cairo',
  botName: 'Nova',
  botCountry: 'EG',
  botLanguages: JSON.stringify(['ar', 'en']),
  botLanguageStyle: 'colloquial',
  botPurpose: 'both',
  aiModel: 'gpt-4-turbo-preview',
  aiTemperature: 0.7,
  aiMaxTokens: 2048,
  aiMemoryEnabled: true,
  plan: 'TRIAL',
  messagesUsed: 0,
  messageLimit: 500,
  isActive: true,
  businessHours: JSON.stringify({
    sunday: { open: '10:00', close: '22:00' },
    monday: { open: '10:00', close: '22:00' },
    tuesday: { open: '10:00', close: '22:00' },
    wednesday: { open: '10:00', close: '22:00' },
    thursday: { open: '10:00', close: '22:00' },
    friday: { open: '14:00', close: '22:00' },
    saturday: { open: '10:00', close: '22:00' },
  }),
};

async function seedOneDemo(prisma, account, trialEndDate, passwordHash) {
  const companyPayload = {
    slug: account.slug,
    ...SHARED_COMPANY_FIELDS,
    ...account.company,
    trialStartDate: new Date(),
    trialEndDate,
  };

  const company = await prisma.company.upsert({
    where: { slug: account.slug },
    update: companyPayload,
    create: companyPayload,
  });

  await prisma.user.upsert({
    where: { email: account.userEmail },
    update: {
      name: account.userName,
      companyId: company.id,
      isActive: true,
      password: passwordHash,
    },
    create: {
      email: account.userEmail,
      password: passwordHash,
      name: account.userName,
      role: 'ADMIN',
      companyId: company.id,
      isActive: true,
    },
  });

  await prisma.knowledgeBase.deleteMany({ where: { companyId: company.id } });
  for (const entry of account.knowledgeBase) {
    await prisma.knowledgeBase.create({
      data: { ...entry, companyId: company.id, isActive: true },
    });
  }

  const externalIds = account.products.map((p) => p.externalId);
  await prisma.product.deleteMany({
    where: { companyId: company.id, externalId: { notIn: externalIds } },
  });

  for (const product of account.products) {
    await prisma.product.upsert({
      where: {
        companyId_externalId: { companyId: company.id, externalId: product.externalId },
      },
      update: { ...product, currency: 'EGP', inStock: true },
      create: { ...product, currency: 'EGP', inStock: true, companyId: company.id },
    });
  }

  return company;
}

export async function seedNovaDemos(prisma) {
  const trialEndDate = new Date();
  trialEndDate.setDate(trialEndDate.getDate() + 30);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const legacy = await prisma.company.findUnique({ where: { slug: 'demo-company' } });
  if (legacy) {
    await prisma.company.update({
      where: { id: legacy.id },
      data: { slug: 'demo-burger-legacy' },
    });
  }

  for (const account of NOVA_DEMO_ACCOUNTS) {
    const company = await seedOneDemo(prisma, account, trialEndDate, passwordHash);
    console.log('✅ Demo account:', account.userEmail, '→', company.name);
  }

  return { password: DEMO_PASSWORD, accounts: NOVA_DEMO_ACCOUNTS };
}

export { DEMO_PASSWORD, NOVA_DEMO_ACCOUNTS };
