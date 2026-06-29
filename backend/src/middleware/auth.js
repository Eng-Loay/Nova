/**
 * ===========================================
 * Authentication Middleware
 * ===========================================
 */

import jwt from 'jsonwebtoken';
import { prisma, executeWithRetry } from '../config/database.js';
import { AppError } from './errorHandler.js';
import { ROLES } from '../config/constants.js';

/**
 * Verify JWT token and attach user to request
 */
export const authenticate = async (req, res, next) => {
  try {
    // Get token from header or cookie
    let token = req.headers.authorization?.split(' ')[1];
    
    if (!token && req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Get user from database with auto-retry
    const user = await executeWithRetry(async () => {
      return await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: {
          company: true,
        },
      });
    });

    if (!user) {
      throw new AppError('User not found', 401, 'USER_NOT_FOUND');
    }

    if (!user.isActive) {
      throw new AppError('Account is deactivated', 403, 'ACCOUNT_DEACTIVATED');
    }

    // Attach user to request
    req.user = user;
    req.companyId = user.companyId;

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(new AppError('Invalid or expired token', 401, 'INVALID_TOKEN'));
    }
    next(error);
  }
};

/**
 * Check if user has required role
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'FORBIDDEN'));
    }

    next();
  };
};

/**
 * Check if user is super admin
 */
export const isSuperAdmin = (req, res, next) => {
  if (req.user?.role !== ROLES.SUPER_ADMIN) {
    return next(new AppError('Super admin access required', 403, 'FORBIDDEN'));
  }
  next();
};

/**
 * Check if user is admin or super admin
 */
export const isAdmin = (req, res, next) => {
  if (req.user?.role !== ROLES.ADMIN && req.user?.role !== ROLES.SUPER_ADMIN) {
    return next(new AppError('Admin access required', 403, 'FORBIDDEN'));
  }
  next();
};

/**
 * Check if user is sales, admin or super admin
 * SALES role can access leads and users only
 */
export const isSalesOrAdmin = (req, res, next) => {
  const allowedRoles = [ROLES.SALES, ROLES.ADMIN, ROLES.SUPER_ADMIN];
  if (!allowedRoles.includes(req.user?.role)) {
    return next(new AppError('Sales or Admin access required', 403, 'FORBIDDEN'));
  }
  next();
};

/**
 * Check if user can create SALES role (Super Admin only)
 */
export const canCreateSalesRole = (req, res, next) => {
  const { role } = req.body;
  if (role === ROLES.SALES && req.user?.role !== ROLES.SUPER_ADMIN) {
    return next(new AppError('Only Super Admin can create SALES role users', 403, 'FORBIDDEN'));
  }
  next();
};

/**
 * Verify company access
 */
export const verifyCompanyAccess = async (req, res, next) => {
  try {
    const companyId = req.params.companyId || req.body.companyId || req.query.companyId;

    // Super admins can access any company
    if (req.user?.role === ROLES.SUPER_ADMIN) {
      if (companyId) {
        const company = await executeWithRetry(async () => {
          return await prisma.company.findUnique({
            where: { id: companyId },
          });
        });
        if (!company) {
          throw new AppError('Company not found', 404, 'NOT_FOUND');
        }
        req.company = company;
      }
      return next();
    }

    // Regular users can only access their own company
    if (companyId && companyId !== req.user?.companyId) {
      throw new AppError('Access denied to this company', 403, 'FORBIDDEN');
    }

    // Attach company to request
    if (req.user?.company) {
      req.company = req.user.company;
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware to validate companyId exists
 */
export const requireCompanyId = (req, res, next) => {
  if (!req.user?.companyId) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'COMPANY_REQUIRED',
        message: 'Company ID is required. Please ensure your account is associated with a company.',
        messageAr: 'معرف الشركة مطلوب. يرجى التأكد من أن حسابك مرتبط بشركة.',
      },
    });
  }
  next();
};

/**
 * Optional authentication (for public endpoints)
 */
export const optionalAuth = async (req, res, next) => {
  try {
    let token = req.headers.authorization?.split(' ')[1];
    
    if (!token && req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await executeWithRetry(async () => {
        return await prisma.user.findUnique({
          where: { id: decoded.userId },
          include: { company: true },
        });
      });
      
      if (user && user.isActive) {
        req.user = user;
        req.companyId = user.companyId;
      }
    }

    next();
  } catch (error) {
    // Continue without authentication
    next();
  }
};








