/**
 * Ensures SUPER_ADMIN exists and password matches ADMIN_PASSWORD in .env.
 * Run: npm run admin:ensure
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const email = (process.env.ADMIN_EMAIL || 'admin@example.com').trim().toLowerCase();
const plain = process.env.ADMIN_PASSWORD || 'Admin@123456';

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash(plain, 12);
  const user = await prisma.user.upsert({
    where: { email },
    update: {
      password,
      role: 'SUPER_ADMIN',
      isActive: true,
      companyId: null,
    },
    create: {
      email,
      password,
      name: 'Super Admin',
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });
  console.log('Super admin ready:', user.email);
  console.log('Use password from ADMIN_PASSWORD in backend/.env (default Admin@123456).');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
