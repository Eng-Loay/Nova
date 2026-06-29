'use client';

import { useState, useEffect } from 'react';
import { usePWAInstall } from '@/hooks/use-pwa-install';
import { usePushNotifications } from '@/hooks/use-push-notifications';
import { useLanguageStore } from '@/stores/language.store';
import { Button } from '@/components/ui/button';
import { 
  Download, 
  X, 
  Bell, 
  Smartphone, 
  Share, 
  Plus,
  CheckCircle,
  Sparkles
} from 'lucide-react';

export function PWAInstallPrompt() {
  const { language } = useLanguageStore();
  const { 
    isInstallable, 
    isInstalled, 
    isIOS, 
    isAndroid, 
    isStandalone,
    promptInstall,
    canPrompt,
    isChrome,
    isSafari
  } = usePWAInstall();
  const { 
    isSupported: pushSupported, 
    isSubscribed, 
    subscribe, 
    isLoading: pushLoading 
  } = usePushNotifications();

  const [showPrompt, setShowPrompt] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showChromeGuide, setShowChromeGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [notificationEnabled, setNotificationEnabled] = useState(false);

  // Check if prompt was dismissed recently
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const dismissedTime = localStorage.getItem('pwa-prompt-dismissed');
    if (dismissedTime) {
      const hoursSinceDismissed = (Date.now() - parseInt(dismissedTime)) / (1000 * 60 * 60);
      if (hoursSinceDismissed < 24) {
        setDismissed(true);
      }
    }

    // Show prompt after a delay if not installed and not dismissed
    const timer = setTimeout(() => {
      if (!isStandalone && !dismissed) {
        setShowPrompt(true);
      }
    }, 3000);

    return () => clearTimeout(timer);
  }, [isStandalone, dismissed]);

  // Handle dismiss
  const handleDismiss = () => {
    setShowPrompt(false);
    setDismissed(true);
    localStorage.setItem('pwa-prompt-dismissed', Date.now().toString());
  };

  // Handle install click
  const handleInstall = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }

    if (canPrompt) {
      const result = await promptInstall();
      if (result.outcome === 'accepted') {
        setShowPrompt(false);
      }
    } else {
      // Show manual installation guide for Chrome/other browsers
      setShowChromeGuide(true);
    }
  };

  // Handle enable notifications
  const handleEnableNotifications = async () => {
    const success = await subscribe();
    if (success) {
      setNotificationEnabled(true);
    }
  };

  // Don't show if already installed or dismissed
  if (isStandalone || !showPrompt || dismissed) {
    return null;
  }

  const content = {
    ar: {
      title: '📱 ثبّت التطبيق',
      subtitle: 'احصل على تجربة أفضل',
      description: 'ثبّت أنمكا على جهازك للوصول السريع واستلام الإشعارات',
      installButton: 'تثبيت التطبيق',
      notificationButton: 'تفعيل الإشعارات',
      notificationEnabled: 'تم تفعيل الإشعارات ✓',
      later: 'لاحقاً',
      benefits: [
        'وصول سريع من الشاشة الرئيسية',
        'إشعارات فورية للطلبات الجديدة',
        'يعمل بدون إنترنت',
      ],
      iosTitle: 'كيفية التثبيت على iPhone',
      iosSteps: [
        'اضغط على زر المشاركة',
        'اختر "إضافة إلى الشاشة الرئيسية"',
        'اضغط "إضافة"',
      ],
      gotIt: 'فهمت',
    },
    en: {
      title: '📱 Install App',
      subtitle: 'Get a better experience',
      description: 'Install Anmka on your device for quick access and notifications',
      installButton: 'Install App',
      notificationButton: 'Enable Notifications',
      notificationEnabled: 'Notifications Enabled ✓',
      later: 'Later',
      benefits: [
        'Quick access from home screen',
        'Instant notifications for new orders',
        'Works offline',
      ],
      iosTitle: 'How to Install on iPhone',
      iosSteps: [
        'Tap the Share button',
        'Select "Add to Home Screen"',
        'Tap "Add"',
      ],
      gotIt: 'Got it',
    },
  };

  const t = content[language as keyof typeof content] || content.ar;

  // iOS Installation Guide Modal
  if (showIOSGuide) {
    return (
      <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div 
          className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-white/10 animate-in slide-in-from-bottom duration-300"
          dir={language === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-white">{t.iosTitle}</h3>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 transition-all"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 mb-6">
            {t.iosSteps.map((step, index) => (
              <div key={index} className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold shrink-0">
                  {index + 1}
                </div>
                <div className="flex items-center gap-2">
                  {index === 0 && <Share className="h-5 w-5 text-blue-400" />}
                  {index === 1 && <Plus className="h-5 w-5 text-cyan-400" />}
                  {index === 2 && <CheckCircle className="h-5 w-5 text-green-400" />}
                  <span className="text-gray-300">{step}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-6">
            <div className="flex items-center gap-2 text-blue-400 text-sm">
              <Smartphone className="h-4 w-4" />
              <span>Safari فقط على متصفح</span>
            </div>
          </div>

          <Button
            onClick={() => setShowIOSGuide(false)}
            className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white py-6 rounded-xl text-lg"
          >
            {t.gotIt}
          </Button>
        </div>
      </div>
    );
  }

  // Chrome/Desktop Installation Guide Modal
  if (showChromeGuide) {
    const chromeSteps = language === 'ar' 
      ? [
          'اضغط على أيقونة القائمة (⋮) في أعلى يمين المتصفح',
          'اختر "تثبيت تطبيق..." أو "إضافة إلى الشاشة الرئيسية"',
          'اضغط "تثبيت" في النافذة المنبثقة',
        ]
      : [
          'Click the menu icon (⋮) in the top right of your browser',
          'Select "Install app..." or "Add to Home Screen"',
          'Click "Install" in the popup',
        ];

    return (
      <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
        <div 
          className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-white/10 animate-in slide-in-from-bottom duration-300"
          dir={language === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-white">
              {language === 'ar' ? 'كيفية تثبيت التطبيق' : 'How to Install'}
            </h3>
            <button
              onClick={() => setShowChromeGuide(false)}
              className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 transition-all"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 mb-6">
            {chromeSteps.map((step, index) => (
              <div key={index} className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold shrink-0">
                  {index + 1}
                </div>
                <div className="flex items-center gap-2">
                  {index === 0 && <span className="text-xl">⋮</span>}
                  {index === 1 && <Plus className="h-5 w-5 text-cyan-400" />}
                  {index === 2 && <CheckCircle className="h-5 w-5 text-green-400" />}
                  <span className="text-gray-300 text-sm">{step}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-6">
            <div className="flex items-center gap-2 text-blue-400 text-sm">
              <Download className="h-4 w-4" />
              <span>{language === 'ar' ? 'يعمل على Chrome, Edge, Safari' : 'Works on Chrome, Edge, Safari'}</span>
            </div>
          </div>

          <Button
            onClick={() => setShowChromeGuide(false)}
            className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white py-6 rounded-xl text-lg"
          >
            {t.gotIt}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div 
        className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-white/10 animate-in slide-in-from-bottom duration-300"
        dir={language === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Sparkles className="h-7 w-7 text-white" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">{t.title}</h3>
              <p className="text-gray-400 text-sm">{t.subtitle}</p>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 transition-all"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Description */}
        <p className="text-gray-400 mb-5">{t.description}</p>

        {/* Benefits */}
        <div className="space-y-3 mb-6">
          {t.benefits.map((benefit, index) => (
            <div key={index} className="flex items-center gap-3">
              <CheckCircle className="h-5 w-5 text-green-400 shrink-0" />
              <span className="text-gray-300 text-sm">{benefit}</span>
            </div>
          ))}
        </div>

        {/* Install Button */}
        <Button
          onClick={handleInstall}
          className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white py-6 rounded-xl text-lg mb-3 shadow-lg shadow-blue-500/25"
        >
          <Download className={`h-5 w-5 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
          {t.installButton}
        </Button>

        {/* Notification Button */}
        {pushSupported && !isSubscribed && !notificationEnabled && (
          <Button
            onClick={handleEnableNotifications}
            disabled={pushLoading}
            variant="outline"
            className="w-full border-white/20 text-white hover:bg-white/10 py-6 rounded-xl text-lg mb-3"
          >
            <Bell className={`h-5 w-5 ${language === 'ar' ? 'ml-2' : 'mr-2'}`} />
            {pushLoading ? '...' : t.notificationButton}
          </Button>
        )}

        {/* Notification Enabled */}
        {(isSubscribed || notificationEnabled) && (
          <div className="flex items-center justify-center gap-2 text-green-400 py-3">
            <CheckCircle className="h-5 w-5" />
            <span>{t.notificationEnabled}</span>
          </div>
        )}

        {/* Later Button */}
        <button
          onClick={handleDismiss}
          className="w-full text-gray-500 hover:text-gray-300 py-2 text-sm transition-colors"
        >
          {t.later}
        </button>
      </div>
    </div>
  );
}

// Mini floating button for quick install
export function PWAInstallButton() {
  const { language } = useLanguageStore();
  const { isStandalone, canPrompt, promptInstall, isIOS } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Don't show if already installed
  if (isStandalone) return null;

  // Don't show if can't install (not on supported browser)
  if (!canPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (isIOS) {
      setShowGuide(true);
      return;
    }
    await promptInstall();
  };

  return (
    <>
      <button
        onClick={handleClick}
        className="fixed bottom-20 right-4 z-50 h-14 w-14 bg-gradient-to-r from-blue-600 to-cyan-600 rounded-full shadow-lg shadow-blue-500/30 flex items-center justify-center text-white hover:scale-110 transition-transform animate-bounce"
        title={language === 'ar' ? 'تثبيت التطبيق' : 'Install App'}
      >
        <Download className="h-6 w-6" />
      </button>

      {/* iOS Guide Modal */}
      {showGuide && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-slate-900 rounded-2xl p-6 max-w-sm w-full border border-white/10">
            <h3 className="text-lg font-bold text-white mb-4 text-center">
              {language === 'ar' ? 'تثبيت على iPhone' : 'Install on iPhone'}
            </h3>
            <div className="space-y-3 mb-4">
              <div className="flex items-center gap-3 text-gray-300">
                <Share className="h-5 w-5 text-blue-400" />
                <span>{language === 'ar' ? 'اضغط المشاركة' : 'Tap Share'}</span>
              </div>
              <div className="flex items-center gap-3 text-gray-300">
                <Plus className="h-5 w-5 text-cyan-400" />
                <span>{language === 'ar' ? 'إضافة للشاشة الرئيسية' : 'Add to Home Screen'}</span>
              </div>
            </div>
            <Button
              onClick={() => setShowGuide(false)}
              className="w-full bg-blue-600 hover:bg-blue-500"
            >
              {language === 'ar' ? 'فهمت' : 'Got it'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

