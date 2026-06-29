/**
 * ===========================================
 * Global Error Handler Middleware
 * ===========================================
 */

import { logger } from '../config/logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const errorHandler = (err, req, res, next) => {
  // Default error values
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let code = err.code || 'INTERNAL_ERROR';

  // Log error
  if (statusCode >= 500) {
    logger.error(`[${req.method}] ${req.path} - ${statusCode}: ${message}`, {
      stack: err.stack,
      body: req.body,
      params: req.params,
    });
  } else {
    logger.warn(`[${req.method}] ${req.path} - ${statusCode}: ${message}`);
  }

  // Prisma error handling
  if (err.code === 'P2002') {
    statusCode = 409;
    if (err.message && err.message.includes('subscription_plans_name_key')) {
      message = 'A plan with this name already exists.';
      code = 'DUPLICATE_PLAN_NAME';
    } else {
      message = 'A record with this data already exists';
      code = 'DUPLICATE_ENTRY';
    }
  }

  if (err.code === 'P2003') {
    statusCode = 409;
    if (err.message && err.message.includes('planId')) {
      message = 'Cannot delete this plan because it is assigned to one or more subscriptions. Remove or reassign those subscriptions first.';
      code = 'PLAN_IN_USE';
    } else {
      message = 'This record cannot be deleted because it is in use elsewhere.';
      code = 'FOREIGN_KEY_VIOLATION';
    }
  }

  if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Record not found';
    code = 'NOT_FOUND';
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid token';
    code = 'INVALID_TOKEN';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Token expired';
    code = 'TOKEN_EXPIRED';
  }

  // Validation errors
  if (err.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
  }

  // Send response
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    },
  });
};








