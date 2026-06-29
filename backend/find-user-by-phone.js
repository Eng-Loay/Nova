/**
 * Find User by Phone Number
 * Usage: node find-user-by-phone.js <phone>
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function findUserByPhone(phone) {
  try {
    console.log(`🔍 Searching for user with phone: ${phone}\n`);
    
    // Normalize phone
    const normalizedPhone = phone.trim();
    
    // Try to find with exact match
    let user = await prisma.user.findFirst({
      where: { phone: normalizedPhone },
      include: { company: true },
    });

    // Try with country code variations
    if (!user) {
      const variations = [
        normalizedPhone,
        normalizedPhone.startsWith('0') ? normalizedPhone.substring(1) : `0${normalizedPhone}`,
        normalizedPhone.startsWith('+20') ? normalizedPhone.substring(3) : `+20${normalizedPhone}`,
        normalizedPhone.startsWith('20') ? normalizedPhone.substring(2) : `20${normalizedPhone}`,
      ];
      
      for (const variation of variations) {
        user = await prisma.user.findFirst({
          where: { phone: { contains: variation } },
          include: { company: true },
        });
        if (user) break;
      }
    }

    if (!user) {
      console.error(`❌ User not found with phone: ${phone}`);
      console.log(`\n💡 Tried variations:`, variations || [normalizedPhone]);
      process.exit(1);
    }

    console.log(`✅ User found:`);
    console.log(`   Name: ${user.name}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Phone: ${user.phone}`);
    console.log(`   Phone Verified: ${user.phoneVerified ? '✅ Yes' : '❌ No'}`);
    console.log(`   Role: ${user.role}`);
    console.log(`   Is Active: ${user.isActive ? '✅ Yes' : '❌ No'}`);
    console.log(`   Company: ${user.company?.name || 'No company'}`);
    console.log(`   Last Login: ${user.lastLoginAt || 'Never'}`);
    
  } catch (error) {
    console.error('❌ Error finding user:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get command line arguments
const phone = process.argv[2];

if (!phone) {
  console.error('Usage: node find-user-by-phone.js <phone>');
  console.error('Example: node find-user-by-phone.js 01270712751');
  process.exit(1);
}

findUserByPhone(phone);


