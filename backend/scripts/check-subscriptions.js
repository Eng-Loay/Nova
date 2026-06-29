/**
 * Check Subscriptions and Companies Status
 * This script shows all subscriptions and their company status
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function checkSubscriptions() {
  try {
    console.log('🔍 Checking subscriptions and companies...\n');

    // Get all subscriptions
    const subscriptions = await prisma.subscription.findMany({
      include: {
        company: {
          select: {
            id: true,
            name: true,
            isActive: true,
            hideSubscriptions: true,
            openaiApiKey: true,
            plan: true,
          }
        },
        plan: {
          select: {
            name: true,
            price: true,
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    console.log(`📊 Total subscriptions found: ${subscriptions.length}\n`);

    // Group by status
    const active = subscriptions.filter(s => s.status === 'ACTIVE');
    const expired = subscriptions.filter(s => s.status === 'EXPIRED');
    const cancelled = subscriptions.filter(s => s.status === 'CANCELLED');

    console.log(`✅ Active: ${active.length}`);
    console.log(`❌ Expired: ${expired.length}`);
    console.log(`🚫 Cancelled: ${cancelled.length}\n`);

    // Check for inactive companies
    const inactiveCompanies = subscriptions.filter(s => !s.company.isActive);
    const hiddenCompanies = subscriptions.filter(s => s.company.hideSubscriptions);
    const ownApiCompanies = subscriptions.filter(s => 
      s.company.openaiApiKey && s.company.openaiApiKey.trim() !== ''
    );

    console.log(`⚠️  Subscriptions with inactive companies: ${inactiveCompanies.length}`);
    console.log(`👁️  Subscriptions with hidden companies: ${hiddenCompanies.length}`);
    console.log(`🔑 Subscriptions with companies using own API: ${ownApiCompanies.length}\n`);

    // Show details
    console.log('📋 Subscription Details:\n');
    subscriptions.forEach((sub, index) => {
      const company = sub.company;
      const plan = sub.plan;
      const issues = [];
      
      if (!company.isActive) issues.push('❌ Company inactive');
      if (company.hideSubscriptions) issues.push('👁️  Company hidden');
      if (company.openaiApiKey && company.openaiApiKey.trim() !== '') {
        issues.push('🔑 Company uses own API');
      }

      console.log(`${index + 1}. ${company.name || 'Unknown'}`);
      console.log(`   Plan: ${plan?.name || 'Unknown'} (${sub.status})`);
      console.log(`   Amount: ${sub.amount} ${sub.currency}`);
      console.log(`   Created: ${sub.createdAt.toISOString().split('T')[0]}`);
      if (issues.length > 0) {
        console.log(`   Issues: ${issues.join(', ')}`);
      }
      console.log('');
    });

    // Count subscriptions that should be excluded from reports
    const shouldExclude = subscriptions.filter(s => {
      const company = s.company;
      return (
        !company.isActive ||
        company.hideSubscriptions ||
        (company.openaiApiKey && company.openaiApiKey.trim() !== '')
      );
    });

    console.log(`\n🚫 Subscriptions that should be EXCLUDED from reports: ${shouldExclude.length}`);
    console.log(`✅ Subscriptions that should be INCLUDED in reports: ${subscriptions.length - shouldExclude.length}\n`);

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
checkSubscriptions()
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });





