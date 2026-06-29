/**
 * Check User Account Script
 * Usage: node check-user.js <email>
 */

import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function checkUser(email, testPassword = null) {
  try {
    console.log(`🔍 Checking user account: ${email}\n`);
    
    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
      include: { 
        company: true,
        refreshTokens: {
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      console.error(`❌ User not found with email: ${email}`);
      process.exit(1);
    }

    console.log(`✅ User Account Details:`);
    console.log(`   Name: ${user.name}`);
    console.log(`   Email: ${user.email}`);
    console.log(`   Role: ${user.role}`);
    console.log(`   Is Active: ${user.isActive ? '✅ Yes' : '❌ No'}`);
    console.log(`   Phone: ${user.phone || 'Not set'}`);
    console.log(`   Phone Verified: ${user.phoneVerified ? '✅ Yes' : '❌ No'}`);
    console.log(`   Company: ${user.company?.name || 'No company'}`);
    console.log(`   Company ID: ${user.companyId || 'No company ID'}`);
    console.log(`   Last Login: ${user.lastLoginAt || 'Never'}`);
    console.log(`   Created At: ${user.createdAt}`);
    console.log(`   Password Hash: ${user.password.substring(0, 20)}...`);

    // Test password if provided
    if (testPassword) {
      console.log(`\n🔐 Testing password...`);
      const isValid = await bcrypt.compare(testPassword, user.password);
      console.log(`   Password Match: ${isValid ? '✅ Yes' : '❌ No'}`);
      
      if (!isValid) {
        console.log(`\n⚠️  Password does not match!`);
      }
    }

    // Check refresh tokens
    console.log(`\n🔑 Refresh Tokens (Last 5):`);
    if (user.refreshTokens && user.refreshTokens.length > 0) {
      user.refreshTokens.forEach((token, index) => {
        console.log(`   ${index + 1}. Created: ${token.createdAt}, Expires: ${token.expiresAt}`);
      });
    } else {
      console.log(`   No refresh tokens found`);
    }

    // Check potential login issues
    console.log(`\n⚠️  Potential Issues:`);
    const issues = [];
    
    if (!user.isActive) {
      issues.push('❌ Account is deactivated');
    }
    
    if (!user.companyId && user.role !== 'SUPER_ADMIN') {
      issues.push('⚠️  User has no company assigned');
    }
    
    if (!user.phoneVerified && user.phone) {
      issues.push('⚠️  Phone number not verified (may affect login)');
    }
    
    if (issues.length === 0) {
      console.log(`   ✅ No issues found`);
    } else {
      issues.forEach(issue => console.log(`   ${issue}`));
    }
    
  } catch (error) {
    console.error('❌ Error checking user:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get command line arguments
const email = process.argv[2];
const testPassword = process.argv[3] || null;

if (!email) {
  console.error('Usage: node check-user.js <email> [testPassword]');
  console.error('Example: node check-user.js user@example.com password123');
  process.exit(1);
}

checkUser(email, testPassword);


