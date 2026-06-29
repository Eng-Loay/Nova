/**
 * Script to check and fix invoice payment status
 * Usage: node scripts/check-invoice-status.js INV-1764534437764-KNMT6MDLN
 */

import { prisma } from '../src/config/database.js';
import { paymentService } from '../src/services/payment.service.js';
import { logger } from '../src/config/logger.js';
import dotenv from 'dotenv';

dotenv.config();

async function checkInvoiceStatus(invoiceNumber) {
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
    console.log(`   Status: ${invoice.status}`);
    console.log(`   Amount: ${invoice.amount} ${invoice.currency}`);
    console.log(`   Payment ID (Fawaterak): ${invoice.paymentId || 'N/A'}`);
    console.log(`   Company: ${invoice.company.name} (${invoice.companyId})`);
    console.log(`   Created At: ${invoice.createdAt}`);
    console.log(`   Paid At: ${invoice.paidAt || 'N/A'}\n`);

    // If invoice has paymentId, verify from Fawaterak
    if (invoice.paymentId) {
      console.log(`🔍 Verifying payment status from Fawaterak API...`);
      console.log(`   Payment ID: ${invoice.paymentId}\n`);

      try {
        const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);

        if (verification.success) {
          console.log('✅ Fawaterak API Response:');
          console.log(`   Payment Status: ${verification.paymentStatus}`);
          console.log(`   Payment Method: ${verification.paymentMethod || 'N/A'}`);
          console.log(`   Transaction ID: ${verification.transactionId || 'N/A'}\n`);

          // Map Fawaterak status to our status
          const fawaterakStatus = verification.paymentStatus?.toLowerCase();
          let newStatus = invoice.status;

          if (fawaterakStatus === 'paid' || fawaterakStatus === 'success' || fawaterakStatus === 'completed') {
            newStatus = 'PAID';
          } else if (fawaterakStatus === 'failed' || fawaterakStatus === 'declined' || fawaterakStatus === 'cancelled') {
            newStatus = 'FAILED';
          }

          if (newStatus !== invoice.status) {
            console.log(`⚠️  Status mismatch detected!`);
            console.log(`   Current Status: ${invoice.status}`);
            console.log(`   Fawaterak Status: ${newStatus}`);
            console.log(`\n🔄 Updating invoice status...\n`);

            // Update invoice
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: {
                status: newStatus,
                paidAt: newStatus === 'PAID' ? new Date() : invoice.paidAt,
                paymentMethod: verification.paymentMethod || invoice.paymentMethod
              }
            });

            console.log(`✅ Invoice status updated to: ${newStatus}`);

            // If paid, activate subscription
            if (newStatus === 'PAID') {
              console.log(`\n🔄 Activating subscription...\n`);
              const updatedInvoice = await prisma.invoice.findUnique({
                where: { id: invoice.id }
              });
              await paymentService.activateSubscription(updatedInvoice);
              console.log(`✅ Subscription activated successfully!\n`);
            }
          } else {
            console.log(`✅ Invoice status is correct: ${invoice.status}`);
          }
        } else {
          console.error(`❌ Failed to verify from Fawaterak API:`);
          console.error(`   ${verification.message || 'Unknown error'}`);
        }
      } catch (verifyError) {
        console.error(`❌ Error verifying from Fawaterak API:`);
        console.error(`   ${verifyError.message}`);
        console.error(`\n💡 Trying to process webhook manually...\n`);

        // Try to simulate webhook
        try {
          const webhookData = {
            invoice_id: invoice.paymentId,
            invoiceId: invoice.paymentId,
            payment_status: 'paid',
            status: 'paid',
            payment_method: 'card'
          };

          const result = await paymentService.processWebhook(webhookData);
          console.log(`✅ Webhook processed:`, result);
        } catch (webhookError) {
          console.error(`❌ Webhook processing failed:`, webhookError.message);
        }
      }
    } else {
      console.log(`⚠️  Invoice does not have Payment ID (Fawaterak ID)`);
      console.log(`   Cannot verify payment status from Fawaterak API\n`);
    }

    // Show final status
    const finalInvoice = await prisma.invoice.findUnique({
      where: { id: invoice.id }
    });

    console.log(`\n📊 Final Invoice Status:`);
    console.log(`   Status: ${finalInvoice.status}`);
    console.log(`   Paid At: ${finalInvoice.paidAt || 'N/A'}`);
    console.log(`   Payment Method: ${finalInvoice.paymentMethod || 'N/A'}\n`);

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
  console.log('Usage: node scripts/check-invoice-status.js INV-1764534437764-KNMT6MDLN');
  process.exit(1);
}

checkInvoiceStatus(invoiceNumber);


