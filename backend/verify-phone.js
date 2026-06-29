/**
 * Verify Phone Number for User
 * Usage: node verify-phone.js <email>
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function verifyPhone(email) {
  try {
    console.log(`🔍 Searching for user with email: ${email}\n`);
    
    // Find user
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { company: true },
    });

    if (!user) {
      console.error(`❌ User not found with email: ${email}`);
      process.exit(1);
    }

    console.log(`✅ User found:`);
    console.log(`   Name: ${user.name}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Phone: ${user.phone || 'Not set'}`);
    console.log(`   Phone Verified: ${user.phoneVerified ? '✅ Yes' : '❌ No'}`);
    console.log(`   Company: ${user.company?.name || 'No company'}\n`);

    if (!user.phone) {
      console.error(`❌ User has no phone number set!`);
      process.exit(1);
    }

    // Verify phone
    await prisma.user.update({
      where: { id: user.id },
      data: { 
        phoneVerified: true,
        updatedAt: new Date(),
      },
    });

    console.log(`✅ Phone number verified successfully!`);
    console.log(`   Phone: ${user.phone}`);
    console.log(`   Phone Verified: ✅ Yes\n`);
    
  } catch (error) {
    console.error('❌ Error verifying phone:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get command line arguments
const email = process.argv[2];

if (!email) {
  console.error('Usage: node verify-phone.js <email>');
  console.error('Example: node verify-phone.js user@example.com');
  process.exit(1);
}

verifyPhone(email);


