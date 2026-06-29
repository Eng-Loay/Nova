'use client';

import { useState } from 'react';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { VideoPlayer } from '@/components/video-player';
import { 
  PlayCircle,
  User,
  Package,
  FileText,
  Share2,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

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

export default function DocumentationPage() {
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
    <div className="min-h-screen" dir="rtl">
      <Header
        title="شرح طريقة عمل وإعداد للنظام"
        description="دليل شامل لطريقة إعداد واستخدام النظام"
      />

      <div className="p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6">
        {/* Intro Card */}
        <Card className="bg-gradient-to-br from-blue-600/20 via-cyan-600/20 to-teal-600/20 border-blue-500/30">
          <CardContent className="pt-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-blue-500/20 rounded-xl">
                <PlayCircle className="h-8 w-8 text-blue-400" />
              </div>
              <div className="flex-1">
                <h2 className="text-xl sm:text-2xl font-bold text-white mb-2">
                  مرحباً بك في دليل الإعداد
                </h2>
                <p className="text-gray-300 text-sm sm:text-base leading-relaxed">
                  هذا الدليل يحتوي على فيديوهات توضيحية شاملة لشرح طريقة إعداد واستخدام النظام. 
                  اتبع الفيديوهات خطوة بخطوة لإعداد موظف الـ AI الذكي الخاص بك بنجاح.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Video Sections */}
        <div className="space-y-4 sm:space-y-6">
          {videoSections.map((section, index) => {
            const isExpanded = expandedSections.has(section.id);
            const SectionIcon = section.icon;
            
            return (
              <Card 
                key={section.id} 
                className="bg-slate-900/50 border-slate-800 overflow-hidden"
              >
                <CardHeader 
                  className="cursor-pointer hover:bg-slate-800/50 transition-colors"
                  onClick={() => toggleSection(section.id)}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
                      <div className={`p-2 sm:p-3 rounded-xl bg-gradient-to-br ${section.color} flex-shrink-0`}>
                        <SectionIcon className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <CardTitle className="text-white text-base sm:text-lg md:text-xl mb-1">
                          {section.title}
                        </CardTitle>
                        <CardDescription className="text-gray-400 text-xs sm:text-sm">
                          {section.description}
                        </CardDescription>
                      </div>
                    </div>
                    <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30 text-xs sm:text-sm px-2 sm:px-3 flex-shrink-0">
                      {index + 1}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="flex-shrink-0 h-8 w-8 sm:h-9 sm:w-9"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSection(section.id);
                      }}
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400" />
                      )}
                    </Button>
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent className="pt-0 pb-4 sm:pb-6">
                    <div className="space-y-4">
                      <VideoPlayer
                        videoId={section.videoUrl}
                        title={section.title}
                        className="w-full"
                        autoPlay={false}
                      />
                      
                      {index === 0 && (
                        <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
                          <p className="text-sm text-blue-300">
                            💡 <strong>نصيحة:</strong> ابدأ بهذا الفيديو لفهم جميع مميزات النظام قبل البدء في الإعداد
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

        {/* Quick Links */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardHeader>
            <CardTitle className="text-white text-lg sm:text-xl">روابط سريعة</CardTitle>
            <CardDescription className="text-gray-400">
              صفحات مهمة في النظام
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              <a 
                href="/dashboard/overview"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-blue-500/20 rounded-lg">
                  <PlayCircle className="h-5 w-5 text-blue-400" />
                </div>
                <span className="text-white text-sm sm:text-base">النظرة العامة</span>
              </a>
              <a 
                href="/dashboard/ai-settings"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-purple-500/20 rounded-lg">
                  <User className="h-5 w-5 text-purple-400" />
                </div>
                <span className="text-white text-sm sm:text-base">إعدادات الشخصية</span>
              </a>
              <a 
                href="/dashboard/products"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-orange-500/20 rounded-lg">
                  <Package className="h-5 w-5 text-orange-400" />
                </div>
                <span className="text-white text-sm sm:text-base">المنتجات</span>
              </a>
              <a 
                href="/dashboard/knowledge-base"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-green-500/20 rounded-lg">
                  <FileText className="h-5 w-5 text-green-400" />
                </div>
                <span className="text-white text-sm sm:text-base">قاعدة المعرفة</span>
              </a>
              <a 
                href="/dashboard/channels"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-indigo-500/20 rounded-lg">
                  <Share2 className="h-5 w-5 text-indigo-400" />
                </div>
                <span className="text-white text-sm sm:text-base">ربط القنوات</span>
              </a>
              <a 
                href="/dashboard/settings"
                className="flex items-center gap-3 p-3 sm:p-4 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors"
              >
                <div className="p-2 bg-gray-500/20 rounded-lg">
                  <PlayCircle className="h-5 w-5 text-gray-400" />
                </div>
                <span className="text-white text-sm sm:text-base">الإعدادات</span>
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
