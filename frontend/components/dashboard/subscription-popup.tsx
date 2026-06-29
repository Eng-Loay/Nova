'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  X,
  MessageSquare,
  Zap,
  CheckCircle2,
  Crown,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { subscriptionApi } from '@/lib/api';
import { ttqClickButton, ttqViewContent } from '@/components/tiktok-pixel';
import { useAuthStore } from '@/stores/auth.store';

// Primary brand color
const PRIMARY_COLOR = '#2663EB';

interface SubscriptionPopupProps {
  isOpen: boolean;
  onClose: () => void;
  trigger?: 'whatsapp' | 'facebook' | 'store_expired' | 'upgrade';
}

export function SubscriptionPopup({ isOpen, onClose, trigger = 'upgrade' }: SubscriptionPopupProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);

  // لا تعرض البوب أب للسوبر أدمن أبداً
  const isSuperAdmin =
    (user?.email && user.email.toLowerCase() === 'admin@workflow.anmka.com') ||
    user?.role === 'SUPER_ADMIN';

  // Track TikTok Pixel - Popup Viewed
  useEffect(() => {
    if (isOpen && !isSuperAdmin) {
      ttqViewContent({
        content_name: `Subscription Popup - ${trigger}`,
        content_id: 'subscription_popup',
        value: 399,
      });
    }
  }, [isOpen, trigger]);

  const getTriggerMessage = () => {
    switch (trigger) {
      case 'whatsapp':
        return 'لربط الواتساب مع النظام';
      case 'facebook':
        return 'لربط الفيسبوك مع النظام';
      case 'store_expired':
        return 'لاستمرار المتجر في العمل';
      default:
        return 'لفتح كل المميزات';
    }
  };

  const handleSubscribe = async () => {
    setIsLoading(true);
    
    // Track TikTok Pixel - Click Subscribe Button
    ttqClickButton({
      content_name: `Subscribe Button - ${trigger}`,
      button_id: 'subscribe_cta',
    });
    
    try {
      // Navigate to subscription page
      router.push('/dashboard/subscriptions');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'حصل مشكلة',
        description: error.message || 'حاول تاني',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isSuperAdmin || !isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" dir="rtl">
      <Card className="w-full max-w-md bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border-slate-700 animate-in zoom-in-95 duration-300">
        <CardContent className="p-0">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 left-4 text-gray-400 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Header with crown */}
          <div 
            className="px-6 py-8 text-center rounded-t-xl"
            style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}40, ${PRIMARY_COLOR}20)` }}
          >
            <div 
              className="w-20 h-20 mx-auto mb-4 rounded-2xl flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}, ${PRIMARY_COLOR}cc)` }}
            >
              <Crown className="h-10 w-10 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">
              فعّل الاشتراك
            </h2>
            <p className="text-gray-400">
              {getTriggerMessage()}
            </p>
          </div>

          {/* Price section */}
          <div className="px-6 py-6 text-center border-b border-slate-700">
            {/* Original price crossed out */}
            <div className="mb-2">
              <span className="text-gray-500 line-through text-xl">800 جنيه</span>
              <span className="text-emerald-400 text-sm mr-2 font-medium">خصم 50%</span>
            </div>
            <div className="flex items-center justify-center gap-2 mb-2">
              <span className="text-5xl font-bold text-white">399</span>
              <div className="text-right">
                <span className="text-gray-400 block text-sm">جنيه</span>
                <span className="text-gray-500 text-xs">شهرياً</span>
              </div>
            </div>
            <p className="text-gray-500 text-sm">
              فقط! بدون رسوم خفية
            </p>
          </div>

          {/* Features */}
          <div className="px-6 py-6 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-green-400" />
              </div>
              <span className="text-gray-300">ربط الواتساب بالنظام</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-blue-400" />
              </div>
              <span className="text-gray-300">ربط الفيسبوك والانستجرام</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-purple-400" />
              </div>
              <span className="text-gray-300">متجر إلكتروني بدون حدود</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-amber-400" />
              </div>
              <span className="text-gray-300">2000 رسالة شهرياً</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-4 w-4 text-cyan-400" />
              </div>
              <span className="text-gray-300">استقبال طلبات بدون توقف</span>
            </div>
          </div>

          {/* CTA */}
          <div className="px-6 pb-6 space-y-3">
            <Button
              onClick={handleSubscribe}
              disabled={isLoading}
              className="w-full py-6 text-lg font-bold rounded-xl"
              style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}, ${PRIMARY_COLOR}cc)` }}
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Zap className="h-5 w-5 ml-2" />
                  فعّل الاشتراك الآن
                </>
              )}
            </Button>
            <Button
              onClick={onClose}
              variant="ghost"
              className="w-full text-gray-500 hover:text-gray-300"
            >
              لاحقاً
            </Button>
          </div>

          {/* Footer note */}
          <div className="px-6 pb-6 text-center">
            <p className="text-xs text-gray-500">
              يمكنك إلغاء الاشتراك في أي وقت
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
