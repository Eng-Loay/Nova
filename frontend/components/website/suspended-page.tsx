'use client';

import { Clock, AlertTriangle, RefreshCw } from 'lucide-react';

interface SuspendedPageProps {
  companyName?: string;
  companyLogo?: string;
  status: 'trial_expired' | 'subscription_expired' | 'inactive';
  primaryColor?: string;
  secondaryColor?: string;
}

export function SuspendedPage({
  companyName,
  companyLogo,
  status,
  primaryColor = '#F59E0B',
  secondaryColor = '#EF4444'
}: SuspendedPageProps) {
  const getStatusInfo = () => {
    switch (status) {
      case 'trial_expired':
        return {
          titleAr: 'انتهت الفترة التجريبية',
          titleEn: 'Trial Period Ended',
          messageAr: 'انتهت الفترة التجريبية لهذا المتجر. يرجى التواصل مع صاحب المتجر.',
          messageEn: 'The trial period for this store has ended. Please contact the store owner.',
          icon: Clock
        };
      case 'subscription_expired':
        return {
          titleAr: 'انتهى الاشتراك',
          titleEn: 'Subscription Expired',
          messageAr: 'انتهى اشتراك هذا المتجر. يرجى التواصل مع صاحب المتجر.',
          messageEn: 'This store\'s subscription has expired. Please contact the store owner.',
          icon: AlertTriangle
        };
      default:
        return {
          titleAr: 'مغلق مؤقتاً',
          titleEn: 'Temporarily Closed',
          messageAr: 'هذا الموقع غير متاح حالياً. نعمل على إعادة تفعيله قريباً.',
          messageEn: 'This website is temporarily unavailable. We are working on reactivating it soon.',
          icon: Clock
        };
    }
  };

  const statusInfo = getStatusInfo();
  const Icon = statusInfo.icon;

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  const logoUrl = companyLogo ? (companyLogo.startsWith('http') ? companyLogo : `${API_URL}${companyLogo}`) : null;

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4"
      dir="rtl"
      style={{
        background: `linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)`
      }}
    >
      {/* Decorative Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div 
          className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ backgroundColor: primaryColor }}
        />
        <div 
          className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ backgroundColor: secondaryColor }}
        />
        <div className="absolute inset-0 bg-grid-white/[0.02]" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 md:p-12 max-w-lg w-full text-center shadow-2xl">
        {/* Logo */}
        {logoUrl && (
          <div className="mb-6">
            <div 
              className="w-20 h-20 mx-auto rounded-2xl overflow-hidden border-2 bg-slate-800"
              style={{ borderColor: `${primaryColor}50` }}
            >
              <img
                src={logoUrl}
                alt={companyName || 'Store'}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        )}

        {/* Icon */}
        <div 
          className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6"
          style={{ backgroundColor: `${primaryColor}20` }}
        >
          <Icon className="h-10 w-10" style={{ color: primaryColor }} />
        </div>

        {/* Store Name */}
        {companyName && (
          <h1 className="text-2xl font-bold text-white mb-3 font-cairo">
            {companyName}
          </h1>
        )}

        {/* Status Title */}
        <h2 
          className="text-xl font-semibold mb-4 font-cairo"
          style={{ color: primaryColor }}
        >
          {statusInfo.titleAr}
        </h2>

        {/* Message */}
        <p className="text-gray-400 font-cairo mb-6 leading-relaxed">
          {statusInfo.messageAr}
        </p>

        {/* English Message */}
        <p className="text-gray-500 text-sm font-cairo mb-8" dir="ltr">
          {statusInfo.messageEn}
        </p>

        {/* Refresh Button */}
        <button
          onClick={() => window.location.reload()}
          className="flex items-center justify-center gap-2 mx-auto px-6 py-3 rounded-xl transition-all font-cairo text-white"
          style={{ 
            background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
            boxShadow: `0 10px 30px ${primaryColor}40`
          }}
        >
          <RefreshCw className="h-4 w-4" />
          تحديث الصفحة
        </button>

        {/* Divider */}
        <div className="mt-8 pt-6 border-t border-slate-800">
          <p className="text-gray-500 text-sm font-cairo">
            مدعوم بواسطة{' '}
            <span className="font-semibold" style={{ color: primaryColor }}>
              Anmka
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

export default SuspendedPage;




