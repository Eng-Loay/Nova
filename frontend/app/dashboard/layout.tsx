'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { useAuthStore } from '@/stores/auth.store';
import { authApi, subscriptionApi } from '@/lib/api';
import { socketService } from '@/lib/socket';
import { Loader2, AlertTriangle, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import Link from 'next/link';
import { MobileMenuProvider, useMobileMenu } from '@/components/dashboard/mobile-menu-context';
import { AutoPushSubscribe } from '@/components/auto-push-subscribe';
import { SupportChatbot } from '@/components/dashboard/support-chatbot';

interface SubscriptionStatus {
  plan: string;
  trialActive: boolean;
  trialDaysRemaining: number;
  messagesRemaining: number;
  messageLimit: number;
  subscriptionEndDate: string | null;
  trialEndDate: string | null;
}

// Inner component that uses the mobile menu hook
function DashboardContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, accessToken, setUser, setToken, setLoading, isLoading } = useAuthStore();
  const { language } = useLanguageStore();
  const [mounted, setMounted] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);
  const [subscriptionBlocked, setSubscriptionBlocked] = useState(false);
  const { isOpen: isMobileMenuOpen, setIsOpen: setIsMobileMenuOpen } = useMobileMenu();

  // Pages that should be accessible even when subscription is blocked
  const allowedPaths = [
    '/dashboard/subscriptions',
    '/dashboard/billing',
    '/dashboard/settings',
    '/dashboard/channels',
    '/dashboard/admin'
  ];

  const isAllowedPath = allowedPaths.some(path => pathname?.startsWith(path));

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close mobile menu on route change - must be before conditional renders
  useEffect(() => {
    setIsMobileMenuOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    const checkAuth = async () => {
      // Check for token in localStorage
      const storedToken = localStorage.getItem('accessToken');
      
      if (!storedToken) {
        setLoading(false);
        router.push('/auth/login');
        return;
      }

      try {
        // Verify token and get user profile
        const response = await authApi.getProfile();
        setUser(response.data.data);
        setToken(storedToken);
        
        // Flomers: Optional redirect to create e-store on first visit
        const isFirstVisit = localStorage.getItem('first_dashboard_visit') === 'true';
        if (isFirstVisit && pathname === '/dashboard/overview') {
          localStorage.removeItem('first_dashboard_visit');
        }
        
        // Check subscription status (skip for super admins)
        if (response.data.data.role !== 'SUPER_ADMIN' && response.data.data.companyId) {
          try {
            const subResponse = await subscriptionApi.getCurrent();
            const subData = subResponse.data.data;
            setSubscriptionStatus(subData);
            
            // Check if subscription is expired or message limit reached
            // Note: Free plan (TRIAL/FREE) never expires, only checks message limit
            const now = new Date();
            const isFreeOrTrial = subData.plan === 'TRIAL' || subData.plan === 'FREE';
            const subExpired = !isFreeOrTrial && subData.subscriptionEndDate && 
              new Date(subData.subscriptionEndDate) < now;
            const noMessages = subData.messageLimit > 0 && subData.messagesRemaining <= 0;
            
            // Only block if paid subscription expired or no messages remaining
            if (subExpired || noMessages) {
              setSubscriptionBlocked(true);
            }
          } catch (subError) {
            console.error('Failed to check subscription:', subError);
          }
        }
        
        // Connect socket
        socketService.connect(storedToken);
        
        // Join company room
        if (response.data.data.companyId) {
          socketService.joinCompany(response.data.data.companyId);
        }
      } catch (error) {
        // Token invalid, try to refresh
        try {
          const refreshResponse = await authApi.refresh();
          const d = refreshResponse.data.data;
          setUser(d.user);
          setToken(d.accessToken);
          if (d.refreshToken) {
            localStorage.setItem('refreshToken', d.refreshToken);
            useAuthStore.setState({ refreshToken: d.refreshToken });
          }
          socketService.connect(d.accessToken);
          if (d.user.companyId) {
            socketService.joinCompany(d.user.companyId);
          }
        } catch (refreshError) {
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          setLoading(false);
          router.push('/auth/login');
          return;
        }
      }
      
      setLoading(false);
    };

    if (mounted) {
      checkAuth();
    }

    return () => {
      socketService.disconnect();
    };
  }, [mounted, router, setUser, setToken, setLoading]);

  if (!mounted || isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
          <p className="text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  // Show subscription required page if blocked and not on allowed path
  if (subscriptionBlocked && !isAllowedPath && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="flex h-screen bg-slate-950" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        {/* Mobile Overlay */}
        {isMobileMenuOpen && (
          <div 
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
        
        {/* Sidebar - Hidden on mobile, visible on desktop */}
        <aside className={`
          fixed lg:static inset-y-0 ${language === 'ar' ? 'right-0' : 'left-0'} 
          w-64 flex-shrink-0 z-50
          transform transition-transform duration-300 ease-in-out
          ${isMobileMenuOpen ? 'translate-x-0' : language === 'ar' ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}>
          <Sidebar />
        </aside>

        <main className="flex-1 overflow-auto flex items-center justify-center">
          <div className="max-w-md mx-auto text-center p-8 bg-slate-900/50 rounded-2xl border border-slate-800">
            <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertTriangle className="h-8 w-8 text-red-400" />
            </div>
            
            <h2 className="text-2xl font-bold text-white mb-4">
              {subscriptionStatus?.messagesRemaining === 0
                ? (language === 'ar' ? 'تم استنفاد حد الرسائل' : 'Message Limit Reached')
                : (language === 'ar' ? 'الترقية مطلوبة' : 'Upgrade Required')
              }
            </h2>
            
            <p className="text-gray-400 mb-8">
              {subscriptionStatus?.messagesRemaining === 0
                ? (language === 'ar'
                    ? 'لقد وصلت إلى الحد الأقصى للرسائل في خطتك الحالية. قم بترقية خطتك للمتابعة.'
                    : 'You have reached your message limit. Upgrade your plan to continue.')
                : (language === 'ar'
                    ? 'فعّل الاشتراك للاستمرار في استخدام جميع الميزات.'
                    : 'Activate subscription to continue using all features.')
              }
            </p>
            
            <Link href="/dashboard/subscriptions">
              <Button size="lg" className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white px-8">
                <CreditCard className={`h-5 w-5 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
                {language === 'ar' ? 'اشترك الآن' : 'Subscribe Now'}
              </Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-950" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Mobile Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
      
      {/* Sidebar - Hidden on mobile, visible on desktop */}
      <aside className={`
        fixed lg:static inset-y-0 ${language === 'ar' ? 'right-0' : 'left-0'} 
        w-64 flex-shrink-0 z-50
        transform transition-transform duration-300 ease-in-out
        ${isMobileMenuOpen ? 'translate-x-0' : language === 'ar' ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <Sidebar />
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto lg:ml-0">
        {children}
      </main>

      {/* Auto subscribe to push notifications */}
      <AutoPushSubscribe />

      {/* Support Chatbot */}
      <SupportChatbot />
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MobileMenuProvider>
      <DashboardContent>{children}</DashboardContent>
    </MobileMenuProvider>
  );
}

