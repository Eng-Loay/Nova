'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Header } from '@/components/dashboard/header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useLanguageStore } from '@/stores/language.store';
import { useAuthStore } from '@/stores/auth.store';
import { getStoreDomainLabel, getStorePublicUrl } from '@/lib/store-subdomain';
import {
  CheckCircle,
  ExternalLink,
  PenTool,
  Monitor,
  Smartphone,
  ArrowRight,
  ArrowLeft,
  Eye,
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

export default function WebsiteSuccessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { language } = useLanguageStore();
  const { user } = useAuthStore();
  const isRTL = language === 'ar';

  const [slug, setSlug] = useState<string | null>(null);
  const [company, setCompany] = useState<any>(null);

  useEffect(() => {
    const slugParam = searchParams.get('slug');
    if (slugParam) {
      setSlug(slugParam);
    } else {
      // If no slug, redirect to edit page
      router.push('/dashboard/website/edit');
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (user?.companyId) {
      // Fetch company data
      fetch(`${API_URL}/api/v1/company/current`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`,
        },
      })
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setCompany(data.data);
          }
        })
        .catch(console.error);
    }
  }, [user]);

  if (!slug) {
    return null;
  }

  const websiteUrl = getStorePublicUrl(slug);

  return (
    <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
      <Header
        title={isRTL ? 'تم إنشاء موقعك بنجاح' : 'Website Created Successfully'}
        description={isRTL ? 'موقعك جاهز الآن!' : 'Your website is ready now!'}
      />

      <div className="p-4 md:p-6 max-w-3xl mx-auto">
        <Card className="bg-gradient-to-br from-emerald-900/30 to-teal-900/30 border-emerald-800/50 overflow-hidden">
          <CardContent className="p-8">
            {/* Success Icon */}
            <div className="text-center mb-8">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-emerald-500/20 mb-4">
                <CheckCircle className="h-10 w-10 text-emerald-400" />
              </div>
              <h2 className="text-3xl font-bold text-white mb-2">
                {isRTL ? 'تم إنشاء موقعك بنجاح! 🎉' : 'Your Website Has Been Created Successfully! 🎉'}
              </h2>
              <p className="text-gray-400 text-lg">
                {isRTL 
                  ? 'موقعك الإلكتروني جاهز الآن ويمكنك زيارته أو تعديله'
                  : 'Your website is now ready and you can visit or edit it'
                }
              </p>
            </div>

            {/* Website Info */}
            <div className="bg-slate-800/50 rounded-2xl p-6 mb-6">
              <div className="flex items-center gap-4 mb-4">
                {company?.logo && (
                  <div className="relative w-16 h-16 rounded-xl overflow-hidden border-2 border-slate-700">
                    <Image
                      src={company.logo.startsWith('/') ? `${API_URL}${company.logo}` : company.logo}
                      alt={company.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                )}
                <div>
                  <h3 className="text-xl font-bold text-white">{company?.name || 'Your Store'}</h3>
                  <p className="text-gray-400 text-sm">
                    {isRTL ? 'موقعك الإلكتروني' : 'Your Online Store'}
                  </p>
                </div>
              </div>
              
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-xl">
                  <span className="text-gray-400 text-sm">{isRTL ? 'رابط الموقع' : 'Website URL'}</span>
                  <a 
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:underline text-sm font-mono flex items-center gap-1"
                  >
                    {getStoreDomainLabel(slug)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <a 
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500">
                  <Eye className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {isRTL ? 'مشاهدة الموقع' : 'View Website'}
                </Button>
              </a>
              <Link href="/dashboard/website/edit">
                <Button variant="outline" className="w-full border-slate-600 text-gray-300 hover:bg-slate-800">
                  <PenTool className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {isRTL ? 'تعديل على الموقع' : 'Edit Website'}
                </Button>
              </Link>
            </div>

            {/* Desktop Recommendation */}
            <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 mb-6">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 mt-1">
                  <Monitor className="h-5 w-5 text-blue-400" />
                </div>
                <div className="flex-1">
                  <h4 className="text-blue-400 font-medium mb-1">
                    {isRTL ? '💡 نصيحة مهمة' : '💡 Important Tip'}
                  </h4>
                  <p className="text-gray-300 text-sm leading-relaxed">
                    {isRTL 
                      ? 'ننصحك بفتح لوحة التحكم من الكمبيوتر أو اللابتوب لسهولة الإعدادات الأكثر. يمكنك الوصول إلى جميع الميزات والتعديلات بسهولة أكبر من الشاشات الكبيرة.'
                      : 'We recommend opening the dashboard from a computer or laptop for easier access to more settings. You can access all features and edits more easily from larger screens.'
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* Next Steps */}
            <div className="bg-slate-800/30 rounded-xl p-6">
              <h4 className="text-white font-semibold mb-4 flex items-center gap-2">
                {isRTL ? (
                  <>
                    <ArrowLeft className="h-5 w-5" />
                    الخطوات التالية
                  </>
                ) : (
                  <>
                    <ArrowRight className="h-5 w-5" />
                    Next Steps
                  </>
                )}
              </h4>
              <ul className="space-y-3 text-gray-300 text-sm">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-1">✓</span>
                  <span>
                    {isRTL 
                      ? 'قم بزيارة موقعك لمعاينته'
                      : 'Visit your website to preview it'
                    }
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-1">✓</span>
                  <span>
                    {isRTL 
                      ? 'أضف منتجاتك من صفحة المنتجات'
                      : 'Add your products from the products page'
                    }
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-1">✓</span>
                  <span>
                    {isRTL 
                      ? 'خصص محتوى الموقع من صفحة التعديل'
                      : 'Customize website content from the edit page'
                    }
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-1">✓</span>
                  <span>
                    {isRTL 
                      ? 'نشر الموقع عندما يكون جاهزاً'
                      : 'Publish the website when it\'s ready'
                    }
                  </span>
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

