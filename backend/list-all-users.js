/**
 * List All Users Script
 * Usage: node list-all-users.js [searchTerm]
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function listUsers(searchTerm = null) {
  try {
    console.log(`🔍 Searching for users...\n`);
    
    const searchLower = searchTerm?.toLowerCase();
    const where = searchTerm ? {
      OR: [
        { email: { contains: searchLower } },
        { name: { contains: searchLower } },
        { phone: { contains: searchTerm } },
      ],
    } : {};

    const users = await prisma.user.findMany({
      where,
      include: { company: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    if (users.length === 0) {
      console.log(`❌ No users found`);
      if (searchTerm) {
        console.log(`   Search term: ${searchTerm}`);
      }
      process.exit(1);
    }

    console.log(`✅ Found ${users.length} user(s):\n`);
    
    users.forEach((user, index) => {
      console.log(`${index + 1}. ${user.name}`);
      console.log(`   Email: ${user.email}`);
      console.log(`   Phone: ${user.phone || 'Not set'}`);
      console.log(`   Phone Verified: ${user.phoneVerified ? '✅ Yes' : '❌ No'}`);
      console.log(`   Role: ${user.role}`);
      console.log(`   Is Active: ${user.isActive ? '✅ Yes' : '❌ No'}`);
      console.log(`   Company: ${user.company?.name || 'No company'}`);
      console.log(`   Last Login: ${user.lastLoginAt || 'Never'}`);
      console.log(`   Created: ${user.createdAt}`);
      console.log('');
    });
    
  } catch (error) {
    console.error('❌ Error listing users:', error.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

// Get command line arguments
const searchTerm = process.argv[2] || null;

listUsers(searchTerm);

