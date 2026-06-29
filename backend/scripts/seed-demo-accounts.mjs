import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedNovaDemos, DEMO_PASSWORD, NOVA_DEMO_ACCOUNTS } from '../prisma/seed-demo.js';

const prisma = new PrismaClient();

await seedNovaDemos(prisma);
console.log(`\n🔑 Password for all: ${DEMO_PASSWORD}`);
for (const a of NOVA_DEMO_ACCOUNTS) {
  console.log(`  • ${a.userEmail} — ${a.company.name}`);
}
await prisma.$disconnect();
