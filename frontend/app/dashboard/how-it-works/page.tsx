'use client';

import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguageStore } from '@/stores/language.store';
import { t, getDirection } from '@/lib/i18n';
import {
  LayoutDashboard,
  MessageSquare,
  Facebook,
  BookOpen,
  Package,
  ShoppingCart,
  Brain,
  CheckCircle,
  ArrowRight,
  Smartphone,
  Settings,
  Zap,
  Share2,
} from 'lucide-react';

export default function HowItWorksPage() {
  const { language } = useLanguageStore();

  const sections = [
    {
      icon: LayoutDashboard,
      color: 'blue',
      title: t('howItWorks.dashboard', language),
      description: t('howItWorks.dashboardDesc', language),
      steps: language === 'ar' ? [
        'عرض إحصائيات المحادثات والرسائل',
        'متابعة أداء البوت في الوقت الحقيقي',
        'الوصول السريع لجميع الأقسام',
        'مراقبة القنوات المتصلة',
      ] : [
        'View conversation and message statistics',
        'Monitor bot performance in real-time',
        'Quick access to all sections',
        'Monitor connected channels',
      ],
    },
    {
      icon: MessageSquare,
      color: 'green',
      title: t('howItWorks.whatsapp', language),
      description: t('howItWorks.whatsappDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى صفحة القنوات',
        '2. انقر على "ربط واتساب"',
        '3. امسح رمز QR بتطبيق واتساب',
        '4. روبوتك جاهز للرد تلقائياً!',
      ] : [
        '1. Go to Channels page',
        '2. Click "Connect WhatsApp"',
        '3. Scan QR code with WhatsApp app',
        '4. Your bot is ready to respond!',
      ],
    },
    {
      icon: Facebook,
      color: 'blue',
      title: t('howItWorks.facebook', language),
      description: t('howItWorks.facebookDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى صفحة القنوات',
        '2. انقر على "ربط فيسبوك"',
        '3. سجل الدخول بحساب فيسبوك',
        '4. اختر صفحتك وفوّض التطبيق',
      ] : [
        '1. Go to Channels page',
        '2. Click "Connect Facebook"',
        '3. Login with Facebook account',
        '4. Select your page and authorize',
      ],
    },
    {
      icon: BookOpen,
      color: 'yellow',
      title: t('howItWorks.knowledgeBase', language),
      description: t('howItWorks.knowledgeBaseDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى قاعدة المعرفة',
        '2. أضف سجلات بأسئلة وأجوبة',
        '3. نظّم المحتوى حسب التصنيفات',
        '4. البوت سيستخدم هذه المعلومات للإجابة',
      ] : [
        '1. Go to Knowledge Base',
        '2. Add entries with Q&A content',
        '3. Organize content by categories',
        '4. Bot will use this to answer questions',
      ],
    },
    {
      icon: Package,
      color: 'orange',
      title: t('howItWorks.products', language),
      description: t('howItWorks.productsDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى صفحة المنتجات',
        '2. أضف المنتجات يدوياً أو استيرادها',
        '3. أضف الأسعار والأوصاف والصور',
        '4. البوت سيوصي بالمنتجات للعملاء',
      ] : [
        '1. Go to Products page',
        '2. Add products manually or import',
        '3. Add prices, descriptions, images',
        '4. Bot will recommend to customers',
      ],
    },
    {
      icon: ShoppingCart,
      color: 'purple',
      title: t('howItWorks.woocommerce', language),
      description: t('howItWorks.woocommerceDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى إعدادات المتجر',
        '2. أدخل رابط متجر WooCommerce',
        '3. أضف مفتاح وسر المستهلك',
        '4. انقر على مزامنة المنتجات',
      ] : [
        '1. Go to Store Settings',
        '2. Enter WooCommerce store URL',
        '3. Add Consumer Key and Secret',
        '4. Click Sync Products',
      ],
    },
    {
      icon: Brain,
      color: 'pink',
      title: t('howItWorks.aiConfig', language),
      description: t('howItWorks.aiConfigDesc', language),
      steps: language === 'ar' ? [
        '1. اذهب إلى إعدادات الذكاء الاصطناعي',
        '2. أضف مفتاح OpenAI API',
        '3. خصص موجه النظام (System Prompt)',
        '4. اضبط درجة الحرارة والإعدادات',
      ] : [
        '1. Go to AI Settings',
        '2. Add your OpenAI API key',
        '3. Customize the system prompt',
        '4. Adjust temperature and settings',
      ],
    },
  ];

  const getColorClasses = (color: string) => {
    const colors: Record<string, { bg: string; icon: string; border: string }> = {
      blue: { bg: 'bg-blue-500/20', icon: 'text-blue-400', border: 'border-blue-500/30' },
      green: { bg: 'bg-green-500/20', icon: 'text-green-400', border: 'border-green-500/30' },
      yellow: { bg: 'bg-yellow-500/20', icon: 'text-yellow-400', border: 'border-yellow-500/30' },
      orange: { bg: 'bg-orange-500/20', icon: 'text-orange-400', border: 'border-orange-500/30' },
      purple: { bg: 'bg-purple-500/20', icon: 'text-purple-400', border: 'border-purple-500/30' },
      pink: { bg: 'bg-pink-500/20', icon: 'text-pink-400', border: 'border-pink-500/30' },
    };
    return colors[color] || colors.blue;
  };

  return (
    <div className="min-h-screen" dir={getDirection(language)}>
      <Header
        title={t('howItWorks.title', language)}
        description={t('howItWorks.subtitle', language)}
      />

      <div className="p-6 space-y-8">
        {/* Introduction */}
        <Card className="bg-gradient-to-br from-blue-600/20 to-purple-600/20 border-blue-500/30">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-blue-500/20">
                <Zap className="h-8 w-8 text-blue-400" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white mb-2">
                  {language === 'ar' ? 'مرحباً بك في أنمكا!' : 'Welcome to Anmka!'}
                </h2>
                <p className="text-gray-300">
                  {language === 'ar'
                    ? 'هذا الدليل سيساعدك على فهم كيفية استخدام جميع ميزات المنصة لبناء روبوت دردشة ذكي لعملك.'
                    : 'This guide will help you understand how to use all platform features to build an intelligent chatbot for your business.'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Start */}
        <div className="grid md:grid-cols-3 gap-4">
          <Card className="bg-slate-900/50 border-slate-800 hover:border-blue-500/50 transition-colors">
            <CardContent className="pt-6 text-center">
              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-blue-400">1</span>
              </div>
              <h3 className="font-semibold text-white mb-2">
                {language === 'ar' ? 'أضف قاعدة المعرفة' : 'Add Knowledge Base'}
              </h3>
              <p className="text-sm text-gray-400">
                {language === 'ar'
                  ? 'درّب البوت بمعلومات عن عملك'
                  : 'Train the bot with your business info'}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800 hover:border-green-500/50 transition-colors">
            <CardContent className="pt-6 text-center">
              <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-green-400">2</span>
              </div>
              <h3 className="font-semibold text-white mb-2">
                {language === 'ar' ? 'اربط القنوات' : 'Connect Channels'}
              </h3>
              <p className="text-sm text-gray-400">
                {language === 'ar'
                  ? 'اربط واتساب أو فيسبوك'
                  : 'Connect WhatsApp or Facebook'}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-slate-900/50 border-slate-800 hover:border-purple-500/50 transition-colors">
            <CardContent className="pt-6 text-center">
              <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center mx-auto mb-3">
                <span className="text-xl font-bold text-purple-400">3</span>
              </div>
              <h3 className="font-semibold text-white mb-2">
                {language === 'ar' ? 'ابدأ الاستقبال' : 'Start Receiving'}
              </h3>
              <p className="text-sm text-gray-400">
                {language === 'ar'
                  ? 'البوت جاهز للرد على العملاء'
                  : 'Bot is ready to respond'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Detailed Sections */}
        <div className="grid md:grid-cols-2 gap-6">
          {sections.map((section, index) => {
            const colors = getColorClasses(section.color);
            return (
              <Card key={index} className={`bg-slate-900/50 border-slate-800 hover:${colors.border} transition-colors`}>
                <CardHeader>
                  <div className="flex items-center gap-3">
                    <div className={`p-3 rounded-xl ${colors.bg}`}>
                      <section.icon className={`h-6 w-6 ${colors.icon}`} />
                    </div>
                    <div>
                      <CardTitle className="text-white">{section.title}</CardTitle>
                      <CardDescription>{section.description}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-3">
                    {section.steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="flex items-start gap-3">
                        <CheckCircle className={`h-5 w-5 ${colors.icon} mt-0.5 flex-shrink-0`} />
                        <span className="text-gray-300">{step}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Tips Section */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-blue-400" />
              {language === 'ar' ? 'نصائح مهمة' : 'Important Tips'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-green-500/20">
                    <Smartphone className="h-4 w-4 text-green-400" />
                  </div>
                  <div>
                    <h4 className="font-medium text-white mb-1">
                      {language === 'ar' ? 'واتساب' : 'WhatsApp'}
                    </h4>
                    <p className="text-sm text-gray-400">
                      {language === 'ar'
                        ? 'تأكد من بقاء هاتفك متصلاً بالإنترنت للحفاظ على الاتصال.'
                        : 'Keep your phone connected to internet to maintain connection.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-yellow-500/20">
                    <BookOpen className="h-4 w-4 text-yellow-400" />
                  </div>
                  <div>
                    <h4 className="font-medium text-white mb-1">
                      {language === 'ar' ? 'قاعدة المعرفة' : 'Knowledge Base'}
                    </h4>
                    <p className="text-sm text-gray-400">
                      {language === 'ar'
                        ? 'كلما أضفت معلومات أكثر، كان البوت أذكى في الإجابة.'
                        : 'The more info you add, the smarter the bot responds.'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-purple-500/20">
                    <Share2 className="h-4 w-4 text-purple-400" />
                  </div>
                  <div>
                    <h4 className="font-medium text-white mb-1">
                      {language === 'ar' ? 'القنوات المتعددة' : 'Multiple Channels'}
                    </h4>
                    <p className="text-sm text-gray-400">
                      {language === 'ar'
                        ? 'يمكنك ربط واتساب وفيسبوك معاً في نفس الوقت.'
                        : 'You can connect WhatsApp and Facebook at the same time.'}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-pink-500/20">
                    <Brain className="h-4 w-4 text-pink-400" />
                  </div>
                  <div>
                    <h4 className="font-medium text-white mb-1">
                      {language === 'ar' ? 'إعدادات الذكاء الاصطناعي' : 'AI Settings'}
                    </h4>
                    <p className="text-sm text-gray-400">
                      {language === 'ar'
                        ? 'خصص System Prompt لتحديد شخصية وأسلوب البوت.'
                        : 'Customize System Prompt to define bot personality and style.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Support Section */}
        <Card className="bg-gradient-to-r from-blue-600/20 to-cyan-600/20 border-blue-500/30">
          <CardContent className="py-8 text-center">
            <h3 className="text-xl font-bold text-white mb-2">
              {language === 'ar' ? 'هل تحتاج مساعدة؟' : 'Need Help?'}
            </h3>
            <p className="text-gray-300 mb-4">
              {language === 'ar'
                ? 'فريق الدعم متاح لمساعدتك في أي وقت.'
                : 'Our support team is available to help you anytime.'}
            </p>
            <div className="flex items-center justify-center gap-4 text-sm text-gray-400">
              <span>📧 support@anmka.com</span>
              <span>•</span>
              <span>💬 {language === 'ar' ? 'الدردشة المباشرة' : 'Live Chat'}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}








