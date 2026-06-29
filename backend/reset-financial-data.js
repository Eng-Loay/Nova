/**
 * Reset Financial Data & Clean Users
 * 
 * This script will:
 * 1. Delete all users except karim.samir.m.h.m@gmail.com (super admin)
 * 2. Reset all financial records (invoices, subscriptions, payments)
 * 3. Mark karim.samir.m.h.m@gmail.com company to exclude from reports
 * 4. Reset all message counters except for karim's company
 */

import { PrismaClient } from '@prisma/client';
import readline from 'readline';

const prisma = new PrismaClient();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(query) {
  return new Promise(resolve => rl.question(query, resolve));
}

async function resetFinancialData() {
  console.log('\n🚨 ========================================');
  console.log('🚨   RESET FINANCIAL DATA & USERS');
  console.log('🚨 ========================================\n');
  
  console.log('⚠️  This script will:');
  console.log('   1. Delete ALL users except karim.samir.m.h.m@gmail.com');
  console.log('   2. Delete all associated companies (except karim\'s)');
  console.log('   3. Delete all invoices, subscriptions, and payments');
  console.log('   4. Reset all message counters');
  console.log('   5. Exclude karim\'s company from reports (hideSubscriptions = true)');
  console.log('\n⚠️  THIS ACTION CANNOT BE UNDONE!\n');

  const confirm1 = await question('Type "YES" to confirm you want to proceed: ');
  
  if (confirm1.trim() !== 'YES') {
    console.log('❌ Operation cancelled.');
    rl.close();
    await prisma.$disconnect();
    process.exit(0);
  }

  const confirm2 = await question('\n⚠️  Are you ABSOLUTELY SURE? Type "DELETE EVERYTHING" to proceed: ');
  
  if (confirm2.trim() !== 'DELETE EVERYTHING') {
    console.log('❌ Operation cancelled.');
    rl.close();
    await prisma.$disconnect();
    process.exit(0);
  }

  console.log('\n🔄 Starting data reset...\n');

  try {
    // Step 1: Find karim's user and company
    console.log('📍 Step 1: Finding karim.samir.m.h.m@gmail.com...');
    const karimUser = await prisma.user.findUnique({
      where: { email: 'karim.samir.m.h.m@gmail.com' },
      include: { company: true }
    });

    if (!karimUser) {
      console.log('❌ Error: User karim.samir.m.h.m@gmail.com not found!');
      console.log('⚠️  Cannot proceed without preserving this user.');
      rl.close();
      await prisma.$disconnect();
      process.exit(1);
    }

    console.log(`✅ Found user: ${karimUser.email} (ID: ${karimUser.id})`);
    console.log(`✅ Found company: ${karimUser.company?.name || 'No company'} (ID: ${karimUser.companyId})`);

    const karimCompanyId = karimUser.companyId;

    // Step 2: Delete all invoices
    console.log('\n💰 Step 2: Deleting all invoices...');
    const deletedInvoices = await prisma.invoice.deleteMany({});
    console.log(`✅ Deleted ${deletedInvoices.count} invoices`);

    // Step 3: Delete all subscriptions
    console.log('\n📦 Step 3: Deleting all subscriptions...');
    const deletedSubscriptions = await prisma.subscription.deleteMany({});
    console.log(`✅ Deleted ${deletedSubscriptions.count} subscriptions`);

    // Step 4: Delete all conversations, messages, and orders (except karim's)
    console.log('\n💬 Step 4: Deleting conversations, messages, and orders...');
    
    // Delete messages first (due to foreign key constraints)
    await prisma.message.deleteMany({
      where: {
        conversation: {
          companyId: { not: karimCompanyId }
        }
      }
    });
    console.log('✅ Deleted messages from other companies');

    // Delete conversations
    const deletedConversations = await prisma.conversation.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log(`✅ Deleted ${deletedConversations.count} conversations`);

    // Delete orders
    const deletedOrders = await prisma.order.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log(`✅ Deleted ${deletedOrders.count} orders`);

    // Step 5: Delete all users except karim
    console.log('\n👥 Step 5: Deleting all users except karim.samir.m.h.m@gmail.com...');
    const deletedUsers = await prisma.user.deleteMany({
      where: {
        email: { not: 'karim.samir.m.h.m@gmail.com' }
      }
    });
    console.log(`✅ Deleted ${deletedUsers.count} users`);

    // Step 6: Delete all companies except karim's
    console.log('\n🏢 Step 6: Deleting all companies except karim\'s...');
    const deletedCompanies = await prisma.company.deleteMany({
      where: {
        id: { not: karimCompanyId }
      }
    });
    console.log(`✅ Deleted ${deletedCompanies.count} companies`);

    // Step 7: Update karim's company to exclude from reports
    console.log('\n⚙️  Step 7: Updating karim\'s company settings...');
    await prisma.company.update({
      where: { id: karimCompanyId },
      data: {
        hideSubscriptions: true,
        messagesUsed: 0,
        subscriptionEndDate: null,
        subscriptionStartDate: null,
        trialEndDate: null,
      }
    });
    console.log('✅ Updated company settings:');
    console.log('   - hideSubscriptions: true (excluded from reports)');
    console.log('   - messagesUsed: 0 (reset counter)');
    console.log('   - Cleared all subscription dates');

    // Step 8: Ensure karim is SUPER_ADMIN
    console.log('\n👑 Step 8: Ensuring karim is SUPER_ADMIN...');
    await prisma.user.update({
      where: { id: karimUser.id },
      data: {
        role: 'SUPER_ADMIN',
        isActive: true
      }
    });
    console.log('✅ User role set to SUPER_ADMIN');

    // Step 9: Clean up orphaned data
    console.log('\n🧹 Step 9: Cleaning up orphaned data...');
    
    await prisma.activityLog.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log('✅ Deleted activity logs');

    await prisma.notification.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log('✅ Deleted notifications');

    await prisma.knowledgeBase.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log('✅ Deleted knowledge base entries');

    await prisma.product.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log('✅ Deleted products');

    await prisma.channel.deleteMany({
      where: { companyId: { not: karimCompanyId } }
    });
    console.log('✅ Deleted channels');

    // Step 10: Summary
    console.log('\n✅ ========================================');
    console.log('✅   DATA RESET COMPLETED SUCCESSFULLY');
    console.log('✅ ========================================\n');
    
    console.log('📊 Summary:');
    console.log(`   ✅ Preserved user: karim.samir.m.h.m@gmail.com`);
    console.log(`   ✅ Preserved company: ${karimUser.company?.name || 'N/A'}`);
    console.log(`   ✅ Company excluded from reports: Yes`);
    console.log(`   ✅ Deleted ${deletedUsers.count} other users`);
    console.log(`   ✅ Deleted ${deletedCompanies.count} other companies`);
    console.log(`   ✅ Deleted ${deletedInvoices.count} invoices`);
    console.log(`   ✅ Deleted ${deletedSubscriptions.count} subscriptions`);
    console.log(`   ✅ Deleted ${deletedConversations.count} conversations`);
    console.log(`   ✅ Deleted ${deletedOrders.count} orders`);
    console.log('\n🎉 System is now reset and ready for fresh start!');
    console.log('🔐 Login with: karim.samir.m.h.m@gmail.com\n');

  } catch (error) {
    console.error('\n❌ Error during reset:', error);
    console.error('\n⚠️  Some data may have been partially deleted.');
    console.error('⚠️  Please check the database manually.');
    process.exit(1);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

// Run the script
resetFinancialData();
