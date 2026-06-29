import bcrypt from 'bcryptjs';
import { prisma } from '../src/config/database.js';

async function createSalesUser() {
  try {
    const hashedPassword = await bcrypt.hash('Anmka@122', 10);
    
    const user = await prisma.user.upsert({
      where: { email: 'sales@anmka.com' },
      update: {
        password: hashedPassword,
        role: 'SALES',
        name: 'Sales Team',
        isActive: true
      },
      create: {
        email: 'sales@anmka.com',
        password: hashedPassword,
        role: 'SALES',
        name: 'Sales Team',
        isActive: true
      }
    });

    console.log('✅ Sales account created/updated:', user.email);
    console.log('   Role:', user.role);
    console.log('   ID:', user.id);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

createSalesUser();














