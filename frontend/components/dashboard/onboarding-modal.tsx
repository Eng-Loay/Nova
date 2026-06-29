'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/stores/language.store';
import { 
  MessageCircle, 
  Smartphone, 
  ArrowRight, 
  CheckCircle,
  BookOpen,
  Brain,
  X,
  ArrowLeft
} from 'lucide-react';

interface OnboardingModalProps {
  currentStep: 'ai-settings' | 'knowledge-base' | 'choose-action';
  onComplete?: () => void;
  onSkip?: () => void;
}

export function OnboardingModal({ currentStep, onComplete, onSkip }: OnboardingModalProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useLanguageStore();
  const [isOpen, setIsOpen] = useState(false);
  const [choice, setChoice] = useState<'whatsapp' | 'preview' | null>(null);

  const isOnboarding = searchParams?.get('onboarding') === 'true';

  useEffect(() => {
    // Only show modal if in onboarding mode
    if (isOnboarding && currentStep === 'choose-action') {
      setIsOpen(true);
    }
  }, [isOnboarding, currentStep]);

  const handleContinueToKnowledgeBase = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    localStorage.setItem('onboarding_step', '2');
    // Use window.location for immediate navigation
    window.location.href = '/dashboard/knowledge-base?onboarding=true';
  };

  const handleSkipToKnowledgeBase = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    localStorage.setItem('onboarding_step', '2');
    onSkip?.();
    // Use window.location for immediate navigation
    window.location.href = '/dashboard/knowledge-base?onboarding=true';
  };

  const handleChooseWhatsApp = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setChoice('whatsapp');
    localStorage.removeItem('onboarding_step');
    // Use window.location for immediate navigation
    window.location.href = '/dashboard/channels';
  };

  const handleChoosePreview = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setChoice('preview');
    localStorage.removeItem('onboarding_step');
    // Use window.location for immediate navigation
    window.location.href = '/dashboard/preview-chat';
  };

  const handleSkipAll = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsOpen(false);
    localStorage.removeItem('onboarding_step');
    // Use window.location for immediate navigation
    window.location.href = '/dashboard/overview';
  };

  if (!isOnboarding) return null;

  // Step 1: AI Settings completed - show continue to knowledge base
  if (currentStep === 'ai-settings') {
    return (
      <div className="fixed bottom-0 left-0 right-0 md:bottom-6 md:left-auto md:right-6 md:w-96 z-50 animate-in slide-in-from-bottom-4">
        <div className="bg-gradient-to-r from-emerald-600 to-blue-600 rounded-t-2xl md:rounded-2xl p-1 m-0 md:m-0">
          <div className="bg-slate-900 rounded-t-2xl md:rounded-xl p-4 md:p-6">
            <div className="flex items-start gap-3 md:gap-4">
              <div className="p-2 md:p-3 bg-emerald-500/20 rounded-xl flex-shrink-0">
                <CheckCircle className="h-5 w-5 md:h-6 md:w-6 text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-bold text-base md:text-lg">
                  {language === 'ar' ? 'أحسنت! 🎉' : 'Great job! 🎉'}
                </h3>
                <p className="text-gray-400 text-xs md:text-sm mt-1">
                  {language === 'ar'
                    ? 'الآن أضف معلومات عن منتجاتك أو خدماتك'
                    : 'Now add info about your products or services'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 mt-3 md:mt-4">
                  <Button
                    onClick={handleContinueToKnowledgeBase}
                    className="bg-emerald-600 hover:bg-emerald-500 flex-1 text-sm md:text-base py-2 md:py-2"
                    size="sm"
                  >
                    <BookOpen className="h-4 w-4 ml-1 md:mr-2" />
                    {language === 'ar' ? 'إضافة معلومات' : 'Add Info'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={handleSkipToKnowledgeBase}
                    className="text-gray-400 text-xs md:text-sm py-2"
                    size="sm"
                  >
                    {language === 'ar' ? 'تخطي' : 'Skip'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Step 2: Knowledge Base - show continue or skip
  if (currentStep === 'knowledge-base') {
    return (
      <div className="fixed bottom-0 left-0 right-0 md:bottom-6 md:left-auto md:right-6 md:w-96 z-50 animate-in slide-in-from-bottom-4">
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-t-2xl md:rounded-2xl p-1 m-0 md:m-0">
          <div className="bg-slate-900 rounded-t-2xl md:rounded-xl p-4 md:p-6">
            <div className="flex items-start gap-3 md:gap-4">
              <div className="p-2 md:p-3 bg-blue-500/20 rounded-xl flex-shrink-0">
                <Brain className="h-5 w-5 md:h-6 md:w-6 text-blue-400" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-bold text-base md:text-lg">
                  {language === 'ar' ? 'ممتاز! 🚀' : 'Excellent! 🚀'}
                </h3>
                <p className="text-gray-400 text-xs md:text-sm mt-1">
                  {language === 'ar'
                    ? 'اختر: ربط واتساب أو تجربة البوت'
                    : 'Choose: Connect WhatsApp or Test bot'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 mt-3 md:mt-4">
                  <Button
                    onClick={handleChooseWhatsApp}
                    className="bg-green-600 hover:bg-green-500 flex-1 text-sm md:text-base py-2"
                    size="sm"
                  >
                    <Smartphone className="h-4 w-4 ml-1 md:mr-2" />
                    {language === 'ar' ? 'واتساب' : 'WhatsApp'}
                  </Button>
                  <Button
                    onClick={handleChoosePreview}
                    className="bg-blue-600 hover:bg-blue-500 flex-1 text-sm md:text-base py-2"
                    size="sm"
                  >
                    <MessageCircle className="h-4 w-4 ml-1 md:mr-2" />
                    {language === 'ar' ? 'تجربة' : 'Test'}
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  onClick={handleSkipAll}
                  className="w-full mt-2 text-gray-400 text-xs md:text-sm py-1"
                  size="sm"
                >
                  {language === 'ar' ? 'تخطي للوحة التحكم' : 'Skip to Dashboard'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Choose action modal (full screen on mobile, centered on desktop)
  if (currentStep === 'choose-action' && isOpen) {
    return (
      <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm p-0 md:p-4">
        <div className="bg-slate-900 rounded-t-3xl md:rounded-3xl p-6 md:p-8 max-w-lg w-full border-t md:border border-slate-700 relative animate-in slide-in-from-bottom-4 md:zoom-in-95 max-h-[90vh] overflow-y-auto">
          <button
            onClick={handleSkipAll}
            className="absolute top-4 right-4 text-gray-400 hover:text-white p-2 z-10"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="text-center mb-6 md:mb-8">
            <div className="w-16 h-16 md:w-20 md:h-20 bg-gradient-to-r from-emerald-500 to-blue-500 rounded-full flex items-center justify-center mx-auto mb-3 md:mb-4">
              <CheckCircle className="h-8 w-8 md:h-10 md:w-10 text-white" />
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-white mb-2">
              {language === 'ar' ? 'تهانينا! 🎉' : 'Congratulations! 🎉'}
            </h2>
            <p className="text-gray-400 text-sm md:text-base px-2">
              {language === 'ar'
                ? 'البوت جاهز! ماذا تريد أن تفعل الآن؟'
                : 'Bot is ready! What would you like to do now?'}
            </p>
          </div>

          <div className="space-y-3 md:space-y-4">
            <button
              onClick={handleChooseWhatsApp}
              className={`w-full p-4 md:p-6 rounded-xl md:rounded-2xl border-2 transition-all flex items-center gap-3 md:gap-4 ${
                choice === 'whatsapp'
                  ? 'border-green-500 bg-green-500/10'
                  : 'border-slate-700 bg-slate-800 hover:border-green-500/50 active:scale-[0.98]'
              }`}
            >
              <div className="p-2 md:p-3 bg-green-500/20 rounded-xl flex-shrink-0">
                <Smartphone className="h-6 w-6 md:h-8 md:w-8 text-green-400" />
              </div>
              <div className="text-right flex-1 min-w-0">
                <h3 className="text-base md:text-lg font-bold text-white">
                  {language === 'ar' ? 'ربط واتساب' : 'Connect WhatsApp'}
                </h3>
                <p className="text-xs md:text-sm text-gray-400 mt-0.5">
                  {language === 'ar'
                    ? 'ابدأ استقبال الرسائل الآن'
                    : 'Start receiving messages now'}
                </p>
              </div>
              {choice === 'whatsapp' && (
                <CheckCircle className="h-5 w-5 md:h-6 md:w-6 text-green-400 flex-shrink-0" />
              )}
            </button>

            <button
              onClick={handleChoosePreview}
              className={`w-full p-4 md:p-6 rounded-xl md:rounded-2xl border-2 transition-all flex items-center gap-3 md:gap-4 ${
                choice === 'preview'
                  ? 'border-blue-500 bg-blue-500/10'
                  : 'border-slate-700 bg-slate-800 hover:border-blue-500/50 active:scale-[0.98]'
              }`}
            >
              <div className="p-2 md:p-3 bg-blue-500/20 rounded-xl flex-shrink-0">
                <MessageCircle className="h-6 w-6 md:h-8 md:w-8 text-blue-400" />
              </div>
              <div className="text-right flex-1 min-w-0">
                <h3 className="text-base md:text-lg font-bold text-white">
                  {language === 'ar' ? 'تجربة البوت' : 'Test Bot'}
                </h3>
                <p className="text-xs md:text-sm text-gray-400 mt-0.5">
                  {language === 'ar'
                    ? 'جرب البوت قبل الربط'
                    : 'Test bot before connecting'}
                </p>
              </div>
              {choice === 'preview' && (
                <CheckCircle className="h-5 w-5 md:h-6 md:w-6 text-blue-400 flex-shrink-0" />
              )}
            </button>
          </div>

          <button
            onClick={handleSkipAll}
            className="w-full mt-4 md:mt-6 text-center text-gray-500 hover:text-gray-300 text-xs md:text-sm py-2"
          >
            {language === 'ar' ? 'تخطي للوحة التحكم' : 'Skip to Dashboard'}
          </button>
        </div>
      </div>
    );
  }

  return null;
}












