/**
 * ===========================================
 * Automated Payment Verification Cron Job
 * ===========================================
 * 
 * This script runs periodically to verify payment status for pending invoices.
 * It checks with Fawaterak API and activates subscriptions automatically.
 * 
 * Usage:
 *   - Run manually: node scripts/verify-pending-payments.js
 *   - Add to cron: */5 * * * * cd /path/to/backend && node scripts/verify-pending-payments.js >> logs/payment-verification.log 2>&1
 * 
 * This ensures payments are verified even if:
 *   - Webhook fails
 *   - User doesn't return to success URL
 *   - Network issues prevent immediate verification
 */

import { prisma } from '../src/config/database.js';
import { paymentService } from '../src/services/payment.service.js';
import { logger } from '../src/config/logger.js';
import dotenv from 'dotenv';

dotenv.config();

const MAX_INVOICES_PER_RUN = 50; // Limit to prevent API rate limits
const MIN_AGE_MINUTES = 2; // Only check invoices older than 2 minutes (give webhook time)

async function verifyPendingPayments() {
  const startTime = Date.now();
  logger.info('🔄 Starting automated payment verification...');

  try {
    // Get pending invoices with paymentId that are at least 2 minutes old
    const twoMinutesAgo = new Date(Date.now() - MIN_AGE_MINUTES * 60 * 1000);
    
    const pendingInvoices = await prisma.invoice.findMany({
      where: {
        status: 'PENDING',
        paymentId: { not: null },
        createdAt: { lte: twoMinutesAgo } // Only check invoices older than 2 minutes
      },
      include: { 
        company: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_INVOICES_PER_RUN
    });

    if (pendingInvoices.length === 0) {
      logger.info('✅ No pending invoices found that need verification');
      return {
        success: true,
        checked: 0,
        updated: 0,
        errors: 0
      };
    }

    logger.info(`📋 Found ${pendingInvoices.length} pending invoice(s) to verify`);

    const results = {
      checked: 0,
      updated: 0,
      errors: 0,
      details: []
    };

    for (const invoice of pendingInvoices) {
      results.checked++;
      
      try {
        const ageMinutes = Math.floor((Date.now() - new Date(invoice.createdAt)) / 1000 / 60);
        logger.info(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        logger.info(`Invoice: ${invoice.invoiceNumber}`);
        logger.info(`   ID: ${invoice.id}`);
        logger.info(`   Amount: ${invoice.amount} ${invoice.currency}`);
        logger.info(`   Payment ID (Fawaterak): ${invoice.paymentId}`);
        logger.info(`   Company: ${invoice.company.name}`);
        logger.info(`   Age: ${ageMinutes} minutes`);

        // Verify payment status from Fawaterak API
        logger.info(`   🔍 Verifying payment status from Fawaterak API...`);
        
        const verification = await paymentService.verifyPaymentStatus(invoice.paymentId);
        
        if (verification.success) {
          const fawaterakStatus = verification.paymentStatus?.toLowerCase();
          logger.info(`   ✅ Fawaterak Status: ${fawaterakStatus}`);
          
          if (fawaterakStatus === 'paid' || fawaterakStatus === 'success' || fawaterakStatus === 'completed') {
            logger.info(`   🔄 Payment is PAID in Fawaterak, processing...`);
            
            // Process as webhook to update invoice and activate subscription
            const webhookData = {
              invoice_id: invoice.paymentId,
              invoiceId: invoice.paymentId,
              payment_status: 'paid',
              status: 'paid',
              paymentStatus: 'paid',
              payment_method: verification.paymentMethod || invoice.paymentMethod || 'card',
              transaction_id: verification.transactionId,
              payLoad: {
                invoiceId: invoice.id,
                companyId: invoice.companyId
              }
            };

            const result = await paymentService.processWebhook(webhookData);
            
            if (result.success && result.updated) {
              results.updated++;
              logger.info(`   ✅ Invoice updated to PAID and subscription activated!`);
              
              results.details.push({
                invoiceId: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                status: 'PAID',
                updated: true
              });
            } else if (result.success && !result.updated) {
              logger.info(`   ℹ️  Invoice already processed (status: ${invoice.status})`);
              
              // Check if subscription needs activation
              const updatedInvoice = await prisma.invoice.findUnique({
                where: { id: invoice.id }
              });
              
              if (updatedInvoice.status === 'PAID') {
                const existingSubscription = await prisma.subscription.findFirst({
                  where: {
                    companyId: invoice.companyId,
                    status: 'ACTIVE'
                  }
                });
                
                if (!existingSubscription) {
                  logger.info(`   🔄 Activating subscription for already-paid invoice...`);
                  try {
                    await paymentService.activateSubscription(updatedInvoice);
                    logger.info(`   ✅ Subscription activated!`);
                    results.updated++;
                  } catch (activationError) {
                    logger.error(`   ❌ Failed to activate subscription:`, activationError);
                    results.errors++;
                  }
                }
              }
            } else {
              logger.warn(`   ⚠️  Webhook processing returned failure: ${result.message}`);
              results.errors++;
            }
          } else if (fawaterakStatus === 'failed' || fawaterakStatus === 'declined' || fawaterakStatus === 'cancelled') {
            logger.info(`   ❌ Payment status is FAILED in Fawaterak`);
            
            // Update invoice to FAILED
            await prisma.invoice.update({
              where: { id: invoice.id },
              data: {
                status: 'FAILED',
                paymentMethod: verification.paymentMethod || invoice.paymentMethod
              }
            });
            
            results.updated++;
            results.details.push({
              invoiceId: invoice.id,
              invoiceNumber: invoice.invoiceNumber,
              status: 'FAILED',
              updated: true
            });
          } else {
            logger.info(`   ℹ️  Payment status in Fawaterak: ${fawaterakStatus} (still pending)`);
          }
        } else {
          logger.warn(`   ⚠️  Could not verify from Fawaterak API: ${verification.message}`);
          // Don't count as error - API might be temporarily unavailable
        }
      } catch (error) {
        results.errors++;
        logger.error(`   ❌ Error processing invoice ${invoice.id}:`, error);
        results.details.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          error: error.message
        });
      }
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    logger.info(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    logger.info(`📊 Verification Summary:`);
    logger.info(`   Checked: ${results.checked}`);
    logger.info(`   Updated: ${results.updated}`);
    logger.info(`   Errors: ${results.errors}`);
    logger.info(`   Duration: ${duration}s`);

    return {
      success: true,
      ...results
    };

  } catch (error) {
    logger.error('❌ Fatal error in payment verification:', error);
    return {
      success: false,
      error: error.message
    };
  } finally {
    await prisma.$disconnect();
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  verifyPendingPayments()
    .then((result) => {
      if (result.success) {
        process.exit(0);
      } else {
        process.exit(1);
      }
    })
    .catch((error) => {
      logger.error('Unhandled error:', error);
      process.exit(1);
    });
}

export { verifyPendingPayments };

