/**
 * ===========================================
 * Plan Features Middleware
 * ===========================================
 * Enforces subscription plan feature restrictions
 */

import { prisma } from '../config/database.js';
import { AppError } from './errorHandler.js';

/**
 * Get company's active subscription plan features
 */
export const getCompanyPlanFeatures = async (companyId) => {
  if (!companyId) return null;
  
  // Get company with subscription
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      id: true,
      plan: true,
      trialEndDate: true,
      subscriptionEndDate: true,
      subscriptions: {
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          plan: true
        }
      }
    }
  });

  if (!company) return null;

  // Check if trial or subscription is expired
  const now = new Date();
  const isTrialExpired = company.plan === 'TRIAL' && company.trialEndDate && new Date(company.trialEndDate) < now;
  const isSubscriptionExpired = company.subscriptionEndDate && new Date(company.subscriptionEndDate) < now;

  if (isTrialExpired || (company.plan !== 'TRIAL' && isSubscriptionExpired)) {
    return {
      expired: true,
      plan: company.plan,
      features: null
    };
  }

  // Get active subscription plan features
  const activeSub = company.subscriptions[0];
  if (activeSub && activeSub.plan) {
    return {
      expired: false,
      plan: activeSub.plan.name,
      features: {
        whatsappEnabled: activeSub.plan.whatsappEnabled,
        facebookEnabled: activeSub.plan.facebookEnabled,
        webChatEnabled: activeSub.plan.webChatEnabled,
        apiEnabled: activeSub.plan.apiEnabled,
        advancedDashboard: activeSub.plan.advancedDashboard,
        unlimitedTraining: activeSub.plan.unlimitedTraining,
        customModelTuning: activeSub.plan.customModelTuning,
        webhooksEnabled: activeSub.plan.webhooksEnabled,
        woocommerceEnabled: activeSub.plan.woocommerceEnabled,
        adminRoles: activeSub.plan.adminRoles,
        multiAgents: activeSub.plan.multiAgents,
        slaSupport: activeSub.plan.slaSupport,
        advancedAI: activeSub.plan.advancedAI,
        ecommerceEnabled: activeSub.plan.ecommerceEnabled,
        messageLimit: activeSub.plan.messageLimit,
      }
    };
  }

  // Default trial features
  return {
    expired: false,
    plan: 'TRIAL',
    features: {
      whatsappEnabled: true,
      facebookEnabled: true,
      webChatEnabled: true,
      apiEnabled: false,
      advancedDashboard: false,
      unlimitedTraining: false,
      customModelTuning: false,
      webhooksEnabled: false,
      woocommerceEnabled: false,
      adminRoles: false,
      multiAgents: false,
      slaSupport: false,
      advancedAI: false,
      ecommerceEnabled: true, // Trial includes e-commerce
      messageLimit: 100,
    }
  };
};

/**
 * Middleware to check if a specific feature is enabled
 */
export const requireFeature = (featureName) => {
  return async (req, res, next) => {
    try {
      const companyId = req.user?.companyId;
      
      // Super admins bypass all feature checks
      if (req.user?.role === 'SUPER_ADMIN') {
        return next();
      }

      if (!companyId) {
        throw new AppError('Company not found', 404, 'NO_COMPANY');
      }

      const planData = await getCompanyPlanFeatures(companyId);

      if (!planData) {
        throw new AppError('Unable to verify subscription', 500, 'SUBSCRIPTION_ERROR');
      }

      if (planData.expired) {
        throw new AppError('Subscription expired', 403, 'SUBSCRIPTION_EXPIRED');
      }

      if (!planData.features) {
        throw new AppError('Unable to verify plan features', 500, 'FEATURES_ERROR');
      }

      // Check if the specific feature is enabled
      if (!planData.features[featureName]) {
        throw new AppError(
          `This feature (${featureName}) is not available in your current plan. Please upgrade.`,
          403,
          'FEATURE_NOT_AVAILABLE'
        );
      }

      // Attach plan data to request for later use
      req.planFeatures = planData.features;
      req.planName = planData.plan;

      next();
    } catch (error) {
      next(error);
    }
  };
};

/**
 * Middleware to check WhatsApp feature
 */
export const requireWhatsApp = requireFeature('whatsappEnabled');

/**
 * Middleware to check Facebook feature
 */
export const requireFacebook = requireFeature('facebookEnabled');

/**
 * Middleware to check E-commerce feature
 */
export const requireEcommerce = requireFeature('ecommerceEnabled');

/**
 * Middleware to check WooCommerce feature
 */
export const requireWooCommerce = requireFeature('woocommerceEnabled');

/**
 * Middleware to check API feature
 */
export const requireApi = requireFeature('apiEnabled');

/**
 * Middleware to check Webhooks feature
 */
export const requireWebhooks = requireFeature('webhooksEnabled');

/**
 * Middleware to check Advanced AI feature
 */
export const requireAdvancedAI = requireFeature('advancedAI');

/**
 * Get plan features endpoint (for frontend)
 */
export const getPlanFeaturesHandler = async (req, res, next) => {
  try {
    const companyId = req.user?.companyId;
    
    if (!companyId) {
      return res.json({
        success: true,
        data: {
          plan: 'NONE',
          features: null,
          expired: true
        }
      });
    }

    const planData = await getCompanyPlanFeatures(companyId);

    res.json({
      success: true,
      data: planData
    });
  } catch (error) {
    next(error);
  }
};



