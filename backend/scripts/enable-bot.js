/**
 * Enable Bot for All Active Companies
 * This script enables the bot for all active companies
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function enableBotForAllCompanies() {
  try {
    console.log('🔍 Checking companies...\n');

    // Get all active companies
    const companies = await prisma.company.findMany({
      where: {
        isActive: true,
        botEnabled: false, // Only update companies where bot is disabled
      },
      select: {
        id: true,
        name: true,
        botEnabled: true,
      },
    });

    if (companies.length === 0) {
      console.log('✅ No companies found with disabled bot.');
      return;
    }

    console.log(`📊 Found ${companies.length} company/companies with disabled bot:\n`);
    companies.forEach((company) => {
      console.log(`   - ${company.name} (ID: ${company.id})`);
    });

    // Enable bot for all active companies
    const result = await prisma.company.updateMany({
      where: {
        isActive: true,
        botEnabled: false,
      },
      data: {
        botEnabled: true,
      },
    });

    console.log(`\n✅ Successfully enabled bot for ${result.count} company/companies.\n`);

    // Verify
    const updatedCompanies = await prisma.company.findMany({
      where: {
        isActive: true,
        botEnabled: true,
      },
      select: {
        id: true,
        name: true,
        botEnabled: true,
      },
    });

    console.log(`✅ Total active companies with bot enabled: ${updatedCompanies.length}\n`);
  } catch (error) {
    console.error('❌ Error enabling bot:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
enableBotForAllCompanies()
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });





