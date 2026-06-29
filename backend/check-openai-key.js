/**
 * Check OpenAI API Key Configuration
 * This script checks if OPENAI_API_KEY is loaded correctly
 */

import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

console.log('🔍 Checking OpenAI API Key Configuration...\n');

// Check if OPENAI_API_KEY exists in environment
if (process.env.OPENAI_API_KEY) {
  const key = process.env.OPENAI_API_KEY.trim();
  console.log('✅ OPENAI_API_KEY found in environment');
  console.log(`   Key length: ${key.length} characters`);
  console.log(`   Key prefix: ${key.substring(0, 10)}...`);
  console.log(`   Key suffix: ...${key.substring(key.length - 10)}`);
  
  if (key.length < 20) {
    console.log('   ⚠️  WARNING: API key seems too short');
  } else {
    console.log('   ✅ API key length looks good');
  }
} else {
  console.log('❌ OPENAI_API_KEY not found in environment');
  console.log('\n💡 Make sure:');
  console.log('   1. .env file exists in backend directory');
  console.log('   2. OPENAI_API_KEY is set in .env file');
  console.log('   3. No extra spaces or quotes around the key');
}

console.log('\n📋 Environment Check:');
console.log(`   NODE_ENV: ${process.env.NODE_ENV || 'not set'}`);
console.log(`   PORT: ${process.env.PORT || 'not set'}`);
console.log(`   DATABASE_URL: ${process.env.DATABASE_URL ? '✅ set' : '❌ not set'}`);

