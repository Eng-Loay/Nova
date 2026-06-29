/**
 * Script to check and fix all pending invoices
 * Usage: node scripts/check-pending-invoices.js
 */

import { prisma } from '../src/config/database.js';
import { paymentService } from '../src/services/payment.service.js';
import { logger } from '../src/config/logger.js';
import dotenv from 'dotenv';

dotenv.config();

async function checkPendingInvoices() {
  try {
    console.log('🔍 Searching for pending invoices with paymentId...\n');

    // Get pending invoices with paymentId (Fawaterak ID)
    const pendingInvoices = await prisma.invoice.findMany({
      where: {
        status: 'PENDING',
        paymentId: { not: null }
      },
      include: { company: true },
      orderBy: { createdAt: 'desc' },
      take: 20
    });

    if (pendingInvoices.length === 0) {
      console.log('✅ No pending invoices found with paymentId\n');
      process.exit(0);
    }

    console.log(`📋 Found ${pendingInvoices.length} pending invoice(s):\n`);

    for (const invoice of pendingInvoices) {
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`Invoice: ${invoice.invoiceNumber}`);
      console.log(`   ID: ${invoice.id}`);
      console.log(`   Status: ${invoice.status}`);
      console.log(`   Amount: ${invoice.amount} ${invoice.currency}`);
      console.log(`   Payment ID (Fawaterak): ${invoice.paymentId}`);
      console.log(`   Company: ${invoice.company.name}`);
      console.log(`   Created: ${invoice.createdAt}`);
      console.log(`   Age: ${Math.floor((Date.now() - new Date(invoice.createdAt)) / 1000 / 60)} minutes\n`);

      // Try to verify from Fawaterak API
      if (invoice.paymentId) {
        console.log(`   🔍 Verifying payment status from Fawaterak...`);
        try {
          const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);
          
          if (verification.success) {
            const fawaterakStatus = verification.paymentStatus?.toLowerCase();
            console.log(`   ✅ Fawaterak Status: ${fawaterakStatus}`);
            
            if (fawaterakStatus === 'paid' || fawaterakStatus === 'success' || fawaterakStatus === 'completed') {
              console.log(`   🔄 Payment is PAID in Fawaterak, fixing invoice...\n`);
              
              // Simulate webhook
              const webhookData = {
                invoice_id: invoice.paymentId,
                invoiceId: invoice.paymentId,
                payment_status: 'paid',
                status: 'paid',
                paymentStatus: 'paid',
                payment_method: verification.paymentMethod || invoice.paymentMethod || 'card',
                payLoad: {
                  invoiceId: invoice.id,
                  companyId: invoice.companyId
                }
              };

              const result = await paymentService.processWebhook(webhookData);
              
              if (result.success && result.updated) {
                console.log(`   ✅ Invoice fixed! Status updated to PAID\n`);
              } else if (result.success && !result.updated) {
                console.log(`   ℹ️  Invoice already updated\n`);
              } else {
                console.log(`   ⚠️  Failed to fix invoice: ${result.message}\n`);
              }
            } else {
              console.log(`   ℹ️  Payment status in Fawaterak: ${fawaterakStatus} (not paid yet)\n`);
            }
          } else {
            console.log(`   ⚠️  Could not verify from Fawaterak API: ${verification.message}\n`);
            console.log(`   🔄 Trying to fix manually (assuming paid)...\n`);
            
            // Try manual fix
            const webhookData = {
              invoice_id: invoice.paymentId,
              invoiceId: invoice.paymentId,
              payment_status: 'paid',
              status: 'paid',
              paymentStatus: 'paid',
              payment_method: invoice.paymentMethod || 'card',
              payLoad: {
                invoiceId: invoice.id,
                companyId: invoice.companyId
              }
            };

            const result = await paymentService.processWebhook(webhookData);
            
            if (result.success && result.updated) {
              console.log(`   ✅ Invoice fixed manually! Status updated to PAID\n`);
            } else {
              console.log(`   ⚠️  Manual fix result: ${result.message}\n`);
            }
          }
        } catch (error) {
          console.log(`   ❌ Error verifying: ${error.message}\n`);
        }
      }
    }

    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

    // Get final count
    const remainingPending = await prisma.invoice.count({
      where: {
        status: 'PENDING',
        paymentId: { not: null }
      }
    });

    console.log(`📊 Remaining pending invoices: ${remainingPending}\n`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

checkPendingInvoices();


