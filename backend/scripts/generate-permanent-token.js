/**
 * Generate Permanent Access Token (Lifetime Token)
 * توكن صالح مدى الحياة
 * 
 * This script generates a JWT token that never expires
 * Use with caution - only for system integrations
 */

import jwt from 'jsonwebtoken';
import { prisma } from '../src/config/database.js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: join(__dirname, '../.env') });

async function generatePermanentToken(email) {
  let token = null;
  
  try {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { company: true }
    });

    if (!user) {
      console.error(`❌ User not found: ${email}`);
      return null;
    }

    if (!user.isActive) {
      console.error(`❌ User account is deactivated: ${email}`);
      return null;
    }

    // Generate JWT token WITHOUT expiration
    token = jwt.sign(
      { 
        userId: user.id, 
        type: 'access',
        permanent: true 
      },
      process.env.JWT_SECRET,
      // No expiresIn = token never expires
    );

    console.log('\n✅ Permanent Token Generated Successfully!');
    console.log('✅ تم إنشاء التوكن الدائم بنجاح!\n');
    console.log('='.repeat(80));
    console.log('\n📧 User Email:', email);
    console.log('👤 User Name:', user.name);
    console.log('🔑 User Role:', user.role);
    console.log('🏢 Company:', user.company?.name || 'N/A');
    console.log('\n🔐 PERMANENT ACCESS TOKEN (Copy this token):');
    console.log('-'.repeat(80));
    console.log(token);
    console.log('-'.repeat(80));
    console.log('\n⚠️  IMPORTANT NOTES / ملاحظات مهمة:');
    console.log('1. This token NEVER expires - use with caution');
    console.log('   هذا التوكن لا ينتهي أبداً - استخدمه بحذر');
    console.log('\n2. Store this token securely - never commit it to version control');
    console.log('   قم بتخزين هذا التوكن بشكل آمن - لا ترفعه إلى نظام التحكم في الإصدارات');
    console.log('\n3. To use this token in API requests:');
    console.log('   لاستخدام هذا التوكن في طلبات API:');
    console.log('   Authorization: Bearer <token>');
    console.log('\n4. Example cURL request:');
    console.log('   curl -X GET "https://workflow.anmka.com/api/v1/admin/leads" \\');
    console.log('     -H "Authorization: Bearer ' + token.substring(0, 50) + '..." \\');
    console.log('     -H "Content-Type: application/json"');
    console.log('\n' + '='.repeat(80) + '\n');

    return token;
  } catch (error) {
    console.error('❌ Error generating token:', error.message);
    console.error(error.stack);
    return null;
  } finally {
    // Disconnect from database
    try {
      await prisma.$disconnect();
    } catch (disconnectError) {
      // Ignore disconnect errors
    }
  }
}

// Main execution
(async () => {
  // Get email from command line arguments
  const email = process.argv[2];

  if (!email) {
    console.error('❌ Usage: node generate-permanent-token.js <email>');
    console.error('   Example: node generate-permanent-token.js admin@workflow.anmka.com');
    console.error('\n❌ الاستخدام: node generate-permanent-token.js <email>');
    console.error('   مثال: node generate-permanent-token.js admin@workflow.anmka.com\n');
    process.exit(1);
  }

  const token = await generatePermanentToken(email);
  
  // Exit with appropriate code
  if (token) {
    process.exit(0);
  } else {
    process.exit(1);
  }
})();

