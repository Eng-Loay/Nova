'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { LanguageToggle } from '@/components/language-toggle';
import { NovaLogo } from '@/components/nova-logo';
import { NOVA_FACEBOOK_URL } from '@/lib/nova-brand';
import { useLanguageStore } from '@/stores/language.store';
import { t } from '@/lib/i18n';
import { ttqClickButton } from '@/components/tiktok-pixel';
import {
  ArrowRight,
  Mic,
  BookOpen,
  Package,
  ShoppingBag,
  LayoutDashboard,
  Headphones,
  Sparkles,
  Zap,
  Clock,
  Shield,
  Star,
  Play,
  ChevronRight,
  UtensilsCrossed,
  Store,
  Stethoscope,
  MessageSquare,
  Facebook,
  PhoneOff,
  Repeat,
  Moon,
} from 'lucide-react';
import {
  Reveal,
  FloatingStars,
  VoiceWaveBars,
  HeroChatDemo,
  MicPulse,
} from '@/components/landing/landing-motion';

const pageStyles = `
  @keyframes fadeInUp {
    from { opacity: 0; transform: translateY(32px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes fadeInDown {
    from { opacity: 0; transform: translateY(-24px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes navSlide {
    from { opacity: 0; transform: translateY(-100%); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes float {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    33% { transform: translateY(-14px) rotate(1deg); }
    66% { transform: translateY(-6px) rotate(-1deg); }
  }
  @keyframes float-slow {
    0%, 100% { transform: translateY(0) scale(1); }
    50% { transform: translateY(-20px) scale(1.03); }
  }
  @keyframes pulse-ring {
    0%, 100% { transform: scale(0.92); opacity: 0.7; }
    50% { transform: scale(1.08); opacity: 1; }
  }
  @keyframes gradient-x {
    0%, 100% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
  }
  @keyframes glow {
    0%, 100% { box-shadow: 0 0 24px rgba(99, 102, 241, 0.35); }
    50% { box-shadow: 0 0 52px rgba(99, 102, 241, 0.6), 0 0 80px rgba(139, 92, 246, 0.25); }
  }
  @keyframes blob {
    0%, 100% { border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%; transform: translate(0, 0); }
    33% { border-radius: 40% 60% 55% 45% / 50% 40% 60% 50%; transform: translate(20px, -30px); }
    66% { border-radius: 50% 60% 30% 60% / 30% 60% 70% 40%; transform: translate(-15px, 20px); }
  }
  @keyframes shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  @keyframes star-twinkle {
    0%, 100% { opacity: 0.15; transform: scale(1); }
    50% { opacity: 0.9; transform: scale(1.6); }
  }
  @keyframes voice-bar {
    0%, 100% { height: 6px; opacity: 0.45; }
    50% { height: 18px; opacity: 1; }
  }
  @keyframes typing-dot {
    0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
    30% { transform: translateY(-5px); opacity: 1; }
  }
  @keyframes mic-ring {
    0% { transform: scale(1); opacity: 0.6; }
    100% { transform: scale(2.2); opacity: 0; }
  }
  @keyframes step-line-grow {
    from { transform: scaleX(0); }
    to { transform: scaleX(1); }
  }
  @keyframes icon-bounce {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-4px); }
  }
  @keyframes testimonial-in {
    from { opacity: 0; transform: translateY(16px) scale(0.98); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes orbit {
    from { transform: rotate(0deg) translateX(120px) rotate(0deg); }
    to { transform: rotate(360deg) translateX(120px) rotate(-360deg); }
  }
  @keyframes scroll-hint {
    0%, 100% { transform: translateY(0); opacity: 0.4; }
    50% { transform: translateY(8px); opacity: 0.9; }
  }

  .animate-fade-in-up { opacity: 0; animation: fadeInUp 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .animate-fade-in-down { opacity: 0; animation: fadeInDown 0.85s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .animate-nav { animation: navSlide 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .animate-float { animation: float 7s ease-in-out infinite; }
  .animate-float-slow { animation: float-slow 9s ease-in-out infinite; }
  .animate-pulse-ring { animation: pulse-ring 2.5s ease-in-out infinite; }
  .animate-gradient-x { background-size: 200% 200%; animation: gradient-x 5s ease infinite; }
  .animate-glow { animation: glow 3s ease-in-out infinite; }
  .animate-blob { animation: blob 14s ease-in-out infinite; }
  .animate-shimmer {
    background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.08) 50%, transparent 100%);
    background-size: 200% 100%;
    animation: shimmer 3s linear infinite;
  }
  .landing-star { animation: star-twinkle ease-in-out infinite; }
  .voice-wave-bar { height: 6px; animation: voice-bar 1.1s ease-in-out infinite; }
  .typing-dot { animation: typing-dot 1.2s ease-in-out infinite; }
  .mic-pulse-ring { animation: mic-ring 2s ease-out infinite; }
  .mic-pulse-ring-delay { animation-delay: 1s; }
  .step-line {
    background: linear-gradient(90deg, transparent, rgba(99,102,241,0.5), rgba(139,92,246,0.5), transparent);
    transform-origin: left center;
    animation: step-line-grow 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    animation-delay: 0.6s;
    transform: scaleX(0);
  }
  [dir="rtl"] .step-line { transform-origin: right center; }
  .testimonial-content { animation: testimonial-in 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .scroll-hint-dot { animation: scroll-hint 2s ease-in-out infinite; }
  .hero-orbit-dot {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 8px;
    height: 8px;
    margin: -4px;
    border-radius: 50%;
    background: rgba(165, 180, 252, 0.7);
    animation: orbit 12s linear infinite;
  }
  .hero-orbit-dot:nth-child(2) { animation-duration: 16s; animation-delay: -4s; width: 6px; height: 6px; margin: -3px; }
  .hero-orbit-dot:nth-child(3) { animation-duration: 20s; animation-delay: -8s; width: 5px; height: 5px; margin: -2.5px; opacity: 0.6; }

  .reveal {
    opacity: 0;
    transition: opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1),
                transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
    transition-delay: var(--reveal-delay, 0ms);
  }
  .reveal-up { transform: translateY(48px); }
  .reveal-down { transform: translateY(-48px); }
  .reveal-left { transform: translateX(-48px); }
  .reveal-right { transform: translateX(48px); }
  .reveal-scale { transform: scale(0.92); }
  .reveal-visible { opacity: 1; transform: translate(0) scale(1); }

  .glass-card {
    background: rgba(255, 255, 255, 0.03);
    backdrop-filter: blur(20px);
    border: 1px solid rgba(255, 255, 255, 0.08);
    transition: background 0.35s ease, border-color 0.35s ease, transform 0.35s ease, box-shadow 0.35s ease;
  }
  .glass-card:hover {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(129, 140, 248, 0.25);
  }
  .gradient-text {
    background: linear-gradient(135deg, #818cf8 0%, #6366f1 45%, #a78bfa 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .feature-card {
    transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.35s ease, box-shadow 0.35s ease;
  }
  .feature-card:hover {
    transform: translateY(-8px) scale(1.02);
    box-shadow: 0 20px 40px rgba(99, 102, 241, 0.12);
  }
  .feature-card:hover .feature-icon-wrap { animation: icon-bounce 0.6s ease; }
  .problem-card:hover { transform: translateY(-4px); box-shadow: 0 12px 32px rgba(239, 68, 68, 0.08); }
  .problem-card { transition: transform 0.35s ease, border-color 0.35s ease, box-shadow 0.35s ease; }
  .use-case-card:hover { transform: translateY(-6px) scale(1.02); }
  .use-case-card { transition: transform 0.4s ease, border-color 0.35s ease; }
  .step-circle {
    transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s ease;
  }
  .step-circle:hover { transform: scale(1.12); box-shadow: 0 0 32px rgba(99, 102, 241, 0.45); }
  .cta-button { position: relative; overflow: hidden; }
  .cta-button::before {
    content: '';
    position: absolute;
    inset: 0;
    left: -100%;
    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
    transition: left 0.45s;
  }
  .cta-button:hover::before { left: 100%; }
  .hero-card {
    animation: float-slow 8s ease-in-out infinite;
  }
  .nav-link-hover { transition: transform 0.25s ease, color 0.25s ease; }
  .nav-link-hover:hover { transform: translateY(-1px); }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
    .reveal { opacity: 1; transform: none; }
  }
`;

function AnimatedCounter({ end, duration = 2000, suffix = '' }: { end: number; duration?: number; suffix?: string }) {
  const [count, setCount] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setIsVisible(true); },
      { threshold: 0.5 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    let startTime: number;
    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      setCount(Math.floor(progress * end));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [isVisible, end, duration]);

  return <span ref={ref}>{count.toLocaleString()}{suffix}</span>;
}

export default function HomePage() {
  const { language } = useLanguageStore();
  const [mounted, setMounted] = useState(false);
  const [activeTestimonial, setActiveTestimonial] = useState(0);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const interval = setInterval(() => setActiveTestimonial((p) => (p + 1) % 3), 5000);
    return () => clearInterval(interval);
  }, []);

  const isAr = language === 'ar';

  const content = {
    heroBadge: isAr ? 'منصة SaaS — ذكاء اصطناعي صوتي' : 'SaaS Platform — AI Voice Assistant',
    heroTitle: isAr ? 'نوفا' : 'Nova',
    heroHighlight: isAr ? 'المساعد الذكي لمطعمك ومحلّك' : 'Smart Assistant for Your Restaurant & Shop',
    heroSubtitle: isAr
      ? 'نوفا منصة سحابية تمنح المطاعم والمحلات مساعداً صوتياً بالذكاء الاصطناعي — يجيب عن أسئلة العملاء، يعرف قائمتك ومنتجاتك، ويستقبل الطلبات بالصوت على مدار الساعة.'
      : 'Nova is a cloud platform that gives restaurants and retail shops an AI voice assistant — answers customer questions, knows your menu and products, and takes orders by voice around the clock.',
    heroCta: isAr ? 'ابدأ مجاناً' : 'Start Free',
    heroCtaSecondary: isAr ? 'جرّب نوفا صوتياً' : 'Try Nova Voice',
    heroStats: [
      { value: 200, suffix: '+', label: isAr ? 'مطعم ومحل' : 'Restaurants & Shops' },
      { value: 15, suffix: 'K+', label: isAr ? 'محادثة صوتية' : 'Voice Conversations' },
      { value: 98, suffix: '%', label: isAr ? 'رضا العملاء' : 'Customer Satisfaction' },
    ],
    trustBadges: [
      { icon: Shield, text: isAr ? 'بياناتك آمنة' : 'Your Data is Secure' },
      { icon: Clock, text: isAr ? 'يعمل ٢٤/٧' : 'Works 24/7' },
      { icon: Mic, text: isAr ? 'عربي طبيعي' : 'Natural Arabic' },
    ],
    problemTitle: isAr ? 'هل فريقك مشغول طول الوقت؟' : 'Is Your Team Always Overwhelmed?',
    problems: [
      { icon: PhoneOff, text: isAr ? 'عملاء ينتظرون إجابات على الأسعار والقائمة' : 'Customers wait for answers about prices and menu' },
      { icon: Repeat, text: isAr ? 'نفس الأسئلة تتكرر طوال اليوم' : 'The same questions repeat all day long' },
      { icon: Clock, text: isAr ? 'طلبات تضيع أو تتأخر خارج أوقات العمل' : 'Orders get lost or delayed outside business hours' },
      { icon: MessageSquare, text: isAr ? 'لا يوجد مساعد دائم يعرف نشاطك بالكامل' : 'No always-on assistant that knows your business' },
    ],
    solutionBadge: isAr ? 'الحل' : 'The Solution',
    solutionTitle: isAr ? 'نوفا — مساعد صوتي يعرف نشاطك' : 'Nova — A Voice Assistant That Knows Your Business',
    solutionDesc: isAr
      ? 'اربط قاعدة المعرفة ومنتجاتك أو قائمتك، ودع نوفا يتحدث مع عملائك بالصوت — يجيب، يقترح، ويسجّل الطلبات من لوحة تحكم واحدة.'
      : 'Connect your knowledge base and product catalog, and let Nova talk to customers by voice — answer, suggest, and record orders from one dashboard.',
    featuresTitle: isAr ? 'كل ما يحتاجه نشاطك في منصة واحدة' : 'Everything Your Business Needs in One Platform',
    featuresSubtitle: isAr ? 'مصمّم للمطاعم والمحلات' : 'Built for restaurants and retail shops',
    features: [
      { icon: Mic, title: isAr ? 'مساعد صوتي ذكي' : 'AI Voice Assistant', desc: isAr ? 'قل «يا نوفا» وابدأ محادثة طبيعية بالعربية' : 'Say "Hey Nova" and start a natural Arabic conversation', color: 'indigo' },
      { icon: BookOpen, title: isAr ? 'قاعدة المعرفة' : 'Knowledge Base', desc: isAr ? 'ساعات العمل، الأسئلة الشائعة، وسياساتك — كلها جاهزة للرد' : 'Hours, FAQs, and policies — ready to answer instantly', color: 'violet' },
      { icon: Package, title: isAr ? 'المنتجات والقائمة' : 'Products & Menu', desc: isAr ? 'ارفع منتجاتك أو أطباقك — نوفا يعرف الأسعار والتوفر' : 'Upload products or dishes — Nova knows prices and availability', color: 'blue' },
      { icon: ShoppingBag, title: isAr ? 'طلبات بالصوت' : 'Voice Orders', desc: isAr ? 'العميل يطلب بالصوت ونوفا يسجّل الطلب في النظام' : 'Customers order by voice and Nova logs it in your system', color: 'cyan' },
      { icon: LayoutDashboard, title: isAr ? 'لوحة تحكم موحّدة' : 'Unified Dashboard', desc: isAr ? 'إدارة المحادثات والطلبات والمنتجات من مكان واحد' : 'Manage conversations, orders, and products in one place', color: 'purple' },
      { icon: Headphones, title: isAr ? 'دعم فني' : 'Technical Support', desc: isAr ? 'فريق جاهز لمساعدتك في الإعداد والتشغيل' : 'Team ready to help you set up and run smoothly', color: 'pink' },
    ],
    howItWorksTitle: isAr ? 'ابدأ في ٣ خطوات' : 'Get Started in 3 Steps',
    howItWorksSteps: [
      { step: '1', title: isAr ? 'أنشئ حساب نشاطك' : 'Create Your Business Account', desc: isAr ? 'سجّل واختر نوع نشاطك في دقائق' : 'Register and pick your business type in minutes' },
      { step: '2', title: isAr ? 'أضف منتجاتك ومعرفتك' : 'Add Products & Knowledge', desc: isAr ? 'ارفع القائمة، المنتجات، والأسئلة الشائعة' : 'Upload menu, products, and FAQs' },
      { step: '3', title: isAr ? 'فعّل نوفا الصوتي' : 'Activate Nova Voice', desc: isAr ? 'قل «يا نوفا» — وابدأ استقبال العملاء' : 'Say "Hey Nova" — and start serving customers' },
    ],
    useCasesTitle: isAr ? 'مناسب لأنواع نشاطات مختلفة' : 'Works for Different Business Types',
    useCases: [
      { icon: UtensilsCrossed, title: isAr ? 'مطاعم ومقاهي' : 'Restaurants & Cafés', desc: isAr ? 'قائمة، طلبات، واستفسارات — بالصوت' : 'Menu, orders, and inquiries — by voice' },
      { icon: Store, title: isAr ? 'محلات تجزئة' : 'Retail Shops', desc: isAr ? 'منتجات، أسعار، وتوفر — فوراً' : 'Products, prices, and stock — instantly' },
      { icon: Stethoscope, title: isAr ? 'عيادات وخدمات' : 'Clinics & Services', desc: isAr ? 'معلومات، مواعيد، وأسئلة متكررة' : 'Info, appointments, and recurring questions' },
    ],
    voiceTitle: isAr ? 'جرّب تجربة نوفا الصوتية' : 'Experience Nova Voice',
    voiceDesc: isAr
      ? 'مساعد صوتي يتحدث مع عملائك بشكل طبيعي — يعرف نشاطك من قاعدة المعرفة والمنتجات المسجّلة.'
      : 'A voice assistant that talks naturally to your customers — powered by your knowledge base and product catalog.',
    voiceCta: isAr ? 'جرّب المساعد الصوتي' : 'Try the Voice Assistant',
    testimonialsTitle: isAr ? 'أصحاب نشاطات راضون' : 'Happy Business Owners',
    testimonials: [
      {
        name: isAr ? 'كريم حسن' : 'Karim Hassan',
        role: isAr ? 'صاحب مطعم برجر' : 'Burger Restaurant Owner',
        text: isAr ? 'نوفا يجيب على أسئلة القائمة ويسجّل الطلبات — وفّر علينا وقت الموظفين في أوقات الذروة.' : 'Nova answers menu questions and logs orders — saved our staff time during rush hours.',
        rating: 5,
      },
      {
        name: isAr ? 'ليلى محمود' : 'Layla Mahmoud',
        role: isAr ? 'صاحبة محل أزياء' : 'Fashion Shop Owner',
        text: isAr ? 'العملاء يسألون عن المقاسات والأسعار بالصوت — نوفا يعرف المخزون ويرد فوراً.' : 'Customers ask about sizes and prices by voice — Nova knows stock and responds instantly.',
        rating: 5,
      },
      {
        name: isAr ? 'د. أحمد سالم' : 'Dr. Ahmed Salem',
        role: isAr ? 'مدير عيادة' : 'Clinic Manager',
        text: isAr ? 'أسئلة المواعيد والخدمات تتكرر يومياً — نوفا يتولى الإجابات بدقة من قاعدة المعرفة.' : 'Appointment and service questions repeat daily — Nova handles them accurately from our knowledge base.',
        rating: 5,
      },
    ],
    ctaTitle: isAr ? 'جاهز تفعّل نوفا لنشاطك؟' : 'Ready to Activate Nova for Your Business?',
    ctaSubtitle: isAr
      ? 'انضم للمطاعم والمحلات التي تستخدم الذكاء الاصطناعي الصوتي لخدمة عملائها.'
      : 'Join restaurants and shops using AI voice to serve their customers.',
    ctaButton: isAr ? 'ابدأ مجاناً' : 'Start Free',
    footerDesc: isAr ? 'المساعد الصوتي الذكي للمطاعم والمحلات' : 'AI voice assistant for restaurants and shops',
    footerCopyright: isAr ? '© 2026 نوفا. جميع الحقوق محفوظة.' : '© 2026 Nova. All rights reserved.',
  };

  const featureColors: Record<string, { bg: string; icon: string }> = {
    indigo: { bg: 'bg-indigo-500/10', icon: 'text-indigo-400' },
    violet: { bg: 'bg-violet-500/10', icon: 'text-violet-400' },
    blue: { bg: 'bg-blue-500/10', icon: 'text-blue-400' },
    cyan: { bg: 'bg-cyan-500/10', icon: 'text-cyan-400' },
    purple: { bg: 'bg-purple-500/10', icon: 'text-purple-400' },
    pink: { bg: 'bg-pink-500/10', icon: 'text-pink-400' },
  };

  if (!mounted) return null;

  return (
    <div className="min-h-screen bg-[#030014] text-white overflow-x-hidden" dir={isAr ? 'rtl' : 'ltr'}>
      <style dangerouslySetInnerHTML={{ __html: pageStyles }} />

      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-0 left-1/4 w-[700px] h-[700px] bg-indigo-600/12 rounded-full blur-[140px] animate-blob" />
        <div className="absolute bottom-0 right-1/4 w-[550px] h-[550px] bg-violet-600/10 rounded-full blur-[140px] animate-blob" style={{ animationDelay: '3s' }} />
        <div className="absolute top-1/3 right-[10%] w-[400px] h-[400px] bg-blue-600/8 rounded-full blur-[120px] animate-blob" style={{ animationDelay: '6s' }} />
        <FloatingStars />
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
      </div>

      {/* Nav */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 backdrop-blur-xl bg-[#030014]/85 animate-nav">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center group">
            <NovaLogo size={44} variant="full" showGlow className="group-hover:scale-[1.02] transition-transform duration-300" />
          </Link>
          <div className="flex items-center gap-3">
            <LanguageToggle className="text-white/80 hover:text-white border-white/10 hover:border-white/20 transition-all" />
            <Link href="/auth/login" className="hidden sm:block">
              <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/5">
                {isAr ? 'تسجيل الدخول' : 'Sign In'}
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white px-6 py-2 rounded-xl shadow-lg shadow-indigo-500/25 cta-button">
                {isAr ? 'ابدأ مجاناً' : 'Start Free'}
                <ChevronRight className={`${isAr ? 'mr-1 rotate-180' : 'ml-1'} h-4 w-4`} />
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative min-h-screen flex items-center pt-20">
        <div className="container mx-auto px-4 py-16">
          <div className="grid lg:grid-cols-2 gap-12 items-center max-w-6xl mx-auto">
            <div className="text-center lg:text-start">
              <div className="animate-fade-in-down">
                <Badge className="mb-6 bg-indigo-500/10 border-indigo-500/20 text-indigo-200 px-5 py-2.5 hover:scale-105 transition-transform duration-300">
                  <Sparkles className={`h-4 w-4 text-indigo-300 animate-pulse ${isAr ? 'ml-2' : 'mr-2'}`} />
                  {content.heroBadge}
                </Badge>
              </div>
              <h1 className="animate-fade-in-up" style={{ animationDelay: '0.08s' }}>
                <span className="block text-5xl sm:text-6xl md:text-7xl font-black leading-tight tracking-tight">
                  <span className="gradient-text animate-gradient-x">{content.heroTitle}</span>
                </span>
              </h1>
              <p className="animate-fade-in-up mt-5 text-2xl sm:text-3xl font-bold text-indigo-200/90" style={{ animationDelay: '0.14s' }}>
                {content.heroHighlight}
              </p>
              <p className="animate-fade-in-up mt-6 text-lg text-white/55 leading-relaxed max-w-xl mx-auto lg:mx-0" style={{ animationDelay: '0.2s' }}>
                {content.heroSubtitle}
              </p>
              <div className="animate-fade-in-up flex flex-col sm:flex-row items-center lg:items-start justify-center lg:justify-start gap-4 mt-10" style={{ animationDelay: '0.26s' }}>
                <Link href="/auth/register" onClick={() => ttqClickButton({ content_name: 'Hero CTA Primary' })}>
                  <Button size="lg" className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 text-white text-lg px-9 py-6 rounded-2xl shadow-xl shadow-indigo-500/30 animate-glow cta-button">
                    {content.heroCta}
                    <ArrowRight className={`${isAr ? 'mr-2 rotate-180' : 'ml-2'} h-5 w-5`} />
                  </Button>
                </Link>
                <Link href="/auth/login-ai">
                  <Button variant="outline" size="lg" className="bg-white/5 border-white/10 hover:bg-white/10 text-white text-lg px-8 py-6 rounded-2xl">
                    <Play className={`${isAr ? 'ml-2' : 'mr-2'} h-5 w-5 text-indigo-300`} />
                    {content.heroCtaSecondary}
                  </Button>
                </Link>
              </div>
              <div className="animate-fade-in-up flex flex-wrap items-center justify-center lg:justify-start gap-4 mt-8" style={{ animationDelay: '0.32s' }}>
                {content.trustBadges.map((badge, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 text-white/45 text-sm bg-white/5 px-4 py-2 rounded-full border border-white/5 hover:border-indigo-500/30 hover:bg-indigo-500/10 transition-all duration-300 hover:scale-105"
                    style={{ animationDelay: `${0.4 + i * 0.08}s` }}
                  >
                    <badge.icon className="h-4 w-4 text-indigo-400/80" />
                    {badge.text}
                  </div>
                ))}
              </div>
              <div className="animate-fade-in-up grid grid-cols-3 gap-6 mt-12 max-w-md mx-auto lg:mx-0" style={{ animationDelay: '0.38s' }}>
                {content.heroStats.map((stat, i) => (
                  <div key={i} className="text-center lg:text-start">
                    <div className="text-2xl sm:text-3xl font-black gradient-text">
                      <AnimatedCounter end={stat.value} suffix={stat.suffix} />
                    </div>
                    <div className="text-white/40 text-xs sm:text-sm mt-1">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Hero visual */}
            <div className="relative flex justify-center animate-fade-in-up" style={{ animationDelay: '0.25s' }}>
              <div className="relative w-full max-w-sm">
                <span className="hero-orbit-dot" />
                <span className="hero-orbit-dot" />
                <span className="hero-orbit-dot" />
                <div className="absolute inset-0 bg-indigo-500/20 rounded-full blur-3xl animate-pulse-ring" />
                <div className="relative hero-card glass-card rounded-[2rem] p-8 border border-indigo-500/20 overflow-hidden">
                  <div className="absolute inset-0 animate-shimmer pointer-events-none" />
                  <div className="relative flex flex-col items-center gap-6">
                    <div className="relative">
                      <MicPulse className="absolute -inset-3 rounded-full" />
                      <NovaLogo size={72} variant="full" showGlow className="relative mx-auto animate-float" />
                    </div>
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-2 mt-1">
                        <VoiceWaveBars />
                        <p className="text-indigo-300/80 text-sm">{isAr ? '«يا نوفا»' : '"Hey Nova"'}</p>
                      </div>
                    </div>
                    <HeroChatDemo isAr={isAr} />
                    <div className="flex items-center gap-2 text-indigo-300/70 text-xs">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                      </span>
                      <Moon className="h-4 w-4 animate-float" />
                      {isAr ? 'مساعد صوتي نشط' : 'Voice assistant active'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 opacity-50">
          <span className="text-white/30 text-xs">{isAr ? 'اكتشف المزيد' : 'Scroll to explore'}</span>
          <div className="w-6 h-10 rounded-full border-2 border-white/20 flex items-start justify-center p-2">
            <div className="w-1 h-2 bg-indigo-400/70 rounded-full scroll-hint-dot" />
          </div>
        </div>
      </section>

      {/* Problems */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal>
            <h2 className="text-3xl md:text-4xl font-bold text-center mb-12">{content.problemTitle}</h2>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 max-w-5xl mx-auto">
            {content.problems.map((problem, i) => (
              <Reveal key={i} delay={i * 100} direction="up">
                <div className="problem-card glass-card rounded-2xl p-6 text-center hover:border-red-500/20 h-full">
                  <div className="h-12 w-12 bg-red-500/10 rounded-xl flex items-center justify-center mx-auto mb-4 feature-icon-wrap">
                    <problem.icon className="h-5 w-5 text-red-400" />
                  </div>
                  <p className="text-white/65 text-sm leading-relaxed">{problem.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Solution */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4 max-w-3xl text-center">
          <Reveal direction="scale">
            <Badge className="mb-5 bg-indigo-500/10 border-indigo-500/20 text-indigo-300 px-4 py-2">
              <Zap className={`h-4 w-4 ${isAr ? 'ml-2' : 'mr-2'} animate-pulse`} />
              {content.solutionBadge}
            </Badge>
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-3xl md:text-4xl font-bold mb-5">{content.solutionTitle}</h2>
          </Reveal>
          <Reveal delay={200}>
            <p className="text-lg text-white/55 leading-relaxed">{content.solutionDesc}</p>
          </Reveal>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal>
            <div className="text-center mb-14">
              <h2 className="text-3xl md:text-4xl font-bold mb-3">{content.featuresTitle}</h2>
              <p className="text-white/45">{content.featuresSubtitle}</p>
            </div>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
            {content.features.map((feature, i) => {
              const colors = featureColors[feature.color];
              return (
                <Reveal key={i} delay={(i % 3) * 120} direction={i % 2 === 0 ? 'up' : 'scale'}>
                  <div className="feature-card glass-card rounded-2xl p-7 h-full">
                    <div className={`feature-icon-wrap h-14 w-14 ${colors.bg} rounded-xl flex items-center justify-center mb-5`}>
                      <feature.icon className={`h-7 w-7 ${colors.icon}`} />
                    </div>
                    <h3 className="text-lg font-bold mb-2">{feature.title}</h3>
                    <p className="text-white/50 text-sm leading-relaxed">{feature.desc}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal>
            <h2 className="text-3xl md:text-4xl font-bold text-center mb-14">{content.howItWorksTitle}</h2>
          </Reveal>
          <div className="relative flex flex-col md:flex-row items-start justify-center gap-10 max-w-4xl mx-auto">
            <div className={`hidden md:block absolute top-8 h-0.5 step-line ${isAr ? 'right-[20%] left-[20%]' : 'left-[20%] right-[20%]'}`} aria-hidden />
            {content.howItWorksSteps.map((step, i) => (
              <Reveal key={i} delay={i * 180} direction="up" className="flex-1 w-full">
                <div className="text-center relative z-10">
                  <div className="step-circle h-16 w-16 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-2xl font-black mx-auto mb-4 shadow-lg shadow-indigo-500/25">
                    {step.step}
                  </div>
                  <h3 className="font-bold mb-2">{step.title}</h3>
                  <p className="text-white/50 text-sm">{step.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Use cases */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal>
            <h2 className="text-3xl md:text-4xl font-bold text-center mb-12">{content.useCasesTitle}</h2>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-5 max-w-4xl mx-auto">
            {content.useCases.map((item, i) => (
              <Reveal key={i} delay={i * 150} direction="scale">
                <div className="use-case-card glass-card rounded-2xl p-8 text-center h-full">
                  <div className="h-14 w-14 bg-indigo-500/10 rounded-xl flex items-center justify-center mx-auto mb-4 feature-icon-wrap">
                    <item.icon className="h-7 w-7 text-indigo-400" />
                  </div>
                  <h3 className="font-bold mb-2">{item.title}</h3>
                  <p className="text-white/50 text-sm">{item.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Voice demo CTA */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal direction="scale">
            <div className="max-w-5xl mx-auto glass-card rounded-[2rem] p-10 md:p-14 border border-indigo-500/15 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-72 h-72 bg-indigo-500/15 rounded-full blur-[100px] animate-pulse-ring" />
              <div className="absolute bottom-0 left-0 w-56 h-56 bg-violet-500/10 rounded-full blur-[80px] animate-blob" />
              <div className="relative z-10 flex flex-col md:flex-row items-center gap-10">
                <div className="flex-1 text-center md:text-start">
                  <Badge className="mb-4 bg-indigo-500/10 border-indigo-500/20 text-indigo-300">
                    <Mic className={`h-4 w-4 ${isAr ? 'ml-2' : 'mr-2'}`} />
                    {isAr ? 'تجربة صوتية' : 'Voice Demo'}
                  </Badge>
                  <h2 className="text-3xl font-bold mb-4">{content.voiceTitle}</h2>
                  <p className="text-white/55 mb-6 leading-relaxed">{content.voiceDesc}</p>
                  <VoiceWaveBars className="mb-6 justify-center md:justify-start" />
                  <Link href="/auth/login-ai">
                    <Button className="bg-white text-slate-900 hover:bg-white/90 hover:scale-105 px-8 py-6 rounded-xl text-base font-semibold transition-transform duration-300 cta-button">
                      {content.voiceCta}
                      <ArrowRight className={`${isAr ? 'mr-2 rotate-180' : 'ml-2'} h-5 w-5`} />
                    </Button>
                  </Link>
                </div>
                <div className="flex-1 flex justify-center">
                  <div className="relative animate-float-slow">
                    <MicPulse className="absolute inset-0 rounded-full scale-150" />
                    <div className="absolute inset-0 bg-violet-500/25 rounded-full blur-2xl animate-pulse-ring" />
                    <NovaLogo size={100} variant="full" showGlow className="relative" />
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4">
          <Reveal>
            <h2 className="text-3xl md:text-4xl font-bold text-center mb-12">{content.testimonialsTitle}</h2>
          </Reveal>
          <Reveal delay={150}>
            <div className="max-w-3xl mx-auto glass-card rounded-3xl p-10 overflow-hidden">
              <div key={activeTestimonial} className="testimonial-content">
                <div className="flex gap-1 mb-5">
                  {[...Array(content.testimonials[activeTestimonial].rating)].map((_, i) => (
                    <Star
                      key={i}
                      className="h-5 w-5 fill-yellow-400 text-yellow-400"
                      style={{ animationDelay: `${i * 0.08}s` }}
                    />
                  ))}
                </div>
                <p className="text-xl text-white/85 mb-8 leading-relaxed">
                  &quot;{content.testimonials[activeTestimonial].text}&quot;
                </p>
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center font-bold animate-pulse-ring">
                    {content.testimonials[activeTestimonial].name.charAt(0)}
                  </div>
                  <div>
                    <div className="font-semibold">{content.testimonials[activeTestimonial].name}</div>
                    <div className="text-white/45 text-sm">{content.testimonials[activeTestimonial].role}</div>
                  </div>
                </div>
              </div>
              <div className="flex justify-center gap-2 mt-8">
                {content.testimonials.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveTestimonial(i)}
                    className={`h-2 rounded-full transition-all duration-500 ${i === activeTestimonial ? 'w-8 bg-indigo-400 shadow-lg shadow-indigo-500/40' : 'w-2 bg-white/20 hover:bg-white/40 hover:scale-125'}`}
                    aria-label={`Testimonial ${i + 1}`}
                  />
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 relative">
        <div className="container mx-auto px-4 max-w-3xl text-center">
          <Reveal direction="scale">
            <div className="glass-card rounded-[2.5rem] p-12 md:p-16 border border-indigo-500/15 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-violet-500/10 animate-gradient-x pointer-events-none" />
              <div className="relative">
                <h2 className="text-3xl md:text-4xl font-bold mb-4">{content.ctaTitle}</h2>
                <p className="text-white/55 text-lg mb-8">{content.ctaSubtitle}</p>
                <Link href="/auth/register" onClick={() => ttqClickButton({ content_name: 'Final CTA' })}>
                  <Button size="lg" className="bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 hover:scale-105 text-lg px-10 py-6 rounded-2xl shadow-xl shadow-indigo-500/25 animate-glow cta-button transition-transform duration-300">
                    {content.ctaButton}
                    <ArrowRight className={`${isAr ? 'mr-2 rotate-180' : 'ml-2'} h-5 w-5`} />
                  </Button>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-14">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-8">
            <Link href="/" className="flex items-center">
              <NovaLogo size={36} variant="full" />
            </Link>
            <p className="text-white/45 text-sm text-center">{content.footerDesc}</p>
            <div className="flex gap-3">
              <a
                href={NOVA_FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 w-10 bg-white/5 hover:bg-white/10 rounded-xl flex items-center justify-center transition-colors"
                aria-label="Facebook"
              >
                <Facebook className="h-5 w-5 text-white/50 hover:text-cyan-400 transition-colors" />
              </a>
              <a href="#" className="h-10 w-10 bg-white/5 hover:bg-white/10 rounded-xl flex items-center justify-center" aria-label="WhatsApp">
                <MessageSquare className="h-5 w-5 text-white/50" />
              </a>
            </div>
          </div>
          <div className="border-t border-white/5 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-white/30 text-sm">{content.footerCopyright}</p>
            <div className="flex gap-6 text-sm">
              <Link href="/privacy-policy" className="text-white/40 hover:text-white">{isAr ? 'الخصوصية' : 'Privacy'}</Link>
              <Link href="/terms-of-service" className="text-white/40 hover:text-white">{isAr ? 'الشروط' : 'Terms'}</Link>
              <Link href="/auth/login" className="text-white/40 hover:text-white">{t('auth.signIn', language)}</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
