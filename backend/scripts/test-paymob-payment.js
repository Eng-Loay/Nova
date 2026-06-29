/**
 * ===========================================
 * PayMob Payment Test Script - شاملة لجميع طرق الدفع
 * ===========================================
 * يختبر: Intention API | Accept API (قديم) | iframe
 * التشغيل: node scripts/test-paymob-payment.js [company-email]
 *
 * مثال: node scripts/test-paymob-payment.js karim.samir.m.h.m@gmail.com
 */

import { PrismaClient } from '@prisma/client';
import axios from 'axios';

const prisma = new PrismaClient();
const BASE = 'https://accept.paymob.com';
const BASE_OLD = 'https://accept.paymobsolutions.com'; // API القديم (username/password)

const results = { passed: [], failed: [], recommendations: [] };

function log(msg, type = 'info') {
  const icons = { info: 'ℹ️', ok: '✅', fail: '❌', warn: '⚠️' };
  console.log(`${icons[type] || ''} ${msg}`);
}

async function test(name, fn) {
  try {
    const r = await fn();
    results.passed.push(name);
    return r;
  } catch (e) {
    results.failed.push({ name, err: e.message || e });
    return null;
  }
}

async function runTests(companyEmail) {
  console.log('\n========================================');
  console.log('  PayMob Payment Test - اختبار الدفع');
  console.log('========================================\n');

  const config = await prisma.paymobPaymentConfig.findFirst({
    where: companyEmail
      ? { company: { email: companyEmail } }
      : {},
    include: { company: { select: { name: true, email: true, slug: true } } },
  });

  if (!config) {
    console.error('❌ لا يوجد إعداد PayMob. حدد البريد: node scripts/test-paymob-payment.js <email>');
    process.exit(1);
  }

  const apiKey = config.apiKey?.trim();
  const secretKey = config.secretKey?.trim();
  const publicKey = config.publicKey?.trim();
  const integrationId = config.integrationId?.trim();
  const integrationIdNum = parseInt(integrationId, 10) || 4062108;

  log(`الشركة: ${config.company.name} (${config.company.slug})`);
  log(`API Key: ${apiKey ? apiKey.substring(0, 25) + '...' : 'غير موجود'}`);
  log(`Secret Key: ${secretKey ? secretKey.substring(0, 25) + '...' : 'غير موجود'}`);
  log(`Integration ID: ${integrationId || 'غير محدد'} → ${integrationIdNum}`);
  log(`Public Key: ${publicKey ? publicKey.substring(0, 25) + '...' : 'غير موجود'}`);
  console.log('');

  const billing = {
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
  };

  const intentionPayload = {
    amount: 10000,
    currency: 'EGP',
    payment_methods: [integrationIdNum],
    items: [{ name: 'Test Item', amount: 10000, description: 'Test', quantity: 1 }],
    billing_data: billing,
    notification_url: 'https://workflow.anmka.com/chatbot-api/api/v1/paymob/webhook/transaction-processed/test',
    redirection_url: 'https://workflow.anmka.com/',
    expiration: 3600,
    special_reference: 'TEST-' + Date.now(),
  };

  // ========== 1. Intention API (الطريقة الحالية - Unified Checkout) ==========
  console.log('--- 1. Intention API (Unified Checkout - الطريقة الحالية) ---\n');

  let authToken = null;

  // 1.1 auth/tokens بـ API Key
  log('1.1 auth/tokens مع API Key...');
  if (apiKey) {
    try {
      const res = await axios.post(`${BASE}/auth/tokens`, { api_key: apiKey }, { headers: { 'Content-Type': 'application/json' } });
      authToken = res.data?.token;
      if (authToken) {
        log('   تم الحصول على token من auth/tokens', 'ok');
      } else {
        log('   لا يوجد token في الاستجابة', 'fail');
      }
    } catch (e) {
      log(`   فشل: ${e.response?.status} - ${e.response?.data?.detail || e.message}`, 'fail');
    }
  }

  // 1.2 تجربة /api/auth/tokens (مسار بديل)
  if (!authToken && apiKey) {
    log('1.2 /api/auth/tokens (مسار بديل)...');
    try {
      const res = await axios.post(`${BASE}/api/auth/tokens`, { api_key: apiKey }, { headers: { 'Content-Type': 'application/json' } });
      authToken = res.data?.token;
      if (authToken) log('   تم', 'ok');
    } catch (e) {
      log(`   فشل: ${e.response?.status}`, 'fail');
    }
  }

  // 1.3 Intention مع auth token
  if (authToken) {
    log('1.3 إنشاء Intention بـ auth token...');
    try {
      const res = await axios.post(`${BASE}/v1/intention/`, intentionPayload, {
        headers: { Authorization: `Token ${authToken}`, 'Content-Type': 'application/json' },
      });
      log(`   نجح! ID: ${res.data?.id}, client_secret: ***`, 'ok');
      results.passed.push('Intention API (auth token)');
    } catch (e) {
      log(`   فشل: ${e.response?.status} - ${(e.response?.data?.detail || e.message)?.substring(0, 80)}`, 'fail');
    }
  }

  // 1.4 Intention مع Secret Key
  log('1.4 إنشاء Intention بـ Secret Key...');
  try {
    const res = await axios.post(`${BASE}/v1/intention/`, intentionPayload, {
      headers: { Authorization: `Token ${secretKey}`, 'Content-Type': 'application/json' },
    });
    log(`   نجح! ID: ${res.data?.id}`, 'ok');
    results.passed.push('Intention API (Secret Key)');
  } catch (e) {
    const detail = (e.response?.data?.detail || e.message || '').substring(0, 100);
    log(`   فشل: ${e.response?.status} - ${detail}`, 'fail');
    if (detail.includes('Integration ID')) {
      results.recommendations.push('مشكلة Integration ID: تأكد أن المفتاح و Integration ID من نفس الحساب. أو جرب Accept API (iframe)');
    }
  }

  // 1.5 Intention مع API Key مباشرة
  if (apiKey) {
    log('1.5 إنشاء Intention بـ API Key مباشرة...');
    try {
      const res = await axios.post(`${BASE}/v1/intention/`, intentionPayload, {
        headers: { Authorization: `Token ${apiKey}`, 'Content-Type': 'application/json' },
      });
      log(`   نجح! ID: ${res.data?.id}`, 'ok');
    } catch (e) {
      log(`   فشل: ${e.response?.status}`, 'fail');
    }
  }

  // ========== 2. Accept API القديم (ecommerce/orders + payment_keys) ==========
  console.log('\n--- 2. Accept API القديم (ecommerce + payment_keys - iframe) ---\n');

  // جرب accept.paymob.com أولاً (نفس النطاق)
  const oldApiBases = [
    { url: `${BASE}/api`, name: 'accept.paymob.com/api' },
    { url: `${BASE_OLD}/api`, name: 'accept.paymobsolutions.com/api' },
  ];

  for (const { url, name } of oldApiBases) {
    log(`2.1 التحقق من ${name}...`);
  try {
    const authRes = await axios.post(
      `${url}/auth/tokens`,
      { api_key: apiKey },
      { headers: { 'Content-Type': 'application/json' }, timeout: 5000 }
    );
    const oldToken = authRes.data?.token;
    const merchantId = authRes.data?.profile?.id || authRes.data?.merchant_id;
    if (oldToken) {
      log('   API القديم يدعم api_key!', 'ok');
      log('2.2 تسجيل طلب (ecommerce/orders)...');
      const orderPayload = {
        delivery_needed: false,
        amount_cents: 10000,
        currency: 'EGP',
        items: [],
        shipping_data: billing,
      };
      if (merchantId) orderPayload.merchant_id = merchantId;
      const orderRes = await axios.post(
        `${url}/ecommerce/orders`,
        orderPayload,
        { headers: { 'Content-Type': 'application/json' }, params: { token: oldToken } }
      );
      const orderId = orderRes.data?.id;
      if (orderId) {
        log(`   تم! order_id: ${orderId}`, 'ok');
        log('2.3 إنشاء payment_key (للاستخدام مع iframe)...');
        try {
          const keyPayload = {
            amount_cents: 10000,
            currency: 'EGP',
            card_integration_id: integrationIdNum,
            order_id: orderId,
            billing_data: billing,
          };
          const keyRes = await axios.post(
            `${url}/acceptance/payment_keys`,
            keyPayload,
            { headers: { 'Content-Type': 'application/json' }, params: { token: oldToken } }
          );
          const paymentKey = keyRes.data?.token;
          if (paymentKey) {
            log(`   تم! payment_key: ***`, 'ok');
            log(`   رابط iframe: ${url}/acceptance/iframes/{iframe_id}?payment_token=***`, 'info');
            results.passed.push('Accept API (iframe flow)');
            results.recommendations.push('يمكن استخدام Accept API القديم مع iframe - أضف iframe_id من PayMob');
          } else {
            log('   فشل في الحصول على payment_key', 'fail');
          }
        } catch (keyErr) {
          const data = keyErr.response?.data;
          const detail = data?.detail ?? data?.message ?? data?.error ?? keyErr.message;
          const full = typeof data === 'object' ? JSON.stringify(data) : String(detail);
          log(`   فشل payment_key: ${keyErr.response?.status} - ${full?.substring(0, 200)}`, 'fail');
          if (keyErr.response?.status === 400 && !results.recommendations.some(r => r.includes('Invalid Payment'))) {
            const errMsg = keyErr.response?.data ? (Array.isArray(keyErr.response.data) ? keyErr.response.data[0] : keyErr.response.data?.detail || keyErr.response.data?.message) : '';
            if (String(errMsg).includes('integration') || String(errMsg).includes('Invalid Payment')) {
              results.recommendations.push('payment_keys: "Invalid Payment method integration" - Integration ID غير صالح للـ API القديم. قد يحتاج iframe_id أو integration مختلف من PayMob');
            }
          }
        }
      } else {
        log('   فشل في تسجيل الطلب', 'fail');
      }
    } else {
      log('   لا يدعم api_key أو استجابة مختلفة', 'warn');
    }
  } catch (e) {
    if (e.code === 'ECONNREFUSED' || e.code === 'ENOTFOUND') {
      log(`   النطاق ${name} غير متاح`, 'warn');
    } else {
      const detail = e.response?.data?.detail || e.response?.data?.message || e.message;
      log(`   فشل: ${e.response?.status || e.code} - ${String(detail).substring(0, 80)}`, 'fail');
    }
  }
  }

  // ========== 3. Unified Checkout URL ==========
  console.log('\n--- 3. رابط Unified Checkout ---\n');
  if (publicKey) {
    log(`   الرابط: https://accept.paymob.com/unifiedcheckout/?publicKey=${publicKey}&clientSecret=XXX`);
    log('   (يحتاج client_secret من Intention ناجح)');
  }

  // ========== الملخص والتوصيات ==========
  console.log('\n========================================');
  console.log('  الملخص والتوصيات');
  console.log('========================================\n');

  const total = results.passed.length + results.failed.length;
  log(`نجح: ${results.passed.length} | فشل: ${results.failed.length}${total ? ` | المجموع: ${total}` : ''}`);

  if (results.passed.length === 0) {
    console.log('\n📋 توصيات:');
    results.recommendations.push('1. تواصل مع PayMob support@paymob.com مع MID و Integration ID');
    results.recommendations.push('2. تأكد أن API Key و Secret Key و Integration ID من نفس الحساب (Settings + Developers)');
    results.recommendations.push('3. جرب Payment Links من لوحة PayMob كبديل مؤقت');
    results.recommendations.push('4. إذا كان لديك iframe_id من PayMob، يمكن إضافة دعم iframe في الكود');
  }

  results.recommendations.forEach((r) => log(r, 'warn'));

  console.log('\n--- خيار iframe (للتطوير المستقبلي) ---');
  log('لوحة PayMob: Developers → iframes - احصل على iframe_id');
  log('الـ iframe: auth → ecommerce/orders → payment_keys → iframe URL');
  log('رابط iframe: {base}/api/acceptance/iframes/{iframe_id}?payment_token={payment_key}');
  console.log('');
  log('التشغيل: node scripts/test-paymob-payment.js [company-email]');
  console.log('');

  await prisma.$disconnect();
}

const email = process.argv[2];
runTests(email).catch((e) => {
  console.error(e);
  process.exit(1);
});
