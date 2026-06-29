/**
 * Script to manually fix invoice payment status
 * Usage: node scripts/fix-invoice-payment.js INV-1764534437764-KNMT6MDLN
 */

import { prisma } from '../src/config/database.js';
import { paymentService } from '../src/services/payment.service.js';
import { logger } from '../src/config/logger.js';
import dotenv from 'dotenv';

dotenv.config();

async function fixInvoicePayment(invoiceNumber) {
  try {
    console.log(`🔍 Searching for invoice: ${invoiceNumber}\n`);

    // Find invoice by invoice number
    const invoice = await prisma.invoice.findFirst({
      where: { invoiceNumber },
      include: { company: true }
    });

    if (!invoice) {
      console.error(`❌ Invoice not found: ${invoiceNumber}`);
      process.exit(1);
    }

    console.log('✅ Found invoice:');
    console.log(`   ID: ${invoice.id}`);
    console.log(`   Invoice Number: ${invoice.invoiceNumber}`);
    console.log(`   Current Status: ${invoice.status}`);
    console.log(`   Amount: ${invoice.amount} ${invoice.currency}`);
    console.log(`   Payment ID (Fawaterak): ${invoice.paymentId || 'N/A'}`);
    console.log(`   Company: ${invoice.company.name} (${invoice.companyId})`);
    console.log(`   Created At: ${invoice.createdAt}\n`);

    if (invoice.status === 'PAID') {
      console.log(`✅ Invoice is already marked as PAID`);
      console.log(`   Paid At: ${invoice.paidAt || 'N/A'}\n`);
      process.exit(0);
    }

    console.log(`🔄 Processing webhook to update payment status...\n`);

    // Simulate webhook data from Fawaterak
    const webhookData = {
      invoice_id: invoice.paymentId || invoice.id,
      invoiceId: invoice.paymentId || invoice.id,
      payment_status: 'paid',
      status: 'paid',
      paymentStatus: 'paid',
      payment_method: invoice.paymentMethod || 'card',
      paymentMethod: invoice.paymentMethod || 'card',
      transaction_id: `TXN-${Date.now()}`,
      transactionId: `TXN-${Date.now()}`,
      payLoad: {
        invoiceId: invoice.id,
        companyId: invoice.companyId
      }
    };

    console.log('📨 Webhook data:', JSON.stringify(webhookData, null, 2));
    console.log('\n');

    // Process webhook
    const result = await paymentService.processWebhook(webhookData);

    if (result.success) {
      console.log(`✅ Webhook processed successfully!`);
      console.log(`   Result:`, JSON.stringify(result, null, 2));
      console.log(`\n`);

      // Get updated invoice
      const updatedInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id }
      });

      console.log(`📊 Updated Invoice Status:`);
      console.log(`   Status: ${updatedInvoice.status}`);
      console.log(`   Paid At: ${updatedInvoice.paidAt || 'N/A'}`);
      console.log(`   Payment Method: ${updatedInvoice.paymentMethod || 'N/A'}`);
      console.log(`   Payment ID: ${updatedInvoice.paymentId || 'N/A'}\n`);

      if (updatedInvoice.status === 'PAID') {
        console.log(`✅ Invoice successfully marked as PAID!\n`);

        // Check if subscription was activated
        const subscription = await prisma.subscription.findFirst({
          where: {
            companyId: invoice.companyId,
            status: 'ACTIVE'
          },
          include: { plan: true },
          orderBy: { createdAt: 'desc' }
        });

        if (subscription) {
          console.log(`✅ Subscription is active:`);
          console.log(`   Plan: ${subscription.plan.name}`);
          console.log(`   Status: ${subscription.status}`);
          console.log(`   End Date: ${subscription.endDate}\n`);
        } else {
          console.log(`⚠️  No active subscription found. Checking if activation is needed...\n`);
        }
      } else {
        console.log(`⚠️  Invoice status is: ${updatedInvoice.status}`);
        console.log(`   Expected: PAID\n`);
      }
    } else {
      console.error(`❌ Failed to process webhook:`);
      console.error(`   ${result.message || 'Unknown error'}\n`);
      process.exit(1);
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get invoice number from command line
const invoiceNumber = process.argv[2];

if (!invoiceNumber) {
  console.error('❌ Please provide invoice number');
  console.log('Usage: node scripts/fix-invoice-payment.js INV-1764534437764-KNMT6MDLN');
  process.exit(1);
}

fixInvoicePayment(invoiceNumber);

