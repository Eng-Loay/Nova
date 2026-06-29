'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { VideoPlayer } from '@/components/video-player';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLanguageStore } from '@/stores/language.store';
import { 
  PlayCircle,
  User,
  Package,
  FileText,
  Share2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  LogIn,
  Home,
} from 'lucide-react';

interface VideoSection {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  videoUrl: string;
  icon: any;
  color: string;
}

const videoSections: VideoSection[] = [
  {
    id: 'features',
    title: 'مميزات عامة',
    titleEn: 'General Features',
    description: 'شاهد فيديو شامل يوضح جميع مميزات موظف الـ AI الذكي',
    descriptionEn: 'Watch a comprehensive video showing all features of the AI Employee',
    videoUrl: 'https://www.youtube.com/watch?v=ZaDD_4WtdDs',
    icon: Sparkles,
    color: 'from-blue-500 to-cyan-500',
  },
  {
    id: 'personality',
    title: 'أول خطوة: طريقة إعداد شخصية الموظف الذكي',
    titleEn: 'Step 1: Setting up the AI Employee Personality',
    description: 'تعلم كيفية إعداد شخصية موظف الـ AI وإعداداته الأساسية',
    descriptionEn: 'Learn how to set up the AI employee personality and basic settings',
    videoUrl: 'https://www.youtube.com/watch?v=DGXx5BBNOMw',
    icon: User,
    color: 'from-purple-500 to-pink-500',
  },
  {
    id: 'products',
    title: 'طريقة رفع المنتجات',
    titleEn: 'How to Upload Products',
    description: 'شاهد كيفية إضافة وإدارة المنتجات في النظام',
    descriptionEn: 'Watch how to add and manage products in the system',
    videoUrl: 'https://www.youtube.com/watch?v=KAs3wj-mZ-Q',
    icon: Package,
    color: 'from-orange-500 to-red-500',
  },
  {
    id: 'brand-policies',
    title: 'طريقة إضافة سياسات البراند',
    titleEn: 'How to Add Brand Policies',
    description: 'تعلم كيفية إضافة سياسات وملفات الشركة إلى قاعدة المعرفة',
    descriptionEn: 'Learn how to add company policies and files to the knowledge base',
    videoUrl: 'https://www.youtube.com/watch?v=lLIhUyGCHSw',
    icon: FileText,
    color: 'from-green-500 to-emerald-500',
  },
  {
    id: 'channels',
    title: 'طريقة ربط الواتساب والفيسبوك والانستجرام',
    titleEn: 'How to Connect WhatsApp, Facebook & Instagram',
    description: 'شاهد خطوات ربط منصات التواصل الاجتماعي مع النظام',
    descriptionEn: 'Watch steps to connect social media platforms with the system',
    videoUrl: 'https://www.youtube.com/watch?v=V0XwfCLhNQY',
    icon: Share2,
    color: 'from-indigo-500 to-purple-500',
  },
];

export default function GuidePage() {
  const { language } = useLanguageStore();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['features']));

  const toggleSection = (id: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-950" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {/* Navigation */}
      <nav className="border-b border-white/10 backdrop-blur-lg sticky top-0 z-50 bg-slate-950/80">
        <div className="container mx-auto px-4 py-3 md:py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image 
              src="/logo.png" 
              alt="Anmka Logo" 
              width={32}
              height={32}
              className="rounded-lg md:w-10 md:h-10"
            />
            <span className="text-lg md:text-xl font-bold text-white">أنمكا</span>
          </Link>
          <div className="flex items-center gap-2 md:gap-4">
            <Link href="/auth/login">
              <Button variant="ghost" size="sm" className="text-white hover:text-blue-400 hidden sm:flex">
                {language === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm" className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-sm px-3 md:px-4">
                {language === 'ar' ? 'ابدأ مجاناً' : 'Start Free'}
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Header Section */}
      <section className="container mx-auto px-4 py-8 md:py-12">
        <div className="text-center mb-8 md:mb-12">
          <Badge className="bg-gradient-to-r from-blue-500/20 to-cyan-500/20 text-blue-400 border-blue-500/30 px-4 py-2 mb-4 text-sm">
            {language === 'ar' ? '📚 دليل الإعداد الشامل' : '📚 Complete Setup Guide'}
          </Badge>
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4 md:mb-6">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-cyan-400 to-teal-400">
              {language === 'ar' ? 'شرح طريقة عمل وإعداد للنظام' : 'System Setup & Operation Guide'}
            </span>
          </h1>
          <p className="text-lg md:text-xl text-gray-400 max-w-3xl mx-auto px-4 leading-relaxed">
            {language === 'ar' 
              ? 'دليل شامل بفيديوهات توضيحية لطريقة إعداد واستخدام موظف الـ AI الذكي خطوة بخطوة'
              : 'Complete guide with tutorial videos on how to set up and use the AI Employee step by step'}
          </p>
        </div>
      </section>

      {/* Video Sections */}
      <section className="container mx-auto px-4 pb-12 md:pb-16">
        <div className="space-y-4 sm:space-y-6">
          {videoSections.map((section, index) => {
            const isExpanded = expandedSections.has(section.id);
            const SectionIcon = section.icon;
            
            return (
              <Card 
                key={section.id} 
                className="bg-white/5 backdrop-blur-lg border-white/10 overflow-hidden"
              >
                <CardHeader 
                  className="cursor-pointer hover:bg-white/5 transition-colors"
                  onClick={() => toggleSection(section.id)}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                      <div className={`p-2 sm:p-3 rounded-xl bg-gradient-to-br ${section.color} flex-shrink-0`}>
                        <SectionIcon className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-white text-base sm:text-lg md:text-xl mb-1">
                          {language === 'ar' ? section.title : section.titleEn}
                        </CardTitle>
                        <CardDescription className="text-gray-400 text-xs sm:text-sm">
                          {language === 'ar' ? section.description : section.descriptionEn}
                        </CardDescription>
                      </div>
                    </div>
                    <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 text-xs sm:text-sm px-2 sm:px-3 flex-shrink-0">
                      {index + 1}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="flex-shrink-0 h-8 w-8 sm:h-9 sm:w-9 text-white hover:bg-white/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSection(section.id);
                      }}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 sm:h-5 sm:w-5" />
                      ) : (
                        <ChevronDown className="h-4 w-4 sm:h-5 sm:w-5" />
                      )}
                    </Button>
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent className="pt-0 pb-4 sm:pb-6">
                    <div className="space-y-4">
                      <VideoPlayer
                        videoId={section.videoUrl}
                        title={language === 'ar' ? section.title : section.titleEn}
                        className="w-full"
                        autoPlay={false}
                      />
                      
                      {index === 0 && (
                        <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
                          <p className="text-sm text-blue-300">
                            💡 <strong>{language === 'ar' ? 'نصيحة:' : 'Tip:'}</strong>{' '}
                            {language === 'ar' 
                              ? 'ابدأ بهذا الفيديو لفهم جميع مميزات النظام قبل البدء في الإعداد'
                              : 'Start with this video to understand all system features before starting setup'}
                          </p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 pb-12 md:pb-16">
        <Card className="bg-gradient-to-r from-blue-600 via-cyan-600 to-teal-600 border-0">
          <CardContent className="p-6 md:p-8 text-center">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-white mb-4">
              {language === 'ar' ? 'جاهز للبدء؟' : 'Ready to Start?'}
            </h2>
            <p className="text-white/90 text-lg md:text-xl mb-6 max-w-2xl mx-auto">
              {language === 'ar' 
                ? 'سجل حسابك الآن وابدأ في استخدام موظف الـ AI الذكي مجاناً'
                : 'Sign up now and start using the AI Employee for free'}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/auth/register">
                <Button size="lg" className="bg-white text-blue-600 hover:bg-gray-100 text-lg px-8 py-6 rounded-2xl shadow-xl">
                  {language === 'ar' ? 'ابدأ مجاناً' : 'Start Free'}
                  <ArrowRight className={`h-5 w-5 ${language === 'ar' ? 'mr-2 rotate-180' : 'ml-2'}`} />
                </Button>
              </Link>
              <Link href="/auth/login">
                <Button size="lg" variant="outline" className="border-white/20 text-white hover:bg-white/10 text-lg px-8 py-6 rounded-2xl">
                  {language === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
                  <LogIn className={`h-5 w-5 ${language === 'ar' ? 'mr-2' : 'ml-2'}`} />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 py-8 md:py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Image 
                src="/logo.png" 
                alt="Anmka Logo" 
                width={32}
                height={32}
                className="rounded-lg"
              />
              <span className="text-lg font-bold text-white">أنمكا</span>
            </div>
            <p className="text-gray-500 text-sm text-center">
              {language === 'ar' ? '© 2024 أنمكا. جميع الحقوق محفوظة.' : '© 2024 Anmka. All rights reserved.'}
            </p>
            <div className="flex items-center gap-4">
              <Link href="/" className="text-gray-400 hover:text-white text-sm flex items-center gap-1">
                <Home className="h-4 w-4" />
                {language === 'ar' ? 'الرئيسية' : 'Home'}
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

