'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useLanguageStore } from '@/stores/language.store';
import { useSetupCheck } from '@/hooks/use-setup-check';
import {
  Loader2,
  Settings,
  BookOpen,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';

interface SetupBlockerProps {
  children: React.ReactNode;
  requireKnowledgeBase?: boolean;
}

export function SetupBlocker({ children, requireKnowledgeBase = true }: SetupBlockerProps) {
  const router = useRouter();
  const { language } = useLanguageStore();
  const { isAIConfigured, hasKnowledgeBase, isFullySetup, isLoading } = useSetupCheck();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
        <div className="text-center">
          <Loader2 className="h-12 w-12 text-blue-400 animate-spin mx-auto mb-4" />
          <p className="text-gray-400">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</p>
        </div>
      </div>
    );
  }

  // If AI is not configured, show setup required message
  if (!isAIConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="bg-slate-900 border border-slate-700 rounded-3xl p-8 max-w-lg w-full text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-500/20 flex items-center justify-center">
            <Settings className="h-10 w-10 text-amber-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">
            {language === 'ar' ? 'يجب إعداد البوت أولاً' : 'Bot Setup Required'}
          </h2>
          <p className="text-gray-400 mb-6">
            {language === 'ar' 
              ? 'قبل استخدام هذه الميزة، يجب عليك إكمال إعدادات البوت الذكي. هذا سيساعد البوت على فهم نشاطك التجاري والرد على العملاء بشكل صحيح.'
              : 'Before using this feature, you must complete the AI bot settings. This will help the bot understand your business and respond to customers correctly.'}
          </p>
          
          <div className="bg-slate-800/50 rounded-xl p-4 mb-6">
            <h3 className="text-sm font-semibold text-white mb-3">
              {language === 'ar' ? 'الخطوات المطلوبة:' : 'Required Steps:'}
            </h3>
            <div className="space-y-2 text-sm text-gray-400">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">1</div>
                <span>{language === 'ar' ? 'اختر اسم البوت' : 'Choose bot name'}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">2</div>
                <span>{language === 'ar' ? 'حدد نوع نشاطك' : 'Select business type'}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">3</div>
                <span>{language === 'ar' ? 'اختر تخصص النشاط' : 'Choose business category'}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs">4</div>
                <span>{language === 'ar' ? 'حدد هدف البوت' : 'Set bot goal'}</span>
              </div>
            </div>
          </div>

          <Button
            onClick={() => router.push('/dashboard/ai-settings')}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 py-6 rounded-xl text-lg"
          >
            <Settings className="h-5 w-5 ml-2" />
            {language === 'ar' ? 'الذهاب لإعدادات البوت' : 'Go to Bot Settings'}
            {language === 'ar' ? <ArrowLeft className="h-5 w-5 mr-2" /> : <ArrowRight className="h-5 w-5 ml-2" />}
          </Button>
        </div>
      </div>
    );
  }

  // If knowledge base is required but missing
  if (requireKnowledgeBase && !hasKnowledgeBase) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-4" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <div className="bg-slate-900 border border-slate-700 rounded-3xl p-8 max-w-lg w-full text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-amber-500/20 flex items-center justify-center">
            <BookOpen className="h-10 w-10 text-amber-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3">
            {language === 'ar' ? 'قاعدة المعرفة فارغة' : 'Knowledge Base Empty'}
          </h2>
          <p className="text-gray-400 mb-6">
            {language === 'ar' 
              ? 'البوت محتاج معلومات عشان يقدر يرد على العملاء. أضف معلومات عن منتجاتك أو خدماتك أو الأسئلة الشائعة.'
              : 'The bot needs information to respond to customers. Add information about your products, services, or FAQs.'}
          </p>
          
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 mb-6">
            <h3 className="text-sm font-semibold text-blue-400 mb-2">
              {language === 'ar' ? '💡 نصيحة:' : '💡 Tip:'}
            </h3>
            <p className="text-sm text-blue-300">
              {language === 'ar' 
                ? 'أضف معلومات عن: منتجاتك، أسعارك، طرق الدفع، سياسة الشحن، ساعات العمل، وأي أسئلة شائعة.'
                : 'Add info about: your products, prices, payment methods, shipping policy, business hours, and common questions.'}
            </p>
          </div>

          <Button
            onClick={() => router.push('/dashboard/knowledge-base')}
            className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 py-6 rounded-xl text-lg"
          >
            <BookOpen className="h-5 w-5 ml-2" />
            {language === 'ar' ? 'الذهاب لقاعدة المعرفة' : 'Go to Knowledge Base'}
            {language === 'ar' ? <ArrowLeft className="h-5 w-5 mr-2" /> : <ArrowRight className="h-5 w-5 ml-2" />}
          </Button>
        </div>
      </div>
    );
  }

  // All checks passed, render children
  return <>{children}</>;
}






