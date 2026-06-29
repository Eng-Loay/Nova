/**
 * Test Login Script
 * Usage: node test-login.js <email> <password>
 */

import { authService } from './src/services/auth.service.js';
import dotenv from 'dotenv';

dotenv.config();

async function testLogin(email, password) {
  try {
    console.log(`🔐 Testing login for: ${email}\n`);
    
    const result = await authService.login({
      email,
      password,
      ipAddress: '127.0.0.1',
      userAgent: 'test-script',
    });

    console.log(`✅ Login successful!`);
    console.log(`   User: ${result.user.name}`);
    console.log(`   Email: ${result.user.email}`);
    console.log(`   Role: ${result.user.role}`);
    console.log(`   Company: ${result.user.company?.name || 'No company'}`);
    console.log(`   Access Token: ${result.accessToken.substring(0, 50)}...`);
    console.log(`   Refresh Token: ${result.refreshToken.substring(0, 50)}...`);
    
  } catch (error) {
    console.error(`❌ Login failed: ${error.message}`);
    console.error(`   Code: ${error.code || 'UNKNOWN'}`);
    if (error.statusCode) {
      console.error(`   Status: ${error.statusCode}`);
    }
    process.exit(1);
  }
}

// Get command line arguments
const email = process.argv[2];
const password = process.argv[3];

if (!email || !password) {
  console.error('Usage: node test-login.js <email> <password>');
  process.exit(1);
}

testLogin(email, password);


