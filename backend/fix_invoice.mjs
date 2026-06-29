import { prisma } from './src/config/database.js';
import { paymentService } from './src/services/payment.service.js';

const invoiceId = 'ad3ee6e1-e66f-47fa-8c12-49cb51a6b669';
const fawaterakId = '6048493';

console.log('Checking invoice...');
const invoice = await prisma.invoice.findUnique({
  where: { id: invoiceId }
});

if (invoice && invoice.status === 'PENDING' && invoice.paymentId === fawaterakId) {
  console.log('Verifying payment with Fawaterak API...');
  const verification = await paymentService.verifyPaymentStatus(fawaterakId);
  console.log('Verification result:', verification);
  
  if (verification.success && (verification.paymentStatus?.toLowerCase() === 'paid' || verification.paymentStatus?.toLowerCase() === 'success')) {
    console.log('Payment is PAID, updating invoice...');
    
    // Update invoice
    await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'PAID',
        paidAt: new Date()
      }
    });
    
    console.log('Invoice updated to PAID');
    
    // Check if subscription needs activation
    const updatedInvoice = await prisma.invoice.findUnique({
      where: { id: invoiceId }
    });
    
    const existingSubscription = await prisma.subscription.findFirst({
      where: {
        companyId: invoice.companyId,
        status: 'ACTIVE',
        paymentId: fawaterakId
      }
    });
    
    if (!existingSubscription) {
      console.log('Activating subscription...');
      await paymentService.activateSubscription(updatedInvoice);
      console.log('Subscription activated!');
    } else {
      console.log('Subscription already exists');
    }
  }
} else {
  console.log('Invoice not found or already processed');
  console.log('Invoice status:', invoice?.status);
  console.log('Payment ID:', invoice?.paymentId);
}

await prisma.$disconnect();
