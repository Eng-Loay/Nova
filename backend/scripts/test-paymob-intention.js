/**
 * Test PayMob Intention API - verify auth and Integration ID work
 * Run: node scripts/test-paymob-intention.js
 */
import { PrismaClient } from '@prisma/client';
import axios from 'axios';

const prisma = new PrismaClient();
const BASE = 'https://accept.paymob.com';

async function test() {
  console.log('=== PayMob API Test ===\n');
  
  const config = await prisma.paymobPaymentConfig.findFirst({
    where: { company: { email: 'karim.samir.m.h.m@gmail.com' } },
  });
  if (!config) {
    console.error('No PayMob config found for knotssports');
    process.exit(1);
  }

  const apiKey = config.apiKey?.trim();
  const secretKey = config.secretKey?.trim();
  const integrationId = config.integrationId?.trim();
  const integrationIdNum = parseInt(integrationId, 10);

  console.log('Config:');
  console.log('  API Key:', apiKey ? `${apiKey.substring(0, 20)}... (${apiKey.length} chars)` : 'MISSING');
  console.log('  Secret Key:', secretKey ? `${secretKey.substring(0, 20)}...` : 'MISSING');
  console.log('  Integration ID:', integrationId, '→ parsed:', integrationIdNum);
  console.log('');

  const payload = {
    amount: 10000,
    currency: 'EGP',
    payment_methods: [integrationIdNum],
    items: [{ name: 'Test Item', amount: 10000, description: 'Test', quantity: 1 }],
    billing_data: {
      first_name: 'Test',
      last_name: 'User',
      email: 'test@test.com',
      phone_number: '+201000000000',
      apartment: 'NA',
      floor: 'NA',
      street: 'NA',
      building: 'NA',
      city: 'Cairo',
      country: 'EG',
      state: 'Cairo',
    },
    notification_url: 'https://workflow.anmka.com/chatbot-api/api/v1/paymob/webhook/transaction-processed/test',
    redirection_url: 'https://workflow.anmka.com/',
    expiration: 3600,
    special_reference: 'TEST-' + Date.now(),
  };

  // Try 1: API Key as Token
  console.log('Try 1: API Key as Token...');
  if (apiKey) {
    try {
      const res = await axios.post(`${BASE}/v1/intention/`, payload, {
        headers: { Authorization: `Token ${apiKey}`, 'Content-Type': 'application/json' },
      });
      console.log('  ✅ SUCCESS! ID:', res.data?.id);
      await prisma.$disconnect();
      return;
    } catch (err) {
      console.log('  ❌', err.response?.status, err.response?.data?.detail?.substring(0, 100) || err.message);
    }
  }

  // Try 2: Secret Key as Token
  console.log('\nTry 2: Secret Key as Token...');
  try {
    const res = await axios.post(
      `${BASE}/v1/intention/`,
      payload,
      {
        headers: {
          Authorization: `Token ${secretKey}`,
          'Content-Type': 'application/json',
        },
      }
    );
    console.log('  ✅ Intention created!');
    console.log('  ID:', res.data?.id);
    console.log('  client_secret:', res.data?.client_secret ? '***' : 'N/A');
    console.log('  status:', res.data?.status);
  } catch (err) {
    console.log('  ❌', err.response?.status, err.response?.data?.detail?.substring(0, 120) || err.message);
  }

  // Try 3: Integration ID 4062109 (TAP ON PHONE - Online Card) from same account
  console.log('\nTry 3: Integration ID 4062109 (TAP ON PHONE)...');
  try {
    const payload2 = { ...payload, payment_methods: [4062109] };
    const res = await axios.post(`${BASE}/v1/intention/`, payload2, {
      headers: { Authorization: `Token ${secretKey}`, 'Content-Type': 'application/json' },
    });
    console.log('  ✅ SUCCESS! ID:', res.data?.id);
  } catch (err) {
    console.log('  ❌', err.response?.status, err.response?.data?.detail?.substring(0, 120) || err.message);
  }

  // Try 4: Integration ID 4062107 (WALLET)
  console.log('\nTry 4: Integration ID 4062107 (WALLET)...');
  try {
    const payload3 = { ...payload, payment_methods: [4062107] };
    const res = await axios.post(`${BASE}/v1/intention/`, payload3, {
      headers: { Authorization: `Token ${secretKey}`, 'Content-Type': 'application/json' },
    });
    console.log('  ✅ SUCCESS! ID:', res.data?.id);
  } catch (err) {
    console.log('  ❌', err.response?.status, err.response?.data?.detail?.substring(0, 120) || err.message);
  }

  await prisma.$disconnect();
  console.log('\n=== Done ===');
}

test().catch((e) => {
  console.error(e);
  process.exit(1);
});
