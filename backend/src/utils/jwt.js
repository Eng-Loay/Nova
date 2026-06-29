/**
 * ===========================================
 * JWT Token Utilities
 * ===========================================
 */

import jwt from 'jsonwebtoken';
import { prisma, executeWithRetry } from '../config/database.js';
import { generateRandomString } from './helpers.js';

/**
 * Generate access token
 * Increased default TTL from 15m to 1d for better session persistence
 */
export const generateAccessToken = (userId) => {
  return jwt.sign(
    { userId, type: 'access' },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }  // Changed from 15m to 1d
  );
};

/**
 * Generate refresh token
 * Increased default TTL from 7d to 30d for better session persistence
 */
export const generateRefreshToken = async (userId) => {
  const token = generateRandomString(64);
  const expiresAt = new Date();
  
  // Parse expiration time (e.g., '30d', '24h')
  const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '30d';  // Changed from 7d to 30d
  const match = expiresIn.match(/^(\d+)([dhms])$/);
  
  if (match) {
    const value = parseInt(match[1]);
    const unit = match[2];
    
    switch (unit) {
      case 'd':
        expiresAt.setDate(expiresAt.getDate() + value);
        break;
      case 'h':
        expiresAt.setHours(expiresAt.getHours() + value);
        break;
      case 'm':
        expiresAt.setMinutes(expiresAt.getMinutes() + value);
        break;
      case 's':
        expiresAt.setSeconds(expiresAt.getSeconds() + value);
        break;
    }
  } else {
    expiresAt.setDate(expiresAt.getDate() + 7); // Default 7 days
  }

  // Store refresh token in database
  await executeWithRetry(async () => {
    return await prisma.refreshToken.create({
      data: {
        token,
        userId,
        expiresAt,
      },
    });
  });

  return token;
};

/**
 * Verify access token
 */
export const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return null;
  }
};

/**
 * Verify refresh token
 */
export const verifyRefreshToken = async (token) => {
  const refreshToken = await executeWithRetry(async () => {
    return await prisma.refreshToken.findUnique({
      where: { token },
      include: { user: true },
    });
  });

  if (!refreshToken) {
    return null;
  }

  if (refreshToken.expiresAt < new Date()) {
    // Token expired, delete it
    await executeWithRetry(async () => {
      return await prisma.refreshToken.delete({ where: { id: refreshToken.id } });
    });
    return null;
  }

  return refreshToken;
};

/**
 * Revoke refresh token
 */
export const revokeRefreshToken = async (token) => {
  await executeWithRetry(async () => {
    return await prisma.refreshToken.deleteMany({
      where: { token },
    });
  });
};

/**
 * Revoke all refresh tokens for a user
 */
export const revokeAllUserTokens = async (userId) => {
  await executeWithRetry(async () => {
    return await prisma.refreshToken.deleteMany({
      where: { userId },
    });
  });
};

/**
 * Generate token pair (access + refresh)
 */
export const generateTokenPair = async (userId) => {
  const accessToken = generateAccessToken(userId);
  const refreshToken = await generateRefreshToken(userId);
  
  return { accessToken, refreshToken };
};

/**
 * Cleanup expired tokens
 */
export const cleanupExpiredTokens = async () => {
  const result = await executeWithRetry(async () => {
    return await prisma.refreshToken.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  });
  
  return result.count;
};








