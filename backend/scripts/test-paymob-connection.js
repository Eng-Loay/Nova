/**
 * Test Paymob API Connection for a Company
 * Usage: node scripts/test-paymob-connection.js <company-email>
 */

import { PrismaClient } from '@prisma/client';
import axios from 'axios';

const prisma = new PrismaClient();

async function testPaymobConnection(companyEmail) {
  try {
    console.log('🔍 Searching for company:', companyEmail);
    
    // Find company by email
    const company = await prisma.company.findFirst({
      where: {
        users: {
          some: {
            email: companyEmail
          }
        }
      },
      include: {
        users: {
          where: {
            email: companyEmail
          },
          select: {
            id: true,
            email: true,
            name: true
          }
        }
      }
    });

    if (!company) {
      console.error('❌ Company not found for email:', companyEmail);
      process.exit(1);
    }

    console.log('✅ Company found:');
    console.log('   ID:', company.id);
    console.log('   Name:', company.name);
    console.log('   Email:', company.email);
    console.log('   Users:', company.users.map(u => `${u.name} (${u.email})`).join(', '));
    console.log('');

    // Get Paymob configuration
    console.log('🔍 Fetching Paymob configuration...');
    const paymobConfig = await prisma.paymobPaymentConfig.findUnique({
      where: { companyId: company.id }
    });

    if (!paymobConfig) {
      console.error('❌ Paymob configuration not found for this company');
      process.exit(1);
    }

    console.log('✅ Paymob configuration found:');
    console.log('   Environment:', paymobConfig.environment);
    console.log('   Is Active:', paymobConfig.isActive);
    console.log('   API Key:', paymobConfig.apiKey ? `${paymobConfig.apiKey.substring(0, 15)}...` : 'Not set');
    console.log('   Secret Key:', paymobConfig.secretKey ? `${paymobConfig.secretKey.substring(0, 15)}...` : 'Not set');
    console.log('   Public Key:', paymobConfig.publicKey ? `${paymobConfig.publicKey.substring(0, 15)}...` : 'Not set');
    console.log('   Integration ID:', paymobConfig.integrationId || 'Not set');
    console.log('');

    if (!paymobConfig.isActive) {
      console.warn('⚠️  Paymob is not active for this company');
    }

    if (!paymobConfig.apiKey || !paymobConfig.secretKey || !paymobConfig.publicKey) {
      console.error('❌ Missing required Paymob credentials (API Key, Secret Key, or Public Key)');
      process.exit(1);
    }

    // Test 1: Authenticate with Paymob API
    console.log('🧪 Test 1: Authenticating with Paymob API...');
    try {
      const authResponse = await axios.post('https://accept.paymob.com/api/auth/tokens', {
        api_key: paymobConfig.apiKey
      });

      if (authResponse.data && authResponse.data.token) {
        console.log('✅ Authentication successful!');
        console.log('   Token:', authResponse.data.token.substring(0, 20) + '...');
      } else {
        console.error('❌ Authentication failed: No token received');
        console.error('   Response:', JSON.stringify(authResponse.data, null, 2));
        process.exit(1);
      }
    } catch (authError) {
      console.error('❌ Authentication failed:');
      console.error('   Status:', authError.response?.status);
      console.error('   Message:', authError.response?.data?.detail || authError.message);
      console.error('   Full Response:', JSON.stringify(authError.response?.data, null, 2));
      process.exit(1);
    }

    // Test 2: Create a test payment intention (with minimal amount)
    console.log('');
    console.log('🧪 Test 2: Creating test payment intention...');
    console.log('   Using Secret Key for authorization (as per Paymob API)...');
    try {
      // Create intention with minimal test data
      // Paymob API uses Secret Key directly in Authorization header, not the auth token
      const intentionData = {
        amount: 100, // 1 EGP in cents
        currency: 'EGP',
        payment_methods: paymobConfig.integrationId && paymobConfig.integrationId.trim() !== '' 
          ? [String(paymobConfig.integrationId).trim()] 
          : ['card'],
        items: [{
          name: 'Test Product',
          amount: 100,
          description: 'Test payment intention',
          quantity: 1
        }],
        billing_data: {
          first_name: 'Test',
          last_name: 'User',
          email: 'test@example.com',
          phone_number: '01000000000',
          street: 'Test Street',
          city: 'Cairo',
          country: 'EGY',
          state: 'Cairo'
        },
        customer: {
          first_name: 'Test',
          last_name: 'User',
          email: 'test@example.com'
        }
      };

      const intentionResponse = await axios.post(
        'https://accept.paymob.com/v1/intention/',
        intentionData,
        {
          headers: {
            'Authorization': `Token ${paymobConfig.secretKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      if (intentionResponse.data && intentionResponse.data.id) {
        console.log('✅ Payment intention created successfully!');
        console.log('   Intention ID:', intentionResponse.data.id);
        console.log('   Client Secret:', intentionResponse.data.client_secret ? intentionResponse.data.client_secret.substring(0, 20) + '...' : 'Not provided');
        
        if (intentionResponse.data.payment_methods) {
          console.log('   Payment Methods:', JSON.stringify(intentionResponse.data.payment_methods));
        }
      } else {
        console.error('❌ Payment intention creation failed: No ID received');
        console.error('   Response:', JSON.stringify(intentionResponse.data, null, 2));
      }
    } catch (intentionError) {
      console.error('❌ Payment intention creation failed:');
      console.error('   Status:', intentionError.response?.status);
      console.error('   Status Text:', intentionError.response?.statusText);
      console.error('   Message:', intentionError.response?.data?.detail || intentionError.message);
      
      if (intentionError.response?.status === 401) {
        console.error('');
        console.error('⚠️  SECRET KEY IS INVALID!');
        console.error('   The Secret Key in the database does not match your Paymob account.');
        console.error('   Action Required:');
        console.error('   1. Go to Paymob Dashboard → Settings → API Keys');
        console.error('   2. Copy the correct Secret Key');
        console.error('   3. Update it in the system (Admin Paymob Settings or Company Paymob Integration page)');
      }
      
      if (intentionError.response?.data?.detail?.includes('Integration ID')) {
        console.error('');
        console.error('⚠️  Integration ID issue detected!');
        console.error('   Current Integration ID:', paymobConfig.integrationId || 'Not set');
        console.error('   Recommendation: Remove Integration ID or use a valid one from Paymob Dashboard');
      }
      
      console.error('   Full Response:', JSON.stringify(intentionError.response?.data, null, 2));
    }

    console.log('');
    console.log('✅ Connection test completed!');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get company email from command line
const companyEmail = process.argv[2];

if (!companyEmail) {
  console.error('Usage: node scripts/test-paymob-connection.js <company-email>');
  process.exit(1);
}

testPaymobConnection(companyEmail);
