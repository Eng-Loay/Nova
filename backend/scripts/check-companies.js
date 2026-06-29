/**
 * Check Companies Status
 * This script shows all companies and their status
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function checkCompanies() {
  try {
    console.log('🔍 Checking companies...\n');

    // Get all companies
    const companies = await prisma.company.findMany({
      include: {
        subscriptions: {
          select: {
            id: true,
            status: true,
            amount: true,
            createdAt: true,
            plan: {
              select: {
                name: true
              }
            }
          },
          orderBy: {
            createdAt: 'desc'
          }
        },
        _count: {
          select: {
            subscriptions: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    console.log(`📊 Total companies found: ${companies.length}\n`);

    // Group by status
    const active = companies.filter(c => c.isActive);
    const inactive = companies.filter(c => !c.isActive);

    console.log(`✅ Active companies: ${active.length}`);
    console.log(`❌ Inactive companies: ${inactive.length}\n`);

    // Show details
    console.log('📋 Company Details:\n');
    companies.forEach((company, index) => {
      const subscriptions = company.subscriptions;
      const issues = [];
      
      if (!company.isActive) issues.push('❌ INACTIVE');
      if (company.hideSubscriptions) issues.push('👁️  HIDDEN');
      if (company.openaiApiKey && company.openaiApiKey.trim() !== '') {
        issues.push('🔑 Own API');
      }

      console.log(`${index + 1}. ${company.name}`);
      console.log(`   ID: ${company.id}`);
      console.log(`   Plan: ${company.plan}`);
      console.log(`   Status: ${company.isActive ? '✅ Active' : '❌ Inactive'}`);
      console.log(`   Subscriptions: ${subscriptions.length}`);
      subscriptions.forEach((sub, subIndex) => {
        console.log(`      ${subIndex + 1}. ${sub.plan?.name || 'Unknown'} - ${sub.status} - ${sub.amount} ${sub.currency || 'EGP'} (${sub.createdAt.toISOString().split('T')[0]})`);
      });
      if (issues.length > 0) {
        console.log(`   Issues: ${issues.join(', ')}`);
      }
      console.log('');
    });

    // Show inactive companies with subscriptions
    const inactiveWithSubs = inactive.filter(c => c.subscriptions.length > 0);
    if (inactiveWithSubs.length > 0) {
      console.log(`\n⚠️  Inactive companies with subscriptions (should be excluded from reports): ${inactiveWithSubs.length}`);
      inactiveWithSubs.forEach(company => {
        console.log(`   - ${company.name} (${company.subscriptions.length} subscription(s))`);
      });
    }

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
checkCompanies()
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });





