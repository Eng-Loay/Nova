'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LanguageToggle } from '@/components/language-toggle';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { 
  ShoppingCart,
  Zap, 
  Shield, 
  Globe,
  ArrowRight,
  CheckCircle,
  Clock,
  MessageCircle,
  Smartphone,
  Sparkles,
  Users,
  TrendingUp,
  Headphones,
  Store,
  Rocket,
  Gift,
  Timer
} from 'lucide-react';

export default function ECommercePage() {
  const { language } = useLanguageStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Content focused on creating a store for free for a limited period and in a minute
  const storeContent = {
    heroTitle: language === 'ar' ? 'أنشئ متجرك الإلكتروني' : 'Create Your Online Store',
    heroSubtitle: language === 'ar' ? 'مجاناً لفترة محدودة • في دقيقة واحدة' : 'Free for Limited Time • In One Minute',
    heroDesc: language === 'ar' 
      ? 'أنشئ متجرك الإلكتروني الاحترافي في دقيقة واحدة فقط! مجاناً لفترة محدودة. بدون خبرة تقنية، بدون تعقيدات. متجرك جاهز للبيع فوراً! 🚀'
      : 'Create your professional online store in just one minute! Free for a limited time. No technical skills needed, no complications. Your store is ready to sell immediately! 🚀',
    features: [
      {
        icon: Timer,
        title: language === 'ar' ? 'في دقيقة واحدة' : 'In One Minute',
        description: language === 'ar' 
          ? 'أنشئ متجرك الإلكتروني الكامل في دقيقة واحدة فقط! بدون تعقيدات أو انتظار. كل شيء جاهز فوراً.'
          : 'Create your complete online store in just one minute! No complications or waiting. Everything is ready immediately.',
        titleEn: 'In One Minute',
        descriptionEn: 'Create your complete online store in just one minute! No complications or waiting.'
      },
      {
        icon: Gift,
        title: language === 'ar' ? 'مجاناً لفترة محدودة' : 'Free for Limited Time',
        description: language === 'ar' 
          ? 'استفد من العرض الخاص! أنشئ متجرك مجاناً الآن قبل انتهاء العرض. لا تفوت الفرصة!'
          : 'Take advantage of the special offer! Create your store for free now before the offer ends. Don\'t miss out!',
        titleEn: 'Free for Limited Time',
        descriptionEn: 'Take advantage of the special offer! Create your store for free now before the offer ends.'
      },
      {
        icon: Store,
        title: language === 'ar' ? 'متجر احترافي كامل' : 'Complete Professional Store',
        description: language === 'ar' 
          ? 'متجر إلكتروني احترافي بكل المميزات: عرض المنتجات، استقبال الطلبات، إدارة المخزون، وأكثر!'
          : 'Professional online store with all features: product display, order management, inventory control, and more!',
        titleEn: 'Complete Professional Store',
        descriptionEn: 'Professional online store with all features: product display, order management, inventory control.'
      },
      {
        icon: Smartphone,
        title: language === 'ar' ? 'متوافق مع الجوال' : 'Mobile Responsive',
        description: language === 'ar' 
          ? 'متجرك يعمل بشكل مثالي على جميع الأجهزة - الموبايل، التابلت، والكمبيوتر. تجربة سلسة في كل مكان!'
          : 'Your store works perfectly on all devices - mobile, tablet, and desktop. Smooth experience everywhere!',
        titleEn: 'Mobile Responsive',
        descriptionEn: 'Your store works perfectly on all devices - mobile, tablet, and desktop.'
      },
      {
        icon: Zap,
        title: language === 'ar' ? 'بدون خبرة تقنية' : 'No Technical Skills Needed',
        description: language === 'ar' 
          ? 'لا تحتاج أي خبرة تقنية! واجهة بسيطة وسهلة. أنشئ متجرك وابدأ البيع في دقائق.'
          : 'No technical skills needed! Simple and easy interface. Create your store and start selling in minutes.',
        titleEn: 'No Technical Skills Needed',
        descriptionEn: 'No technical skills needed! Simple and easy interface. Create your store and start selling.'
      },
      {
        icon: Shield,
        title: language === 'ar' ? 'آمن ومضمون' : 'Secure & Reliable',
        description: language === 'ar' 
          ? 'متجرك آمن تماماً مع حماية كاملة للبيانات والمدفوعات. عملاؤك في أيدٍ أمينة!'
          : 'Your store is completely secure with full data and payment protection. Your customers are in safe hands!',
        titleEn: 'Secure & Reliable',
        descriptionEn: 'Your store is completely secure with full data and payment protection.'
      }
    ],
    benefits: [
      { icon: Gift, text: language === 'ar' ? 'مجاناً لفترة محدودة' : 'Free for Limited Time' },
      { icon: Timer, text: language === 'ar' ? 'في دقيقة واحدة فقط' : 'In Just One Minute' },
      { icon: Store, text: language === 'ar' ? 'متجر احترافي كامل' : 'Complete Professional Store' },
      { icon: Rocket, text: language === 'ar' ? 'جاهز للبيع فوراً' : 'Ready to Sell Immediately' }
    ],
    ctaTitle: language === 'ar' ? 'أنشئ متجرك الإلكتروني الآن مجاناً!' : 'Create Your Online Store Now for Free!',
    ctaDesc: language === 'ar' 
      ? 'عرض محدود - أنشئ متجرك الإلكتروني مجاناً في دقيقة واحدة. لا تفوت الفرصة!' 
      : 'Limited Offer - Create your online store for free in one minute. Don\'t miss out!',
    createButton: language === 'ar' ? 'أنشئ متجرك الآن' : 'Create Store Now',
    learnMoreButton: language === 'ar' ? 'اعرف أكتر' : 'Learn More',
    footerText: language === 'ar' ? '© 2024 أنمكا. جميع الحقوق محفوظة.' : '© 2024 Anmka. All rights reserved.'
  };

  if (!mounted) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Navigation */}
      <nav className="border-b border-white/10 backdrop-blur-lg sticky top-0 z-50">
        <div className="container mx-auto px-4 py-3 md:py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image 
              src="/logo.png" 
              alt="Anmka Logo" 
              width={32}
              height={32}
              className="rounded-lg md:w-10 md:h-10"
            />
            <span className="text-lg md:text-xl font-bold text-white">{t('app.name', language)}</span>
          </Link>
          <div className="flex items-center gap-2 md:gap-4">
            <LanguageToggle className="text-white hover:text-blue-400" />
            <Link href="/auth/login">
              <Button variant="ghost" size="sm" className="text-white hover:text-blue-400 hidden sm:flex">
                {t('auth.signIn', language)}
              </Button>
            </Link>
            <Link href="/auth/register/store">
              <Button size="sm" className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-sm px-3 md:px-4">
                {storeContent.createButton}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-12 md:py-24 text-center relative overflow-hidden">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 rounded-full px-4 md:px-6 py-2 md:py-3 mb-6 md:mb-8">
            <Gift className="h-4 w-4 md:h-5 md:w-5 text-teal-400 animate-pulse" />
            <span className="text-sm md:text-base text-emerald-300 font-medium">
              {language === 'ar' ? '🎁 عرض محدود - مجاناً لفترة محدودة' : '🎁 Limited Offer - Free for Limited Time'}
            </span>
          </div>
          
          <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-white mb-4 md:mb-6 leading-tight px-2">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400">
              {storeContent.heroTitle}
            </span>
            <br />
            <span className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl text-gray-300">
              {storeContent.heroSubtitle}
            </span>
          </h1>
          
          <p className="text-lg md:text-xl text-gray-400 mb-8 md:mb-12 max-w-3xl mx-auto px-4 leading-relaxed">
            {storeContent.heroDesc}
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 px-4 mb-12">
            <Link href="/auth/register/store" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-lg md:text-xl px-8 md:px-12 py-6 md:py-8 rounded-2xl shadow-lg shadow-emerald-500/25">
                {storeContent.createButton}
                <ArrowRight className={`${language === 'ar' ? 'mr-2 rotate-180' : 'ml-2'} h-5 w-5 md:h-6 md:w-6`} />
              </Button>
            </Link>
            <Link href="#features" className="w-full sm:w-auto">
              <Button size="lg" variant="outline" className="w-full sm:w-auto border-white/20 text-white hover:bg-white/10 text-lg px-8 py-6 rounded-2xl">
                {storeContent.learnMoreButton}
              </Button>
            </Link>
          </div>

          {/* Trust badges */}
          <div className="flex flex-wrap items-center justify-center gap-6 text-gray-400 text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-400" />
              <span>{language === 'ar' ? 'مجاناً لفترة محدودة' : 'Free for Limited Time'}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-400" />
              <span>{language === 'ar' ? 'في دقيقة واحدة' : 'In One Minute'}</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-400" />
              <span>{language === 'ar' ? 'بدون بطاقة ائتمان' : 'No Credit Card Required'}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Bar */}
      <section className="bg-gradient-to-r from-emerald-600/20 via-teal-600/20 to-cyan-600/20 border-y border-white/10 py-8">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
            {storeContent.benefits.map((benefit, index) => (
              <div key={index} className="flex items-center gap-3 justify-center">
                <benefit.icon className="h-6 w-6 text-teal-400 flex-shrink-0" />
                <span className="text-white text-sm md:text-base">{benefit.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="container mx-auto px-4 py-16 md:py-28">
        <div className="text-center mb-12 md:mb-20">
          <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 px-4 py-1 mb-4">
            {language === 'ar' ? '✨ المميزات' : '✨ Features'}
          </Badge>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4 md:mb-6 px-4">
            {language === 'ar' ? 'ليه متجر أنمكا؟' : 'Why Anmka Store?'}
          </h2>
          <p className="text-gray-400 text-lg md:text-xl max-w-3xl mx-auto px-4">
            {language === 'ar' 
              ? 'أنشئ متجرك الإلكتروني الاحترافي في دقيقة واحدة فقط! مجاناً لفترة محدودة. بدون خبرة تقنية، بدون تعقيدات.'
              : 'Create your professional online store in just one minute! Free for a limited time. No technical skills needed, no complications.'}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {storeContent.features.map((feature, index) => (
            <div
              key={index}
              className="group bg-white/5 backdrop-blur-lg border border-white/10 rounded-3xl p-8 hover:bg-white/10 hover:border-emerald-500/30 transition-all duration-500 hover:scale-[1.02]"
            >
              <div className="h-14 w-14 bg-gradient-to-br from-emerald-500/30 to-teal-500/30 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300">
                <feature.icon className="h-7 w-7 text-teal-400" />
              </div>
              <h3 className="text-xl md:text-2xl font-bold text-white mb-3">
                {language === 'ar' ? feature.title : feature.titleEn}
              </h3>
              <p className="text-gray-400 leading-relaxed">
                {language === 'ar' ? feature.description : feature.descriptionEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="container mx-auto px-4 py-16 md:py-24">
        <div className="text-center mb-12 md:mb-16">
          <Badge className="bg-teal-500/20 text-teal-400 border-teal-500/30 px-4 py-1 mb-4">
            {language === 'ar' ? '🎯 إزاي بيشتغل' : '🎯 How It Works'}
          </Badge>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4 px-4">
            {language === 'ar' ? '3 خطوات بسيطة!' : '3 Simple Steps!'}
          </h2>
        </div>

        <div className="max-w-5xl mx-auto">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: '1',
                title: language === 'ar' ? 'سجّل حسابك' : 'Create Account',
                desc: language === 'ar' ? 'سجّل حسابك في ثواني - اسمك وإيميلك ورقم الموبايل' : 'Register your account in seconds - name, email, and phone',
                icon: Users
              },
              {
                step: '2',
                title: language === 'ar' ? 'أنشئ متجرك' : 'Create Your Store',
                desc: language === 'ar' ? 'أدخل بيانات متجرك - الاسم والوصف. في دقيقة واحدة متجرك جاهز!' : 'Enter your store details - name and description. In one minute your store is ready!',
                icon: Store
              },
              {
                step: '3',
                title: language === 'ar' ? 'ابدأ البيع' : 'Start Selling',
                desc: language === 'ar' ? 'ضيف منتجاتك وابدأ البيع فوراً! متجرك جاهز ومتاح للعملاء.' : 'Add your products and start selling immediately! Your store is ready and available to customers.',
                icon: ShoppingCart
              }
            ].map((item, index) => (
              <div key={index} className="relative">
                <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-white/10 rounded-3xl p-8 text-center hover:border-emerald-500/30 transition-all duration-300">
                  <div className="h-16 w-16 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-2xl flex items-center justify-center mx-auto mb-6 text-2xl font-bold text-white">
                    {item.step}
                  </div>
                  <h3 className="text-xl font-bold text-white mb-3">{item.title}</h3>
                  <p className="text-gray-400">{item.desc}</p>
                </div>
                {index < 2 && (
                  <div className="hidden md:block absolute top-1/2 -right-4 transform -translate-y-1/2">
                    <ArrowRight className={`h-8 w-8 text-emerald-500/50 ${language === 'ar' ? 'rotate-180' : ''}`} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials/Social Proof */}
      <section className="container mx-auto px-4 py-16 md:py-24">
        <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-white/10 rounded-3xl p-8 md:p-12">
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
              {language === 'ar' ? '💬 رأي عملاءنا' : '💬 What Our Customers Say'}
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                name: language === 'ar' ? 'فاطمة أحمد' : 'Fatima Ahmed',
                role: language === 'ar' ? 'صاحبة متجر إلكتروني' : 'Online Store Owner',
                text: language === 'ar' 
                  ? 'أنشأت متجري في دقيقة واحدة! ما توقعت يكون بهذه السهولة. المبيعات بدأت من أول يوم!'
                  : 'I created my store in one minute! I didn\'t expect it to be this easy. Sales started from day one!'
              },
              {
                name: language === 'ar' ? 'محمد خالد' : 'Mohamed Khaled',
                role: language === 'ar' ? 'صاحب متجر ملابس' : 'Clothing Store Owner',
                text: language === 'ar'
                  ? 'المميز إنه مجاني لفترة محدودة! استفدت من العرض وأنشأت متجري. كل شيء احترافي!'
                  : 'The best part is it\'s free for a limited time! I took advantage of the offer and created my store. Everything is professional!'
              },
              {
                name: language === 'ar' ? 'سارة محمود' : 'Sara Mahmoud',
                role: language === 'ar' ? 'صاحبة متجر إكسسوارات' : 'Accessories Store Owner',
                text: language === 'ar'
                  ? 'بدون أي خبرة تقنية أنشأت متجري الكامل. الواجهة سهلة والنتيجة احترافية!'
                  : 'Without any technical experience, I created my complete store. The interface is easy and the result is professional!'
              }
            ].map((testimonial, index) => (
              <div key={index} className="bg-white/5 border border-white/10 rounded-2xl p-6">
                <p className="text-gray-300 mb-4">"{testimonial.text}"</p>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center text-white font-bold">
                    {testimonial.name.charAt(0)}
                  </div>
                  <div>
                    <p className="text-white font-medium">{testimonial.name}</p>
                    <p className="text-gray-500 text-sm">{testimonial.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-12 md:py-24">
        <div className="relative overflow-hidden bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 rounded-3xl p-8 md:p-16 text-center">
          {/* Background decoration */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-24 -right-24 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
            <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-white/10 rounded-full blur-2xl" />
          </div>

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 bg-white/20 rounded-full px-4 py-2 mb-6">
              <Gift className="h-4 w-4 text-white" />
              <span className="text-white text-sm">
                {language === 'ar' ? 'عرض محدود' : 'Limited Offer'}
              </span>
            </div>

            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4 md:mb-6">
              {storeContent.ctaTitle}
            </h2>
            <p className="text-white/90 text-lg md:text-xl mb-8 max-w-2xl mx-auto">
              {storeContent.ctaDesc}
            </p>
            <Link href="/auth/register/store">
              <Button size="lg" className="bg-white text-emerald-600 hover:bg-gray-100 text-lg md:text-xl px-10 md:px-14 py-6 md:py-8 rounded-2xl shadow-xl">
                {storeContent.createButton}
                <ArrowRight className={`${language === 'ar' ? 'mr-3 rotate-180' : 'ml-3'} h-5 w-5 md:h-6 md:w-6`} />
              </Button>
            </Link>

            <p className="mt-6 text-white/70 text-sm">
              {language === 'ar' ? '🎁 مجاناً لفترة محدودة - في دقيقة واحدة - بدون بطاقة ائتمان' : '🎁 Free for Limited Time - In One Minute - No Credit Card Required'}
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 md:py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2">
              <Image 
                src="/logo.png" 
                alt="Anmka Logo" 
                width={32}
                height={32}
                className="rounded-lg"
              />
              <span className="text-lg font-bold text-white">{t('app.name', language)}</span>
            </Link>
            <p className="text-gray-500 text-sm">{storeContent.footerText}</p>
            <div className="flex items-center gap-4">
              <Link href="/auth/login" className="text-gray-400 hover:text-white text-sm">
                {t('auth.signIn', language)}
              </Link>
              <Link href="/auth/register/store" className="text-gray-400 hover:text-white text-sm">
                {language === 'ar' ? 'إنشاء متجر' : 'Create Store'}
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

