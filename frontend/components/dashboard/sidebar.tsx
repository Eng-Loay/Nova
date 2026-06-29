'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  MessageSquare,
  Share2,
  Package,
  Settings,
  MessageCircle,
  Brain,
  LogOut,
  Store,
  HelpCircle,
  Users,
  Building2,
  ShoppingCart,
  CreditCard,
  Crown,
  BarChart3,
  Zap,
  Star,
  Layers,
  Volume2,
  Truck,
  Bell,
  FileText,
  Server,
  Globe,
  PenTool,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Grid3X3,
  Sparkles,
  ExternalLink,
  Phone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { authApi, subscriptionApi } from '@/lib/api';
import api from '@/lib/api';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { t } from '@/lib/i18n';
import { useMobileMenu } from '@/components/dashboard/mobile-menu-context';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { language } = useLanguageStore();
  const { setIsOpen } = useMobileMenu();

  // Check if user is Super Admin or SALES
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isSalesRole = user?.role === 'SALES';

  // Fetch subscription status
  const { data: subscriptionData } = useQuery({
    queryKey: ['sidebar-subscription'],
    queryFn: async () => {
      const response = await subscriptionApi.getCurrent();
      return response.data.data;
    },
    enabled: !!user && user.role !== 'SUPER_ADMIN',
    staleTime: 60000, // 1 minute
  });

  // Fetch company data to check businessType
  const { data: companyFullData } = useQuery({
    queryKey: ['company-data', user?.companyId],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await api.get(`/companies/current`);
      return response.data.data;
    },
    enabled: !!user && !!user.companyId && user.role !== 'SUPER_ADMIN',
    staleTime: 300000, // 5 minutes
  });

  // Fetch company external API settings
  const { data: companyData } = useQuery({
    queryKey: ['company-external-api'],
    queryFn: async () => {
      if (!user?.companyId) return null;
      const response = await api.get(`/companies/${user.companyId}/external-api`);
      return response.data.data;
    },
    enabled: !!user && !!user.companyId && user.role !== 'SUPER_ADMIN',
    staleTime: 300000, // 5 minutes
  });

  const hideSubscriptions = companyData?.hideSubscriptions || false;

  const getPlanBadge = () => {
    if (!subscriptionData) return null;
    const plan = subscriptionData.plan;
    
    if (plan === 'TRIAL' || plan === 'FREE') {
      return { 
        label: language === 'ar' ? 'مجاني' : 'Free', 
        color: 'bg-green-500/20 text-green-400 border-green-500/30',
        icon: Zap
      };
    } else if (plan === 'BASIC') {
      return { 
        label: language === 'ar' ? 'أساسي' : 'Basic', 
        color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
        icon: Zap
      };
    } else if (plan === 'PRO') {
      return { 
        label: language === 'ar' ? 'احترافي' : 'Pro', 
        color: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
        icon: Star
      };
    } else if (plan === 'ENTERPRISE') {
      return { 
        label: language === 'ar' ? 'مؤسسي' : 'Enterprise', 
        color: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
        icon: Crown
      };
    }
    return null;
  };

  const planBadge = getPlanBadge();

  // Flomers: Panel shows e-store only (no AI features) (no AI features)
  const getNavigation = () => {
    if (isSalesRole) {
      return [
        { name: t('nav.overview', language), href: '/dashboard/overview', icon: LayoutDashboard },
        { name: language === 'ar' ? 'العملاء المحتملين' : 'Leads', href: '/dashboard/leads', icon: Users },
        { name: language === 'ar' ? 'أرقام واتساب' : 'WhatsApp Numbers', href: '/dashboard/whatsapp-leads', icon: Phone, isNew: true },
        { name: t('nav.orders', language), href: '/dashboard/orders', icon: ShoppingCart },
      ];
    }
    
    // Store + voice navigation
    return [
      { name: t('nav.overview', language), href: '/dashboard/overview', icon: LayoutDashboard },
      { name: language === 'ar' ? 'قاعدة المعرفة' : 'Knowledge Base', href: '/dashboard/knowledge-base', icon: Brain },
      { name: language === 'ar' ? 'التصنيفات' : 'Categories', href: '/dashboard/categories', icon: Grid3X3 },
      { name: language === 'ar' ? 'المنتجات' : 'Products', href: '/dashboard/products', icon: Package },
      { name: t('nav.orders', language), href: '/dashboard/orders', icon: ShoppingCart },
      { name: t('nav.channels', language), href: '/dashboard/channels', icon: Share2 },
      { name: t('nav.settings', language), href: '/dashboard/settings', icon: Settings },
      ...(hideSubscriptions ? [] : [{ name: t('nav.subscriptions', language), href: '/dashboard/subscriptions', icon: CreditCard }]),
      { name: language === 'ar' ? 'المساعد الصوتي' : 'AI Voice Call', href: '/ai-call', icon: Phone, isNew: true },
    ];
  };

  const navigation = getNavigation();

  const adminNavigation = [
    { name: t('nav.users', language), href: '/dashboard/admin/users', icon: Users },
    { name: language === 'ar' ? 'مستخدمي المتاجر' : 'Store Users', href: '/dashboard/admin/store-users', icon: Store },
    { name: t('nav.companies', language), href: '/dashboard/admin/companies', icon: Building2 },
    { name: t('nav.subscriptions', language), href: '/dashboard/admin/subscriptions', icon: Crown },
    { name: language === 'ar' ? 'إدارة الباقات' : 'Plan Management', href: '/dashboard/admin/subscriptions/plans', icon: Layers },
    { name: language === 'ar' ? 'باقات المتاجر' : 'Store Plans', href: '/dashboard/admin/subscriptions/store-plans', icon: Store },
    { name: language === 'ar' ? 'المتاجر' : 'Stores', href: '/dashboard/admin/stores', icon: Store, isNew: true },
    { name: language === 'ar' ? 'إعدادات Paymob' : 'Paymob Settings', href: '/dashboard/admin/paymob-settings', icon: CreditCard },
    { name: t('nav.reports', language), href: '/dashboard/admin/reports', icon: BarChart3 },
    { name: language === 'ar' ? 'الإشعارات' : 'Notifications', href: '/dashboard/admin/notifications', icon: Bell },
    { name: language === 'ar' ? 'حالة الخادم' : 'Server Status', href: '/dashboard/admin/server-status', icon: Server },
  ];

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      logout();
      router.push('/auth/login');
    }
  };

  const handleNavigation = (href: string) => {
    setIsOpen(false);
  };

  const isMenuItemActive = (href: string) => {
    return pathname === href || pathname?.startsWith(href + '/');
  };

  const renderNavItem = (item: { 
    name: string; 
    href: string; 
    icon: any; 
    comingSoon?: boolean; 
    isNew?: boolean;
  }, isSubItem = false, colorClass = '') => {
    const isActive = isMenuItemActive(item.href);
    const Icon = item.icon;

    if (item.comingSoon) {
      return (
        <div
          key={item.name}
          className={cn(
            'flex items-center gap-2.5 lg:gap-3 px-3 py-2 lg:py-2.5 rounded-lg text-sm font-medium cursor-not-allowed opacity-50 blur-[2px]',
            isSubItem ? 'mr-4 lg:mr-6' : '',
            'text-gray-500 pointer-events-none'
          )}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <Icon className="h-4 w-4 lg:h-5 lg:w-5 flex-shrink-0" />
          <span className="truncate flex-1">{item.name}</span>
          <Badge className="bg-slate-700/50 text-gray-400 border-slate-600 text-[9px] px-1.5">
            {language === 'ar' ? 'قريباً' : 'Soon'}
          </Badge>
        </div>
      );
    }

    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={() => handleNavigation(item.href)}
        className={cn(
          'flex items-center gap-2.5 lg:gap-3 px-3 py-2 lg:py-2.5 rounded-lg text-sm font-medium transition-colors active:scale-[0.98]',
          isSubItem ? (language === 'ar' ? 'mr-4 lg:mr-6' : 'ml-4 lg:ml-6') : '',
          isActive
            ? colorClass || 'bg-blue-600 text-white'
            : 'text-gray-400 hover:text-white hover:bg-slate-800 active:bg-slate-700'
        )}
      >
        <Icon className="h-4 w-4 lg:h-5 lg:w-5 flex-shrink-0" />
        <span className="truncate flex-1">{item.name}</span>
        {item.isNew && (
          <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[9px] px-1.5">
            {language === 'ar' ? 'جديد' : 'New'}
          </Badge>
        )}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col bg-slate-900 border-r border-slate-800 overflow-hidden safe-area-top safe-area-bottom" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Logo */}
      <div className="flex items-center justify-between px-4 lg:px-6 py-4 lg:py-5 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Image 
            src="/logo.png" 
            alt="Flomers Logo" 
            width={28} 
            height={28}
            className="rounded-lg lg:w-8 lg:h-8"
          />
          <span className="text-lg lg:text-xl font-bold text-white">{t('app.name', language)}</span>
        </div>
        <div className="flex items-center gap-2">
          {planBadge && !hideSubscriptions && (
            <Link href="/dashboard/subscriptions">
              <Badge className={`${planBadge.color} border text-[10px] lg:text-xs cursor-pointer hover:opacity-80 transition-opacity`}>
                <planBadge.icon className="h-2.5 w-2.5 lg:h-3 lg:w-3 mr-1" />
                {planBadge.label}
              </Badge>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsOpen(false)}
            className="lg:hidden text-gray-400 hover:text-white hover:bg-slate-800 h-8 w-8"
          >
            <LogOut className="h-4 w-4 rotate-180" />
          </Button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 lg:px-3 py-3 lg:py-4 space-y-0.5 lg:space-y-1 overflow-y-auto hide-scrollbar">
        {navigation.map((item) => renderNavItem(item))}

        {/* Super Admin Section */}
        {isSuperAdmin && (
          <>
            <div className="pt-4 pb-2">
              <p className="px-3 text-[10px] lg:text-xs font-semibold text-gray-500 uppercase tracking-wider">
                {t('nav.superAdmin', language)}
              </p>
            </div>
            {adminNavigation.map((item) => renderNavItem(item, false, 'bg-purple-600 text-white'))}
          </>
        )}
      </nav>

      {/* User Profile */}
      <div className="border-t border-slate-800 p-3 lg:p-4">
        <div className="flex items-center gap-2 lg:gap-3 mb-2 lg:mb-3">
          <Avatar className="h-10 w-10 lg:h-12 lg:w-12 flex-shrink-0">
            <AvatarImage 
              src={user?.avatar ? (user.avatar.startsWith('/') ? `${API_URL}${user.avatar}` : user.avatar) : undefined} 
            />
            <AvatarFallback className="bg-blue-600 text-white text-sm lg:text-base">
              {user?.name ? getInitials(user.name) : 'U'}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-xs lg:text-sm font-medium text-white truncate">{user?.name}</p>
            <p className="text-[10px] lg:text-xs text-gray-400 truncate">{user?.email}</p>
            {user?.phone && (
              <p className="text-[10px] lg:text-xs text-gray-500 truncate">{user.phone}</p>
            )}
          </div>
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start text-gray-400 hover:text-white hover:bg-slate-800 active:bg-slate-700 h-10 text-sm"
          onClick={handleLogout}
        >
          <LogOut className={`h-4 w-4 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
          {t('nav.signOut', language)}
        </Button>
      </div>
    </div>
  );
}
