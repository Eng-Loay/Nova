/**
 * Delete Basic Subscriptions
 * This script deletes Basic subscriptions and optionally deactivates companies
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function deleteBasicSubscriptions() {
  try {
    console.log('🔍 Finding Basic subscriptions...\n');

    // Find all Basic subscriptions
    const basicSubscriptions = await prisma.subscription.findMany({
      where: {
        plan: {
          name: {
            contains: 'Basic'
          }
        },
        status: 'ACTIVE'
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            isActive: true,
            plan: true
          }
        },
        plan: {
          select: {
            name: true
          }
        }
      }
    });

    if (basicSubscriptions.length === 0) {
      console.log('✅ No Basic subscriptions found.');
      return;
    }

    console.log(`📊 Found ${basicSubscriptions.length} Basic subscription(s):\n`);
    basicSubscriptions.forEach((sub, index) => {
      console.log(`${index + 1}. ${sub.company.name}`);
      console.log(`   Company ID: ${sub.company.id}`);
      console.log(`   Subscription ID: ${sub.id}`);
      console.log(`   Amount: ${sub.amount} ${sub.currency}`);
      console.log(`   Created: ${sub.createdAt.toISOString().split('T')[0]}`);
      console.log('');
    });

    // Ask for confirmation (in production, you might want to add actual user input)
    console.log('⚠️  This will:');
    console.log('   1. Delete the Basic subscriptions');
    console.log('   2. Set company plan to TRIAL');
    console.log('   3. Deactivate the companies (isActive: false)\n');

    // Delete subscriptions and update companies
    for (const sub of basicSubscriptions) {
      // Delete subscription
      await prisma.subscription.delete({
        where: { id: sub.id }
      });
      console.log(`✅ Deleted subscription for ${sub.company.name}`);

      // Update company: set to TRIAL and deactivate
      await prisma.company.update({
        where: { id: sub.company.id },
        data: {
          plan: 'TRIAL',
          isActive: false,
          subscriptionId: null,
          subscriptionStartDate: null,
          subscriptionEndDate: null
        }
      });
      console.log(`✅ Updated company ${sub.company.name}: set to TRIAL and deactivated\n`);
    }

    console.log(`\n✅ Successfully processed ${basicSubscriptions.length} Basic subscription(s).`);
    console.log('✅ Companies have been deactivated and will be excluded from reports.\n');

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Run the script
deleteBasicSubscriptions()
  .then(() => {
    console.log('✅ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });

