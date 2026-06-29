/**
 * Clear Rate Limit for Login
 * This script can be used to clear rate limit for a specific email
 * Note: Since rate limit uses in-memory store, restarting the server will also clear it
 */

import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config();

console.log('ℹ️  Rate limit is stored in memory.');
console.log('ℹ️  To clear rate limit, you can either:');
console.log('   1. Restart the backend server (recommended)');
console.log('   2. Wait for the rate limit window to expire (5 minutes)');
console.log('\n✅ Restarting backend server will clear all rate limits...\n');


