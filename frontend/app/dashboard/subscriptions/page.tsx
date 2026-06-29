'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/use-toast';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { formatCurrency, formatDate } from '@/lib/utils';
import api, { subscriptionApi, companyApi } from '@/lib/api';
import { PaymentModal } from '@/components/payment-modal';
import { ttqSubscribe, ttqCompletePayment, ttqAddToCart, ttqInitiateCheckout, ttqPlaceOrder, ttqViewContent } from '@/components/tiktok-pixel';
import { trackViewContent, trackAddToCart, trackInitiateCheckout, trackSubscribe, trackPurchase } from '@/components/facebook-pixel';
import {
  Loader2,
  Check,
  Crown,
  Zap,
  Star,
  MessageSquare,
  AlertTriangle,
  Calendar,
  CreditCard,
  Building,
  ChevronRight,
  Package,
  ShoppingCart,
} from 'lucide-react';

// Plan features
const planFeatures = {
  basic: {
    messages: 10000,
    channels: ['WhatsApp', 'Facebook', 'Web Chat'],
    features: [
      { key: 'basicDashboard', included: true },
      { key: 'basicTraining', included: true },
      { key: 'emailSupport', included: true },
      { key: 'webhooks', included: false },
      { key: 'integrations', included: false },
      { key: 'adminRoles', included: false },
      { key: 'advancedAI', included: false },
    ],
  },
  pro: {
    messages: 50000,
    channels: ['WhatsApp', 'Facebook', 'Web Chat', 'API'],
    features: [
      { key: 'advancedDashboard', included: true },
      { key: 'unlimitedTraining', included: true },
      { key: 'vipSupport', included: true },
      { key: 'webhooks', included: true },
      { key: 'integrations', included: true },
      { key: 'adminRoles', included: false },
      { key: 'advancedAI', included: true },
    ],
  },
  enterprise: {
    messages: 200000,
    channels: ['WhatsApp', 'Facebook', 'Web Chat', 'API', 'Custom'],
    features: [
      { key: 'advancedDashboard', included: true },
      { key: 'unlimitedTraining', included: true },
      { key: 'dedicatedSupport', included: true },
      { key: 'webhooks', included: true },
      { key: 'integrations', included: true },
      { key: 'adminRoles', included: true },
      { key: 'advancedAI', included: true },
      { key: 'customModelTuning', included: true },
      { key: 'sla', included: true },
    ],
  },
};

const planIcons = {
  basic: Zap,
  pro: Star,
  enterprise: Crown,
};

const planColors = {
  basic: 'from-blue-600 to-blue-400',
  pro: 'from-purple-600 to-purple-400',
  enterprise: 'from-amber-600 to-amber-400',
};

export default function SubscriptionsPage() {
  const { toast } = useToast();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  
  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [selectedPlanInfo, setSelectedPlanInfo] = useState<any>(null);

  // Track Pixel Events - View Subscription Page
  useEffect(() => {
    // Facebook Pixel
    trackViewContent({
      content_name: 'Subscription Plans',
      content_category: 'Subscriptions',
      content_type: 'product',
      content_ids: ['subscription_plans_page'],
      value: 399,
    });
    
    // TikTok Pixel
    ttqViewContent({
      content_name: 'Subscription Plans',
      content_id: 'subscription_plans_page',
      value: 399,
    });
  }, []);

  // Refetch plans when page becomes visible (in case admin updated plans)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        queryClient.invalidateQueries({ queryKey: ['subscription', 'plans'] });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [queryClient]);

  // Check payment status from URL params and verify immediately
  useEffect(() => {
    const status = searchParams.get('status');
    const invoiceId = searchParams.get('invoice');
    const paymentStatus = searchParams.get('payment_status');
    const fawaterakId = searchParams.get('fawaterak_id');
    const invoiceIdParam = searchParams.get('invoice_id'); // Fawaterak invoice ID
    const invoiceNumber = searchParams.get('invoice_number'); // Our system invoice number
    
    console.log('🔍 Payment verification check:', {
      status,
      invoiceId,
      paymentStatus,
      fawaterakId,
      invoiceIdParam,
      invoiceNumber,
      allParams: Object.fromEntries(searchParams.entries())
    });
    
    if (status === 'success' && invoiceId) {
      console.log('✅ Payment success detected, verifying with backend...', {
        invoiceId,
        invoice_id: invoiceIdParam,
        payment_status: paymentStatus
      });
      
      // Immediately verify payment status with backend
      // This ensures subscription is activated even if webhook failed
      // Pass all query parameters to backend for proper processing
      subscriptionApi.verifyPayment(invoiceId, {
        payment_status: paymentStatus || undefined,
        status: status || undefined,
        fawaterak_id: fawaterakId || undefined,
        invoice_id: invoiceIdParam || undefined,
        invoice_number: invoiceNumber || undefined
      })
        .then((response) => {
          console.log('✅ Payment verification response:', response.data);
          const invoiceData = response.data.data;
          
          if (invoiceData.verified && invoiceData.updated) {
            // Payment was just verified and updated
            console.log('✅ Payment verified and updated, subscription should be activated');
            toast({
              title: language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!',
              description: language === 'ar' 
                ? 'تم تفعيل اشتراكك بنجاح' 
                : 'Your subscription has been activated',
            });
          } else if (invoiceData.status === 'PAID') {
            // Already paid
            console.log('✅ Invoice is already PAID');
            toast({
              title: language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!',
              description: language === 'ar' 
                ? 'تم تفعيل اشتراكك بنجاح' 
                : 'Your subscription has been activated',
            });
          } else {
            console.log('⚠️ Payment verification completed but status is:', invoiceData.status);
          }
          
          // Refresh subscription data
          queryClient.invalidateQueries({ queryKey: ['subscription'] });
          queryClient.invalidateQueries({ queryKey: ['subscription', 'current'] });
        })
        .catch((error) => {
          console.error('❌ Failed to verify payment:', error);
          console.error('Error details:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
          });
          // Still show success message if coming from success redirect
          toast({
            title: language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!',
            description: language === 'ar' 
              ? 'جاري تفعيل اشتراكك...' 
              : 'Activating your subscription...',
          });
          queryClient.invalidateQueries({ queryKey: ['subscription'] });
        });
    } else if (status === 'success') {
      // Success but no invoice ID - just refresh
      console.log('⚠️ Success status but no invoice ID provided');
      toast({
        title: language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!',
        description: language === 'ar' ? 'تم تفعيل اشتراكك بنجاح' : 'Your subscription has been activated',
      });
      queryClient.invalidateQueries({ queryKey: ['subscription'] });
    } else if (status === 'failed') {
      console.log('❌ Payment failed status detected');
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل الدفع' : 'Payment Failed',
        description: language === 'ar' ? 'حدث خطأ أثناء الدفع. يرجى المحاولة مرة أخرى.' : 'An error occurred during payment. Please try again.',
      });
    }
  }, [searchParams, toast, language, queryClient]);

  // Fetch current company to check businessType
  const { data: company } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Fetch current subscription
  const { data: subscription, isLoading: subLoading } = useQuery({
    queryKey: ['subscription', 'current'],
    queryFn: async () => {
      const response = await api.get('/subscriptions/current');
      return response.data.data;
    },
  });

  // Fetch available plans - backend automatically filters by businessType
  const { data: plans, isLoading: plansLoading } = useQuery({
    queryKey: ['subscription', 'plans', company?.businessType],
    queryFn: async () => {
      const response = await api.get('/subscriptions/plans');
      return response.data.data;
    },
    enabled: !!company, // Only fetch when company data is loaded
    staleTime: 0, // Always refetch to get latest plans
    gcTime: 0, // Don't cache plans (gcTime is the new name for cacheTime in TanStack Query v5)
  });

  // Fetch invoices
  const { data: invoices } = useQuery({
    queryKey: ['subscription', 'invoices'],
    queryFn: async () => {
      const response = await api.get('/subscriptions/invoices');
      return response.data.data;
    },
  });

  // Create payment mutation - redirects to payment URL or opens modal with IFrame
  const createPaymentMutation = useMutation({
    mutationFn: async (planId: string) => {
      setSelectedPlan(planId);
      
      const plan = plans?.find((p: any) => p.id === planId);
      const planPrice = plan?.price || 399;
      const planName = plan?.name || 'Subscription Plan';
      
      // Track Facebook Pixel - Add to Cart (user clicked subscribe)
      trackAddToCart({
        content_name: planName,
        content_ids: [`subscription_${planPrice}`],
        content_type: 'product',
        value: planPrice,
        currency: 'EGP',
      });
      
      // Track TikTok Pixel - Add to Cart (user clicked subscribe)
      ttqAddToCart({
        content_name: planName,
        plan_id: `subscription_${planPrice}`,
        value: planPrice,
      });
      
      const response = await api.post('/subscriptions/payment/create', { planId });
      return response.data.data;
    },
    onSuccess: (data) => {
      // If subscription was activated immediately (free plan)
      if (data.activated) {
        toast({
          title: language === 'ar' ? 'تم تفعيل الباقة بنجاح!' : 'Plan Activated Successfully!',
          description: language === 'ar' 
            ? 'تم تفعيل الباقة المجانية بنجاح' 
            : 'Free plan has been activated successfully',
        });
        // Refresh subscription data
        queryClient.invalidateQueries({ queryKey: ['subscription'] });
        queryClient.invalidateQueries({ queryKey: ['subscription', 'current'] });
        return;
      }

      const checkoutPlanPrice = data.plan?.price || 399;
      const checkoutPlanName = data.plan?.name || 'Subscription Checkout';
      
      // Track Facebook Pixel - Initiate Checkout (payment process started)
      trackInitiateCheckout({
        content_name: checkoutPlanName,
        content_ids: [`subscription_${checkoutPlanPrice}`],
        content_type: 'product',
        num_items: 1,
        value: checkoutPlanPrice,
        currency: 'EGP',
      });
      
      // Track TikTok Pixel - Initiate Checkout (payment process started)
      ttqInitiateCheckout({
        content_name: checkoutPlanName,
        plan_id: `subscription_${checkoutPlanPrice}`,
        value: checkoutPlanPrice,
      });

      // If we have a direct payment URL, redirect to it
      if (data.paymentUrl) {
        toast({
          title: language === 'ar' ? 'جارٍ التوجيه للدفع...' : 'Redirecting to payment...',
          description: language === 'ar' ? 'سيتم توجيهك إلى صفحة الدفع الآمنة' : 'You will be redirected to the secure payment page',
        });
        // Redirect to payment URL
        window.location.href = data.paymentUrl;
        return;
      }
      
      // Fallback to IFrame if no direct URL
      if (data.iframeConfig) {
        setPaymentConfig(data.iframeConfig);
        setSelectedPlanInfo(data.plan);
        setShowPaymentModal(true);
      } else {
        toast({ 
          variant: 'destructive',
          title: language === 'ar' ? 'خطأ' : 'Error',
          description: language === 'ar' 
            ? 'فشل في تحميل نموذج الدفع' 
            : 'Failed to load payment form'
        });
      }
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل إنشاء الفاتورة' : 'Failed to create invoice',
        description: error.response?.data?.error?.message || (language === 'ar' ? 'حدث خطأ، حاول مرة أخرى' : 'An error occurred, please try again'),
      });
    },
  });

  // Handle payment success
  const handlePaymentSuccess = () => {
    const planPrice = selectedPlanInfo?.price || 399;
    const planId = `subscription_${planPrice}`;
    const planName = selectedPlanInfo?.name || 'ANMKA Premium Subscription';
    
    // Track Facebook Pixel events for subscription payment (Sales Campaign Events)
    trackSubscribe({
      content_name: planName,
      content_ids: [planId],
      value: planPrice,
      currency: 'EGP',
      predicted_ltv: planPrice * 12, // Yearly value estimation
    });
    trackPurchase({
      content_name: planName,
      content_ids: [planId],
      content_type: 'product',
      num_items: 1,
      value: planPrice,
      currency: 'EGP',
    });
    
    // Track TikTok Pixel events for subscription payment
    ttqPlaceOrder({
      content_name: planName,
      order_id: planId,
      value: planPrice,
    });
    ttqSubscribe({
      content_name: planName,
      plan_id: planId,
      value: planPrice,
    });
    ttqCompletePayment({
      content_name: planName,
      order_id: planId,
      value: planPrice,
    });

    toast({
      title: language === 'ar' ? 'تم الدفع بنجاح!' : 'Payment Successful!',
      description: language === 'ar' ? 'تم تفعيل اشتراكك بنجاح' : 'Your subscription has been activated',
    });
    setShowPaymentModal(false);
    queryClient.invalidateQueries({ queryKey: ['subscription'] });
  };

  // Handle payment failure
  const handlePaymentFail = () => {
    toast({
      variant: 'destructive',
      title: language === 'ar' ? 'فشل الدفع' : 'Payment Failed',
      description: language === 'ar' ? 'حدث خطأ أثناء الدفع' : 'An error occurred during payment',
    });
  };

  const getFeatureText = (key: string) => {
    const features: Record<string, { ar: string; en: string }> = {
      basicDashboard: { ar: 'لوحة تحكم أساسية', en: 'Basic Dashboard' },
      advancedDashboard: { ar: 'لوحة تحكم متقدمة', en: 'Advanced Dashboard' },
      basicTraining: { ar: 'تدريب بيانات أساسي', en: 'Basic Data Training' },
      unlimitedTraining: { ar: 'تدريب بيانات غير محدود', en: 'Unlimited Data Training' },
      emailSupport: { ar: 'دعم بالبريد الإلكتروني', en: 'Email Support' },
      vipSupport: { ar: 'دعم VIP', en: 'VIP Support' },
      dedicatedSupport: { ar: 'دعم مخصص', en: 'Dedicated Support' },
      webhooks: { ar: 'Webhooks', en: 'Webhooks' },
      integrations: { ar: 'تكاملات (WooCommerce, إلخ)', en: 'Integrations (WooCommerce, etc.)' },
      adminRoles: { ar: 'أدوار المدير', en: 'Admin Roles' },
      multiAgents: { ar: 'وكلاء متعددون', en: 'Multi Agents' },
      advancedAI: { ar: 'ذكاء اصطناعي متقدم', en: 'Advanced AI' },
      customModelTuning: { ar: 'ضبط نموذج مخصص', en: 'Custom Model Tuning' },
      sla: { ar: 'اتفاقية مستوى الخدمة', en: 'SLA' },
    };
    return language === 'ar' ? features[key]?.ar : features[key]?.en;
  };

  const isLoading = subLoading || plansLoading;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  const messagesUsedPercent = subscription 
    ? Math.min(100, (subscription.messagesUsed / subscription.messageLimit) * 100)
    : 0;

  const isTrialActive = subscription?.trialActive;
  const isTrialExpired = subscription?.plan === 'TRIAL' && !isTrialActive;
  const isSubscriptionExpired = subscription?.subscription?.status === 'EXPIRED';

  return (
    <div className="min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={t('subscription.title', language)}
        description={t('subscription.desc', language)}
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-6 sm:space-y-8">
        {/* Alert if trial/subscription expired */}
        {(isTrialExpired || isSubscriptionExpired) && (
          <Card className="bg-red-900/20 border-red-500/30">
            <CardContent className="p-4 flex items-center gap-4">
              <AlertTriangle className="h-8 w-8 text-red-400" />
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-red-400">
                  {isTrialExpired 
                    ? t('subscription.trialExpired', language)
                    : t('subscription.subscriptionExpired', language)}
                </h3>
                <p className="text-sm text-red-300">
                  {t('subscription.renewToKeep', language)}
                </p>
              </div>
              <Button className="bg-red-600 hover:bg-red-500">
                {t('subscription.renewNow', language)}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Current Subscription Status */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Building className="h-5 w-5 text-blue-400" />
              {t('subscription.currentPlan', language)}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className={`grid grid-cols-1 ${company?.businessType === 'ecommerce' ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-6`}>
              {/* Plan Info */}
              <div className="p-4 rounded-lg bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/30">
                <div className="flex items-center gap-3 mb-4">
                  {subscription?.plan === 'TRIAL' ? (
                    <Zap className="h-8 w-8 text-blue-400" />
                  ) : subscription?.plan === 'PRO' ? (
                    <Star className="h-8 w-8 text-purple-400" />
                  ) : subscription?.plan === 'ENTERPRISE' ? (
                    <Crown className="h-8 w-8 text-amber-400" />
                  ) : (
                    <Zap className="h-8 w-8 text-blue-400" />
                  )}
                  <div>
                    <h3 className="text-xl font-bold text-white">
                      {subscription?.plan === 'TRIAL'
                        ? t('subscription.trial', language)
                        : subscription?.plan === 'PRO'
                        ? t('subscription.pro', language)
                        : subscription?.plan === 'ENTERPRISE'
                        ? t('subscription.enterprise', language)
                        : t('subscription.basic', language)}
                    </h3>
                    {isTrialActive && (
                      <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                        {language === 'ar' ? 'تجربة نشطة' : 'Active Trial'}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Store Limits - Only for ecommerce users */}
              {company?.businessType === 'ecommerce' ? (
                <>
                  {/* Products Limit */}
                  <div className="p-4 rounded-lg bg-slate-800/50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-gray-400 flex items-center gap-2">
                        <Package className="h-4 w-4" />
                        {language === 'ar' ? 'عدد المنتجات' : 'Products'}
                      </span>
                      <span className="text-white font-medium">
                        {subscription?.planData?.productLimit === null || subscription?.planData?.productLimit === undefined
                          ? (language === 'ar' ? 'غير محدود' : 'Unlimited')
                          : `${subscription?.productsCount || 0} / ${subscription?.planData?.productLimit}`}
                      </span>
                    </div>
                    {subscription?.planData?.productLimit !== null && subscription?.planData?.productLimit !== undefined && (
                      <>
                        <Progress 
                          value={Math.min(100, ((subscription?.productsCount || 0) / subscription?.planData?.productLimit) * 100)} 
                          className="h-2" 
                        />
                        <p className="text-xs text-gray-500 mt-2">
                          {language === 'ar' 
                            ? `${(subscription?.planData?.productLimit - (subscription?.productsCount || 0)).toLocaleString()} منتج متبقي`
                            : `${(subscription?.planData?.productLimit - (subscription?.productsCount || 0)).toLocaleString()} products remaining`}
                        </p>
                      </>
                    )}
                  </div>

                  {/* Orders Limit */}
                  <div className="p-4 rounded-lg bg-slate-800/50">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-gray-400 flex items-center gap-2">
                        <ShoppingCart className="h-4 w-4" />
                        {language === 'ar' ? 'الطلبات الشهرية' : 'Monthly Orders'}
                      </span>
                      <span className="text-white font-medium">
                        {subscription?.planData?.orderLimit === null || subscription?.planData?.orderLimit === undefined
                          ? (language === 'ar' ? 'غير محدود' : 'Unlimited')
                          : `${subscription?.ordersThisMonth || 0} / ${subscription?.planData?.orderLimit}`}
                      </span>
                    </div>
                    {subscription?.planData?.orderLimit !== null && subscription?.planData?.orderLimit !== undefined && (
                      <>
                        <Progress 
                          value={Math.min(100, ((subscription?.ordersThisMonth || 0) / subscription?.planData?.orderLimit) * 100)} 
                          className="h-2" 
                        />
                        <p className="text-xs text-gray-500 mt-2">
                          {language === 'ar' 
                            ? `${(subscription?.planData?.orderLimit - (subscription?.ordersThisMonth || 0)).toLocaleString()} طلب متبقي`
                            : `${(subscription?.planData?.orderLimit - (subscription?.ordersThisMonth || 0)).toLocaleString()} orders remaining`}
                        </p>
                      </>
                    )}
                  </div>
                </>
              ) : (
                /* Messages Usage - Only for AI users */
                <div className="p-4 rounded-lg bg-slate-800/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-gray-400 flex items-center gap-2">
                      <MessageSquare className="h-4 w-4" />
                      {t('dashboard.messagesUsed', language)}
                    </span>
                    <span className="text-white font-medium">
                      {subscription?.messagesUsed?.toLocaleString()} / {subscription?.messageLimit?.toLocaleString()}
                    </span>
                  </div>
                  <Progress value={messagesUsedPercent} className="h-2" />
                  <p className="text-xs text-gray-500 mt-2">
                    {subscription?.messagesRemaining?.toLocaleString()} {t('dashboard.messagesRemaining', language)}
                  </p>
                </div>
              )}

              {/* Expiry Date */}
              <div className="p-4 rounded-lg bg-slate-800/50">
                <div className="flex items-center gap-2 text-gray-400 mb-2">
                  <Calendar className="h-4 w-4" />
                  {isTrialActive 
                    ? t('dashboard.trialExpires', language)
                    : t('dashboard.planExpires', language)}
                </div>
                <p className="text-xl font-bold text-white">
                  {/* Check if it's a free plan or has very long expiry (100+ years) */}
                  {(() => {
                    const isFree = subscription?.planData?.price === 0 || subscription?.planData?.price === '0' || subscription?.plan === 'FREE';
                    const hasVeryLongExpiry = subscription?.subscriptionDaysRemaining && subscription.subscriptionDaysRemaining > 30000; // ~82 years
                    
                    if (isFree || hasVeryLongExpiry) {
                      return language === 'ar' ? 'بدون انتهاء' : 'No Expiry';
                    } else if (isTrialActive) {
                      return formatDate(subscription?.trialEndDate);
                    } else if (subscription?.subscriptionEndDate) {
                      return formatDate(subscription?.subscriptionEndDate);
                    }
                    return '-';
                  })()}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {(() => {
                    const isFree = subscription?.planData?.price === 0 || subscription?.planData?.price === '0' || subscription?.plan === 'FREE';
                    const hasVeryLongExpiry = subscription?.subscriptionDaysRemaining && subscription.subscriptionDaysRemaining > 30000;
                    
                    if (isFree || hasVeryLongExpiry) {
                      return language === 'ar' ? 'باقة مجانية غير محدودة' : 'Free unlimited plan';
                    } else if (isTrialActive) {
                      return `${subscription?.trialDaysRemaining} ${t('dashboard.daysRemaining', language)}`;
                    } else if (subscription?.subscriptionDaysRemaining) {
                      return `${subscription?.subscriptionDaysRemaining} ${t('dashboard.daysRemaining', language)}`;
                    }
                    return '';
                  })()}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Subscription Plans - Dynamic from API */}
        <div>
          <h2 className="text-2xl font-bold text-white mb-6">
            {t('subscription.choosePlan', language)}
          </h2>
          
          {plans && plans.length > 0 ? (
            <div className={`grid grid-cols-1 ${plans.length === 2 ? 'sm:grid-cols-2' : plans.length === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4 sm:gap-6`}>
              {plans.map((plan: any, index: number) => {
                // Determine plan type for styling
                const planNameLower = plan.name?.toLowerCase() || '';
                const isBasic = planNameLower.includes('basic') || planNameLower.includes('أساسي');
                const isPro = planNameLower.includes('pro') || planNameLower.includes('برو');
                const isEnterprise = planNameLower.includes('enterprise') || planNameLower.includes('مؤسسي');
                const isTrial = planNameLower.includes('trial') || planNameLower.includes('تجريبي');
                
                // Get icon and colors based on plan type
                const PlanIcon = isEnterprise ? Crown : isPro ? Star : isTrial ? Zap : Zap;
                const planColor = isEnterprise 
                  ? 'from-amber-600 to-amber-400' 
                  : isPro 
                  ? 'from-purple-600 to-purple-400' 
                  : 'from-blue-600 to-blue-400';
                const borderColor = isEnterprise 
                  ? 'border-amber-500/30' 
                  : isPro 
                  ? 'border-purple-500/30' 
                  : 'border-slate-800';
                const buttonColor = isEnterprise 
                  ? 'bg-amber-600 hover:bg-amber-500' 
                  : isPro 
                  ? 'bg-purple-600 hover:bg-purple-500' 
                  : 'bg-blue-600 hover:bg-blue-500';
                const iconColor = isEnterprise 
                  ? 'text-amber-400' 
                  : isPro 
                  ? 'text-purple-400' 
                  : 'text-blue-400';
                
                // Check if this is current plan
                const isCurrentPlan = subscription?.plan === plan.name?.toUpperCase() || 
                                     subscription?.subscription?.planId === plan.id;
                
                // Get channels
                const channels = [];
                if (plan.whatsappEnabled) channels.push('WhatsApp');
                if (plan.facebookEnabled) channels.push('Facebook');
                if (plan.webChatEnabled) channels.push(language === 'ar' ? 'دردشة الموقع' : 'Web Chat');
                if (plan.apiEnabled) channels.push('API');
                
                // Get features
                const features = [];
                if (plan.basicDashboard || plan.advancedDashboard) {
                  features.push({ key: plan.advancedDashboard ? 'advancedDashboard' : 'basicDashboard', included: true });
                }
                if (plan.basicTraining || plan.unlimitedTraining) {
                  features.push({ key: plan.unlimitedTraining ? 'unlimitedTraining' : 'basicTraining', included: true });
                }
                if (plan.webhooksEnabled) features.push({ key: 'webhooks', included: true });
                if (plan.woocommerceEnabled) features.push({ key: 'integrations', included: true });
                if (plan.adminRoles) features.push({ key: 'adminRoles', included: true });
                if (plan.multiAgents) features.push({ key: 'multiAgents', included: true });
                if (plan.advancedAI) features.push({ key: 'advancedAI', included: true });
                if (plan.customModelTuning) features.push({ key: 'customModelTuning', included: true });
                if (plan.slaSupport) features.push({ key: 'sla', included: true });
                
                // Support level
                const supportText = plan.supportLevel === 'EMAIL' 
                  ? (language === 'ar' ? 'دعم بالبريد الإلكتروني' : 'Email Support')
                  : plan.supportLevel === 'PRIORITY'
                  ? (language === 'ar' ? 'دعم VIP' : 'VIP Support')
                  : (language === 'ar' ? 'دعم مخصص' : 'Dedicated Support');
                if (plan.supportLevel) {
                  features.push({ key: plan.supportLevel === 'EMAIL' ? 'emailSupport' : plan.supportLevel === 'PRIORITY' ? 'vipSupport' : 'dedicatedSupport', included: true });
                }
                
                // Calculate price with discount
                const originalPrice = parseFloat(plan.originalPrice || plan.price || 0);
                const currentPrice = parseFloat(plan.price || 0);
                const hasDiscount = plan.discount && parseFloat(plan.discount) > 0;
                const discountPercent = hasDiscount ? parseFloat(plan.discount) : 0;
                
                return (
                  <Card 
                    key={plan.id} 
                    className={`bg-slate-900/50 ${borderColor} relative overflow-hidden ${
                      isCurrentPlan ? 'ring-2 ring-blue-500' : ''
                    }`}
                  >
                    <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${planColor}`} />
                    {plan.isPopular && (
                      <Badge className="absolute top-4 right-4 bg-purple-600 text-white z-10">
                        {language === 'ar' ? 'الأكثر شيوعاً' : 'Most Popular'}
                      </Badge>
                    )}
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg bg-gradient-to-br ${planColor}`}>
                          <PlanIcon className="h-6 w-6 text-white" />
                        </div>
                        <div>
                          <CardTitle className="text-white">
                            {language === 'ar' && plan.nameAr ? plan.nameAr : plan.name}
                          </CardTitle>
                          <CardDescription>
                            {language === 'ar' && plan.descriptionAr ? plan.descriptionAr : plan.description || ''}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="text-center py-4">
                        {hasDiscount && originalPrice > currentPrice && (
                          <div className="mb-2">
                            <span className="text-lg line-through text-gray-500">
                              {formatCurrency(originalPrice, plan.currency)}
                            </span>
                            <Badge className="ml-2 bg-red-500/20 text-red-400 border-red-500/30">
                              -{discountPercent}%
                            </Badge>
                          </div>
                        )}
                        <span className="text-4xl font-bold text-white">
                          {formatCurrency(currentPrice, plan.currency)}
                        </span>
                        <span className="text-gray-500 text-sm mr-1">
                          / {plan.billingCycle === 'YEARLY' ? (language === 'ar' ? 'سنوياً' : 'per year') : (language === 'ar' ? 'شهرياً' : 'per month')}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {/* Store-specific limits for ecommerce users */}
                        {company?.businessType === 'ecommerce' ? (
                          <>
                            <div className="flex items-center gap-2 text-gray-300">
                              <Package className={`h-4 w-4 ${iconColor}`} />
                              <span>
                                {plan.productLimit === null || plan.productLimit === undefined
                                  ? (language === 'ar' ? 'منتجات غير محدودة' : 'Unlimited Products')
                                  : `${plan.productLimit?.toLocaleString()} ${language === 'ar' ? 'منتج' : 'products'}`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-gray-300">
                              <ShoppingCart className={`h-4 w-4 ${iconColor}`} />
                              <span>
                                {plan.orderLimit === null || plan.orderLimit === undefined
                                  ? (language === 'ar' ? 'طلبات غير محدودة' : 'Unlimited Orders')
                                  : `${plan.orderLimit?.toLocaleString()} ${language === 'ar' ? 'طلب شهرياً' : 'orders/month'}`}
                              </span>
                            </div>
                          </>
                        ) : (
                          /* AI users - show message limit */
                          <>
                            <div className="flex items-center gap-2 text-gray-300">
                              <MessageSquare className={`h-4 w-4 ${iconColor}`} />
                              <span>
                                {plan.messageLimit?.toLocaleString()} {language === 'ar' ? 'رسالة' : 'messages'}
                              </span>
                            </div>
                            {channels.length > 0 && (
                              <div className="text-sm text-gray-400">
                                {language === 'ar' ? 'القنوات: ' : 'Channels: '}{channels.join(' + ')}
                              </div>
                            )}
                          </>
                        )}

                        {features.length > 0 && (
                          <div className="border-t border-slate-700 pt-3 space-y-2">
                            {features.map((feature: any, idx: number) => (
                              <div key={idx} className="flex items-center gap-2">
                                {feature.included ? (
                                  <Check className="h-4 w-4 text-green-400" />
                                ) : (
                                  <div className="h-4 w-4 rounded-full bg-slate-700" />
                                )}
                                <span className={feature.included ? 'text-gray-300' : 'text-gray-500'}>
                                  {getFeatureText(feature.key)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Button 
                        className={`w-full ${buttonColor}`}
                        onClick={() => createPaymentMutation.mutate(plan.id)}
                        disabled={createPaymentMutation.isPending || isCurrentPlan}
                      >
                        {isCurrentPlan 
                          ? t('subscription.currentPlanLabel', language)
                          : t('subscription.selectPlan', language)}
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-400">{language === 'ar' ? 'لا توجد باقات متاحة حالياً' : 'No plans available at the moment'}</p>
            </div>
          )}
        </div>

        {/* Payment History */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-blue-400" />
              {t('billing.invoices', language)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {invoices && invoices.length > 0 ? (
              <div className="space-y-3">
                {invoices.map((invoice: any) => (
                  <div 
                    key={invoice.id} 
                    className="flex items-center justify-between p-4 rounded-lg bg-slate-800/50 border border-slate-700"
                  >
                    <div className="flex items-center gap-4">
                      <div className={`p-2 rounded-lg ${
                        invoice.status === 'PAID' ? 'bg-green-500/20' : 
                        invoice.status === 'FAILED' ? 'bg-red-500/20' : 'bg-yellow-500/20'
                      }`}>
                        <CreditCard className={`h-5 w-5 ${
                          invoice.status === 'PAID' ? 'text-green-400' : 
                          invoice.status === 'FAILED' ? 'text-red-400' : 'text-yellow-400'
                        }`} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-white">
                          {invoice.invoiceNumber}
                        </p>
                        <p className="text-xs text-gray-400">
                          {formatDate(invoice.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-left">
                        <p className="text-sm font-bold text-white">
                          {invoice.amount} {invoice.currency}
                        </p>
                        <Badge className={`text-xs ${
                          invoice.status === 'PAID' ? 'bg-green-500/20 text-green-400' : 
                          invoice.status === 'FAILED' ? 'bg-red-500/20 text-red-400' : 
                          'bg-yellow-500/20 text-yellow-400'
                        }`}>
                          {invoice.status === 'PAID' ? (language === 'ar' ? 'مدفوع' : 'Paid') :
                           invoice.status === 'FAILED' ? (language === 'ar' ? 'فشل' : 'Failed') :
                           (language === 'ar' ? 'معلق' : 'Pending')}
                        </Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-400 text-center py-8">
                {language === 'ar' ? 'لا توجد فواتير بعد' : 'No invoices yet'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        iframeConfig={paymentConfig}
        planName={language === 'ar' ? selectedPlanInfo?.nameAr : selectedPlanInfo?.name}
        planPrice={selectedPlanInfo?.price || 0}
        currency={selectedPlanInfo?.currency || 'EGP'}
        onSuccess={handlePaymentSuccess}
        onFail={handlePaymentFail}
      />
    </div>
  );
}


