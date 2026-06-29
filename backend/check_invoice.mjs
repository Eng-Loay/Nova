import { prisma } from './src/config/database.js';

const invoiceId = 'ad3ee6e1-e66f-47fa-8c12-49cb51a6b669';

const invoice = await prisma.invoice.findUnique({
  where: { id: invoiceId },
  include: {
    company: {
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { plan: true }
        }
      }
    }
  }
});

if (invoice) {
  console.log('Invoice Status:', invoice.status);
  console.log('Payment ID:', invoice.paymentId);
  console.log('Company:', invoice.company.name);
  console.log('Active Subscriptions:', invoice.company.subscriptions.length);
  if (invoice.company.subscriptions.length > 0) {
    console.log('Subscription:', JSON.stringify(invoice.company.subscriptions[0], null, 2));
  }
} else {
  console.log('Invoice not found');
}

await prisma.$disconnect();
