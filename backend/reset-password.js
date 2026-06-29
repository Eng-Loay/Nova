/**
 * Reset User Password Script
 * Usage: node reset-password.js <email> <newPassword>
 */

import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function resetPassword(email, newPassword) {
  try {
    console.log(`Searching for user with email: ${email}`);
    
    // Find user
    const user = await prisma.user.findUnique({
      where: { email },
      include: { company: true },
    });

    if (!user) {
      console.error(`❌ User not found with email: ${email}`);
      process.exit(1);
    }

    console.log(`✓ User found: ${user.name} (ID: ${user.id})`);
    console.log(`  - Email: ${user.email}`);
    console.log(`  - Role: ${user.role}`);
    console.log(`  - Is Active: ${user.isActive}`);
    console.log(`  - Company: ${user.company?.name || 'No company'}`);

    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    console.log(`✓ Password hashed successfully`);

    // Update password
    await prisma.user.update({
      where: { id: user.id },
      data: { 
        password: hashedPassword,
        updatedAt: new Date(),
      },
    });

    console.log(`✅ Password reset successfully for ${email}`);
    console.log(`New password: ${newPassword}`);
    
  } catch (error) {
    console.error('❌ Error resetting password:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get command line arguments
const email = process.argv[2];
const newPassword = process.argv[3];

if (!email || !newPassword) {
  console.error('Usage: node reset-password.js <email> <newPassword>');
  console.error('Example: node reset-password.js user@example.com NewPassword123');
  process.exit(1);
}

// Validate password strength
if (newPassword.length < 8) {
  console.error('❌ Password must be at least 8 characters long');
  process.exit(1);
}

resetPassword(email, newPassword);


