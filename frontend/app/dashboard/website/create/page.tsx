'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { companyApi, websiteApi } from '@/lib/api';
import {
  getStoreDomainLabel,
  getStorePublicUrl,
  STORE_SUBDOMAIN_SUFFIX,
} from '@/lib/store-subdomain';
import {
  Loader2,
  ChevronRight,
  ChevronLeft,
  Check,
  Upload,
  Palette,
  Globe,
  Building2,
  Sparkles,
  ExternalLink,
  CheckCircle,
  XCircle,
  AlertCircle,
  Store,
  Eye,
  PenTool,
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

// Industry options
const INDUSTRIES = [
  { value: 'fashion', labelAr: 'أزياء وملابس', labelEn: 'Fashion & Clothing' },
  { value: 'electronics', labelAr: 'إلكترونيات', labelEn: 'Electronics' },
  { value: 'food', labelAr: 'طعام ومشروبات', labelEn: 'Food & Beverages' },
  { value: 'beauty', labelAr: 'جمال ومستحضرات تجميل', labelEn: 'Beauty & Cosmetics' },
  { value: 'health', labelAr: 'صحة ورياضة', labelEn: 'Health & Fitness' },
  { value: 'home', labelAr: 'منزل وديكور', labelEn: 'Home & Decor' },
  { value: 'automotive', labelAr: 'سيارات وقطع غيار', labelEn: 'Automotive' },
  { value: 'education', labelAr: 'تعليم وتدريب', labelEn: 'Education & Training' },
  { value: 'services', labelAr: 'خدمات عامة', labelEn: 'General Services' },
  { value: 'jewelry', labelAr: 'مجوهرات واكسسوارات', labelEn: 'Jewelry & Accessories' },
  { value: 'sports', labelAr: 'رياضة ولياقة', labelEn: 'Sports & Fitness' },
  { value: 'other', labelAr: 'أخرى', labelEn: 'Other' },
];

// Extended Color presets
const COLOR_PRESETS = [
  // Blues & Cyans
  { primary: '#3B82F6', secondary: '#10B981', accent: '#F59E0B', name: 'Ocean Blue' },
  { primary: '#0EA5E9', secondary: '#14B8A6', accent: '#F97316', name: 'Sky Teal' },
  { primary: '#06B6D4', secondary: '#8B5CF6', accent: '#EF4444', name: 'Cyan Purple' },
  
  // Purples & Pinks
  { primary: '#8B5CF6', secondary: '#EC4899', accent: '#F59E0B', name: 'Purple Pink' },
  { primary: '#A855F7', secondary: '#F472B6', accent: '#10B981', name: 'Violet Rose' },
  { primary: '#7C3AED', secondary: '#DB2777', accent: '#22C55E', name: 'Deep Purple' },
  { primary: '#EC4899', secondary: '#8B5CF6', accent: '#3B82F6', name: 'Pink Purple' },
  
  // Greens & Teals
  { primary: '#10B981', secondary: '#3B82F6', accent: '#F59E0B', name: 'Emerald Blue' },
  { primary: '#22C55E', secondary: '#06B6D4', accent: '#EF4444', name: 'Green Cyan' },
  { primary: '#14B8A6', secondary: '#6366F1', accent: '#F97316', name: 'Teal Indigo' },
  { primary: '#059669', secondary: '#0EA5E9', accent: '#EC4899', name: 'Forest Sky' },
  
  // Reds & Oranges
  { primary: '#EF4444', secondary: '#F97316', accent: '#3B82F6', name: 'Red Orange' },
  { primary: '#DC2626', secondary: '#EA580C', accent: '#10B981', name: 'Crimson Fire' },
  { primary: '#F97316', secondary: '#FACC15', accent: '#8B5CF6', name: 'Orange Gold' },
  
  // Warm & Amber
  { primary: '#F59E0B', secondary: '#EF4444', accent: '#8B5CF6', name: 'Amber Red' },
  { primary: '#FACC15', secondary: '#F97316', accent: '#3B82F6', name: 'Gold Orange' },
  { primary: '#EAB308', secondary: '#22C55E', accent: '#EC4899', name: 'Yellow Green' },
  
  // Cool & Professional
  { primary: '#6366F1', secondary: '#A855F7', accent: '#10B981', name: 'Indigo Violet' },
  { primary: '#4F46E5', secondary: '#0EA5E9', accent: '#F59E0B', name: 'Royal Blue' },
  { primary: '#1E40AF', secondary: '#7C3AED', accent: '#EF4444', name: 'Navy Purple' },
  
  // Dark & Elegant
  { primary: '#1F2937', secondary: '#F59E0B', accent: '#3B82F6', name: 'Dark Gold' },
  { primary: '#374151', secondary: '#10B981', accent: '#EC4899', name: 'Slate Emerald' },
  { primary: '#0F172A', secondary: '#3B82F6', accent: '#F59E0B', name: 'Midnight Blue' },
  
  // Earthy & Natural
  { primary: '#92400E', secondary: '#65A30D', accent: '#0EA5E9', name: 'Earth Green' },
  { primary: '#78350F', secondary: '#15803D', accent: '#F97316', name: 'Brown Forest' },
];

interface FormData {
  // Step 1: Basic Info
  brandName: string;
  logo: File | null;
  logoPreview: string;
  industry: string;
  businessDescription: string; // وصف مختصر عن البيزنس
  
  // Step 2: Colors
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  
  // Step 3: URL
  slug: string;
}

interface WebsiteSettings {
  isEnabled: boolean;
  isPublished: boolean;
  primaryColor: string;
  secondaryColor: string;
}

export default function CreateWebsitePage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const isRTL = language === 'ar';

  const [currentStep, setCurrentStep] = useState(1);
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [formData, setFormData] = useState<FormData>({
    brandName: '',
    logo: null,
    logoPreview: '',
    industry: '',
    businessDescription: '',
    primaryColor: '#3B82F6',
    secondaryColor: '#10B981',
    accentColor: '#F59E0B',
    slug: '',
  });

  // Fetch company data
  const { data: company, isLoading: companyLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
    staleTime: 0,
  });

  // Check if user already has a website
  const { data: existingWebsite, isLoading: websiteLoading } = useQuery({
    queryKey: ['website', 'check'],
    queryFn: async () => {
      try {
        const response = await websiteApi.checkWebsiteExists();
        if (response.data.success && response.data.data?.hasWebsite) {
          // Get full settings if website exists
          const settingsResponse = await websiteApi.getSettings();
          return settingsResponse.data.data;
        }
        return null;
      } catch {
        return null;
      }
    },
    staleTime: 0,
  });

  // Pre-fill form with company data
  useState(() => {
    if (company) {
      setFormData(prev => ({
        ...prev,
        brandName: company.name || '',
        industry: company.industry || '',
        slug: company.slug || '',
        businessDescription: company.botDescription || company.description || '',
        logoPreview: company.logo ? (company.logo.startsWith('/') ? `${API_URL}${company.logo}` : company.logo) : '',
      }));
    }
  });

  // Check slug availability
  const checkSlugMutation = useMutation({
    mutationFn: async (slug: string) => {
      const response = await websiteApi.checkSlug(slug);
      return response.data.data;
    },
    onSuccess: (data) => {
      if (data.available) {
        setSlugStatus('available');
      } else {
        setSlugStatus(data.reason === 'invalid_format' ? 'invalid' : 'taken');
      }
    },
    onError: () => {
      setSlugStatus('idle');
    },
  });

  // Handle slug change with debounce
  const handleSlugChange = useCallback((value: string) => {
    const cleanSlug = value.toLowerCase().replace(/[^a-z0-9-]/g, '');
    setFormData(prev => ({ ...prev, slug: cleanSlug }));
    
    if (cleanSlug.length >= 3) {
      setSlugStatus('checking');
      checkSlugMutation.mutate(cleanSlug);
    } else {
      setSlugStatus('idle');
    }
  }, [checkSlugMutation]);

  // Upload logo mutation
  const uploadLogoMutation = useMutation({
    mutationFn: async (file: File) => {
      const response = await companyApi.uploadLogo(user?.companyId!, file);
      return response.data.data;
    },
    onSuccess: (data) => {
      setFormData(prev => ({
        ...prev,
        logoPreview: data.logo.startsWith('/') ? `${API_URL}${data.logo}` : data.logo,
      }));
    },
  });

  // Create website mutation
  const createWebsiteMutation = useMutation({
    mutationFn: async () => {
      // Update company info including business description
      await companyApi.update(user?.companyId!, {
        name: formData.brandName,
        industry: formData.industry,
        botDescription: formData.businessDescription, // Save business description
      });

      // Update slug if changed
      if (formData.slug && formData.slug !== company?.slug) {
        await websiteApi.updateSlug(formData.slug);
      }

      // Default content
      const content = {
        heroTitleAr: `مرحباً بك في ${formData.brandName}`,
        heroTitleEn: `Welcome to ${formData.brandName}`,
        heroSubtitleAr: 'اكتشف أفضل المنتجات بأفضل الأسعار مع ضمان الجودة والتوصيل السريع',
        heroSubtitleEn: 'Discover the best products at the best prices with quality guarantee and fast delivery',
        heroButtonTextAr: 'تسوق الآن',
        heroButtonTextEn: 'Shop Now',
        ctaTitleAr: 'هل أنت مستعد للتسوق؟',
        ctaTitleEn: 'Ready to Shop?',
        ctaSubtitleAr: 'اكتشف منتجاتنا الآن واستمتع بتجربة تسوق فريدة',
        ctaSubtitleEn: 'Discover our products now and enjoy a unique shopping experience',
        features: [
          { icon: 'star', titleAr: 'جودة عالية', titleEn: 'High Quality', descriptionAr: 'نقدم منتجات بأعلى معايير الجودة', descriptionEn: 'We offer products with the highest quality standards' },
          { icon: 'truck', titleAr: 'شحن سريع', titleEn: 'Fast Shipping', descriptionAr: 'توصيل سريع لجميع أنحاء الجمهورية', descriptionEn: 'Fast delivery across the country' },
          { icon: 'shield', titleAr: 'دفع آمن', titleEn: 'Secure Payment', descriptionAr: 'طرق دفع متعددة وآمنة', descriptionEn: 'Multiple secure payment methods' },
        ],
      };

      // Create website settings (using createWebsite API)
      const response = await websiteApi.createWebsite({
        template: 'modern',
        primaryColor: formData.primaryColor,
        secondaryColor: formData.secondaryColor,
        accentColor: formData.accentColor,
        isEnabled: true,
        isPublished: false,
        // Use generated or default content
        heroTitleAr: content.heroTitleAr,
        heroTitleEn: content.heroTitleEn,
        heroSubtitleAr: content.heroSubtitleAr,
        heroSubtitleEn: content.heroSubtitleEn,
        heroButtonTextAr: content.heroButtonTextAr,
        heroButtonTextEn: content.heroButtonTextEn,
        ctaTitleAr: content.ctaTitleAr,
        ctaTitleEn: content.ctaTitleEn,
        ctaTextAr: content.ctaSubtitleAr || '',
        ctaTextEn: content.ctaSubtitleEn || '',
        features: content.features,
      });

      const websiteData = response.data?.data || response.data || {};
      return { ...websiteData, slug: formData.slug };
    },
    onSuccess: (data) => {
      // Redirect to edit page instead of success page
      router.push('/dashboard/website/edit');
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isRTL ? 'فشل إنشاء الموقع' : 'Failed to create website',
        description: error.response?.data?.error?.message || error.message,
      });
    },
  });

  // Handle logo upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFormData(prev => ({ ...prev, logo: file }));
      uploadLogoMutation.mutate(file);
    }
  };

  // Handle color preset selection
  const handleColorPreset = (preset: typeof COLOR_PRESETS[0]) => {
    setFormData(prev => ({
      ...prev,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      accentColor: preset.accent,
    }));
  };

  // Navigation
  const nextStep = () => {
    if (currentStep < 3) setCurrentStep(currentStep + 1);
  };

  const prevStep = () => {
    if (currentStep > 1) setCurrentStep(currentStep - 1);
  };

  const isStepValid = () => {
    switch (currentStep) {
      case 1:
        return formData.brandName.trim().length >= 2;
      case 2:
        return formData.primaryColor && formData.secondaryColor;
      case 3:
        return formData.slug.length >= 3 && slugStatus === 'available';
      default:
        return true;
    }
  };

  // Steps configuration (3 steps now - removed template)
  const steps = [
    { number: 1, labelAr: 'المعلومات الأساسية', labelEn: 'Basic Info', icon: Building2 },
    { number: 2, labelAr: 'الألوان', labelEn: 'Colors', icon: Palette },
    { number: 3, labelAr: 'رابط الموقع', labelEn: 'Website URL', icon: Globe },
  ];

  if (companyLoading || websiteLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  // If user already has a website, show info card
  if (existingWebsite?.isEnabled) {
    return (
      <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
        <Header
          title={isRTL ? 'متجرك الإلكتروني' : 'Your Online Store'}
          description={isRTL ? 'لديك بالفعل متجر إلكتروني' : 'You already have an online store'}
        />

        <div className="p-4 md:p-6 max-w-2xl mx-auto">
          <Card className="bg-gradient-to-br from-emerald-900/30 to-teal-900/30 border-emerald-800/50 overflow-hidden">
            <CardContent className="p-8">
              {/* Success Icon */}
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-emerald-500/20 mb-4">
                  <Store className="h-10 w-10 text-emerald-400" />
                </div>
                <h2 className="text-2xl font-bold text-white mb-2">
                  {isRTL ? 'لديك متجر بالفعل!' : 'You already have a store!'}
                </h2>
                <p className="text-gray-400">
                  {isRTL 
                    ? 'يمكنك امتلاك متجر واحد فقط. قم بتعديل متجرك الحالي أو قم بزيارته.'
                    : 'You can only have one store. Edit your current store or visit it.'
                  }
                </p>
              </div>

              {/* Store Info */}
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
                    <h3 className="text-xl font-bold text-white">{company?.name}</h3>
                    <p className="text-gray-400 text-sm">
                      {company?.industry ? (INDUSTRIES.find(i => i.value === company.industry)?.[isRTL ? 'labelAr' : 'labelEn'] || company.industry) : ''}
                    </p>
                  </div>
                </div>
                
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-xl">
                    <span className="text-gray-400 text-sm">{isRTL ? 'رابط المتجر' : 'Store URL'}</span>
                    <a 
                      href={company?.slug ? getStorePublicUrl(company.slug) : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline text-sm font-mono flex items-center gap-1"
                    >
                      {company?.slug ? getStoreDomainLabel(company.slug) : ''}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-xl">
                    <span className="text-gray-400 text-sm">{isRTL ? 'حالة النشر' : 'Published Status'}</span>
                    <span className={`text-sm font-medium ${existingWebsite.isPublished ? 'text-emerald-400' : 'text-yellow-400'}`}>
                      {existingWebsite.isPublished 
                        ? (isRTL ? 'منشور' : 'Published') 
                        : (isRTL ? 'مسودة' : 'Draft')
                      }
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-slate-700/30 rounded-xl">
                    <span className="text-gray-400 text-sm">{isRTL ? 'الألوان' : 'Colors'}</span>
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-6 h-6 rounded-lg border-2 border-slate-600"
                        style={{ backgroundColor: existingWebsite.primaryColor || '#3B82F6' }}
                      />
                      <div 
                        className="w-6 h-6 rounded-lg border-2 border-slate-600"
                        style={{ backgroundColor: existingWebsite.secondaryColor || '#10B981' }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-4">
                <Link href="/dashboard/website/edit">
                  <Button className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500">
                    <PenTool className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                    {isRTL ? 'تعديل المتجر' : 'Edit Store'}
                  </Button>
                </Link>
                <a 
                  href={company?.slug ? getStorePublicUrl(company.slug) : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="outline" className="w-full border-slate-600 text-gray-300 hover:bg-slate-800">
                    <Eye className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                    {isRTL ? 'زيارة المتجر' : 'Visit Store'}
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
      <Header
        title={isRTL ? 'إنشاء متجر مجاني' : 'Create Free Store'}
        description={isRTL ? 'أنشئ متجرك الإلكتروني في خطوات بسيطة' : 'Create your online store in simple steps'}
      />

      <div className="p-4 md:p-6 max-w-4xl mx-auto">
        {/* Steps Progress */}
        <div className="mb-8">
          <div className="flex items-center justify-between relative">
            {/* Progress Line */}
            <div className="absolute top-5 left-0 right-0 h-0.5 bg-slate-700 -z-10">
              <div 
                className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-500"
                style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
              />
            </div>

            {steps.map((step) => {
              const Icon = step.icon;
              const isCompleted = currentStep > step.number;
              const isCurrent = currentStep === step.number;

              return (
                <div key={step.number} className="flex flex-col items-center z-10">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                      isCompleted
                        ? 'bg-gradient-to-r from-blue-500 to-purple-500 border-transparent'
                        : isCurrent
                        ? 'bg-slate-800 border-blue-500'
                        : 'bg-slate-800 border-slate-600'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="h-5 w-5 text-white" />
                    ) : (
                      <Icon className={`h-5 w-5 ${isCurrent ? 'text-blue-400' : 'text-gray-500'}`} />
                    )}
                  </div>
                  <span className={`mt-2 text-xs font-medium hidden sm:block ${
                    isCurrent ? 'text-blue-400' : isCompleted ? 'text-gray-300' : 'text-gray-500'
                  }`}>
                    {isRTL ? step.labelAr : step.labelEn}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-6 md:p-8">
            {/* Step 1: Basic Info */}
            {currentStep === 1 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-purple-500/20 mb-4">
                    <Building2 className="h-8 w-8 text-blue-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    {isRTL ? 'المعلومات الأساسية' : 'Basic Information'}
                  </h2>
                  <p className="text-gray-400">
                    {isRTL ? 'أدخل معلومات علامتك التجارية' : 'Enter your brand information'}
                  </p>
                </div>

                <div className="space-y-6">
                  {/* Brand Name */}
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {isRTL ? 'اسم المتجر / العلامة التجارية' : 'Store / Brand Name'} *
                    </Label>
                    <Input
                      value={formData.brandName}
                      onChange={(e) => setFormData(prev => ({ ...prev, brandName: e.target.value }))}
                      placeholder={isRTL ? 'مثال: متجر الأناقة' : 'e.g., Elegance Store'}
                      className="bg-slate-800 border-slate-700 text-white text-lg py-6"
                    />
                  </div>

                  {/* Logo Upload */}
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {isRTL ? 'شعار العلامة التجارية' : 'Brand Logo'}
                    </Label>
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        {formData.logoPreview ? (
                          <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-slate-600 bg-slate-800">
                            <Image
                              src={formData.logoPreview}
                              alt="Logo"
                              fill
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-600 flex items-center justify-center bg-slate-800/50">
                            <Upload className="h-8 w-8 text-gray-500" />
                          </div>
                        )}
                        {uploadLogoMutation.isPending && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-2xl">
                            <Loader2 className="h-6 w-6 text-white animate-spin" />
                          </div>
                        )}
                      </div>
                      <div>
                        <input
                          type="file"
                          id="logo-upload"
                          accept="image/*"
                          className="hidden"
                          onChange={handleLogoUpload}
                        />
                        <label htmlFor="logo-upload">
                          <Button type="button" variant="outline" className="cursor-pointer border-slate-600" asChild>
                            <span>
                              <Upload className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                              {isRTL ? 'رفع صورة' : 'Upload Image'}
                            </span>
                          </Button>
                        </label>
                        <p className="text-xs text-gray-500 mt-2">
                          {isRTL ? 'PNG, JPG حتى 5MB' : 'PNG, JPG up to 5MB'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Industry */}
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {isRTL ? 'مجال العمل' : 'Industry'}
                    </Label>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {INDUSTRIES.map((ind) => (
                        <button
                          key={ind.value}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, industry: ind.value }))}
                          className={`p-3 rounded-xl border-2 text-sm transition-all ${
                            formData.industry === ind.value
                              ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                              : 'border-slate-700 bg-slate-800/50 text-gray-400 hover:border-slate-600'
                          }`}
                        >
                          {isRTL ? ind.labelAr : ind.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Business Description */}
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {isRTL ? 'وصف مختصر عن البيزنس' : 'Brief Business Description'}
                    </Label>
                    <textarea
                      value={formData.businessDescription}
                      onChange={(e) => setFormData(prev => ({ ...prev, businessDescription: e.target.value }))}
                      placeholder={isRTL 
                        ? 'اكتب وصف مختصر عن نشاطك التجاري، المنتجات أو الخدمات التي تقدمها...'
                        : 'Write a brief description about your business, products or services you offer...'}
                      className="w-full min-h-[100px] bg-slate-800 border border-slate-700 text-white rounded-xl p-4 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                      rows={4}
                    />
                    <p className="text-xs text-gray-500">
                      {isRTL 
                        ? 'يمكنك استخدام هذا الوصف لإنشاء محتوى الموقع يدوياً'
                        : 'You can use this description to create website content manually'}
                      </p>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Colors */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-500/20 to-purple-500/20 mb-4">
                    <Palette className="h-8 w-8 text-pink-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    {isRTL ? 'اختر ألوان متجرك' : 'Choose Your Store Colors'}
                  </h2>
                  <p className="text-gray-400">
                    {isRTL ? 'حدد الألوان التي تعكس علامتك التجارية' : 'Select colors that reflect your brand'}
                  </p>
                </div>

                {/* Color Preview */}
                <div 
                  className="h-36 rounded-2xl flex items-center justify-center relative overflow-hidden"
                  style={{ 
                    background: `linear-gradient(135deg, ${formData.primaryColor} 0%, ${formData.secondaryColor} 100%)` 
                  }}
                >
                  <div className="absolute inset-0 bg-black/20" />
                  <div className="relative text-center">
                    <h3 className="text-3xl font-bold text-white drop-shadow-lg">{formData.brandName || 'Your Brand'}</h3>
                    <p className="text-white/80 text-sm mt-1">{isRTL ? 'معاينة الألوان' : 'Color Preview'}</p>
                    <div className="flex items-center justify-center gap-2 mt-3">
                      <button
                        className="px-4 py-1.5 rounded-lg text-sm font-medium"
                        style={{ backgroundColor: formData.accentColor, color: 'white' }}
                      >
                        {isRTL ? 'زر المثال' : 'Example Button'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Color Presets */}
                <div className="space-y-3">
                  <Label className="text-gray-300">
                    {isRTL ? 'اختر من التدرجات الجاهزة' : 'Choose from color presets'}
                  </Label>
                  <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                    {COLOR_PRESETS.map((preset, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleColorPreset(preset)}
                        className={`h-12 rounded-xl relative overflow-hidden border-2 transition-all ${
                          formData.primaryColor === preset.primary && formData.secondaryColor === preset.secondary
                            ? 'border-white scale-105 shadow-lg'
                            : 'border-transparent hover:scale-105'
                        }`}
                        style={{ 
                          background: `linear-gradient(135deg, ${preset.primary} 0%, ${preset.secondary} 100%)` 
                        }}
                        title={preset.name}
                      >
                        {formData.primaryColor === preset.primary && formData.secondaryColor === preset.secondary && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                            <Check className="h-4 w-4 text-white" />
                          </div>
                        )}
                        <div 
                          className="absolute bottom-1 right-1 w-3 h-3 rounded-full border border-white/50"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Colors */}
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300 text-sm">
                      {isRTL ? 'اللون الأساسي' : 'Primary'}
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={formData.primaryColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, primaryColor: e.target.value }))}
                        className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                      />
                      <Input
                        value={formData.primaryColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, primaryColor: e.target.value }))}
                        className="bg-slate-800 border-slate-700 text-white font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300 text-sm">
                      {isRTL ? 'اللون الثانوي' : 'Secondary'}
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={formData.secondaryColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, secondaryColor: e.target.value }))}
                        className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                      />
                      <Input
                        value={formData.secondaryColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, secondaryColor: e.target.value }))}
                        className="bg-slate-800 border-slate-700 text-white font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300 text-sm">
                      {isRTL ? 'لون التمييز' : 'Accent'}
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={formData.accentColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, accentColor: e.target.value }))}
                        className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                      />
                      <Input
                        value={formData.accentColor}
                        onChange={(e) => setFormData(prev => ({ ...prev, accentColor: e.target.value }))}
                        className="bg-slate-800 border-slate-700 text-white font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: URL */}
            {currentStep === 3 && (
              <div className="space-y-6">
                <div className="text-center mb-8">
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 mb-4">
                    <Globe className="h-8 w-8 text-amber-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">
                    {isRTL ? 'حدد رابط متجرك' : 'Set Your Store URL'}
                  </h2>
                  <p className="text-gray-400">
                    {isRTL ? 'اختر عنوان URL فريد لمتجرك' : 'Choose a unique URL for your store'}
                  </p>
                </div>

                <div className="max-w-lg mx-auto space-y-6">
                  {/* Subdomain Input */}
                  <div className="space-y-2">
                    <Label className="text-gray-300">
                      {isRTL ? 'النطاق الفرعي' : 'Subdomain'}
                    </Label>
                    <div className="flex items-center gap-2">
                      <span className="text-gray-400 text-sm hidden sm:block">https://</span>
                      <div className="relative flex-1">
                        <Input
                          value={formData.slug}
                          onChange={(e) => handleSlugChange(e.target.value)}
                          placeholder={isRTL ? 'اسم-متجرك' : 'your-store-name'}
                          className="bg-slate-800 border-slate-700 text-white text-lg py-6 font-mono lowercase"
                        />
                        {/* Status Icon */}
                        <div className={`absolute top-1/2 -translate-y-1/2 ${isRTL ? 'left-3' : 'right-3'}`}>
                          {slugStatus === 'checking' && (
                            <Loader2 className="h-5 w-5 text-blue-400 animate-spin" />
                          )}
                          {slugStatus === 'available' && (
                            <CheckCircle className="h-5 w-5 text-green-400" />
                          )}
                          {slugStatus === 'taken' && (
                            <XCircle className="h-5 w-5 text-red-400" />
                          )}
                          {slugStatus === 'invalid' && (
                            <AlertCircle className="h-5 w-5 text-yellow-400" />
                          )}
                        </div>
                      </div>
                      <span className="text-gray-400 text-sm">.{STORE_SUBDOMAIN_SUFFIX}</span>
                    </div>
                    {/* Status Message */}
                    <div className="text-sm">
                      {slugStatus === 'available' && (
                        <p className="text-green-400 flex items-center gap-1">
                          <CheckCircle className="h-4 w-4" />
                          {isRTL ? 'هذا النطاق متاح!' : 'This subdomain is available!'}
                        </p>
                      )}
                      {slugStatus === 'taken' && (
                        <p className="text-red-400 flex items-center gap-1">
                          <XCircle className="h-4 w-4" />
                          {isRTL ? 'هذا النطاق مستخدم بالفعل' : 'This subdomain is already taken'}
                        </p>
                      )}
                      {slugStatus === 'invalid' && (
                        <p className="text-yellow-400 flex items-center gap-1">
                          <AlertCircle className="h-4 w-4" />
                          {isRTL ? 'أحرف إنجليزية صغيرة وأرقام و - فقط' : 'Only lowercase letters, numbers, and hyphens'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Preview URL */}
                  {formData.slug && slugStatus === 'available' && (
                    <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
                      <p className="text-gray-400 text-sm mb-2">
                        {isRTL ? 'رابط متجرك سيكون:' : 'Your store URL will be:'}
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 text-emerald-400 font-mono text-lg">
                          {getStorePublicUrl(formData.slug)}
                        </code>
                        <ExternalLink className="h-5 w-5 text-gray-500" />
                      </div>
                    </div>
                  )}

                  {/* Requirements */}
                  <div className="p-4 bg-slate-800/30 rounded-xl">
                    <h4 className="font-medium text-gray-300 mb-2">
                      {isRTL ? 'متطلبات النطاق الفرعي:' : 'Subdomain requirements:'}
                    </h4>
                    <ul className="text-sm text-gray-500 space-y-1">
                      <li>• {isRTL ? 'أحرف إنجليزية صغيرة فقط (a-z)' : 'Lowercase letters only (a-z)'}</li>
                      <li>• {isRTL ? 'أرقام (0-9)' : 'Numbers (0-9)'}</li>
                      <li>• {isRTL ? 'شرطات (-) لكن ليس في البداية أو النهاية' : 'Hyphens (-) but not at start or end'}</li>
                      <li>• {isRTL ? 'على الأقل 3 أحرف' : 'At least 3 characters'}</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between mt-6">
          <Button
            variant="outline"
            onClick={prevStep}
            disabled={currentStep === 1}
            className="border-slate-600 text-gray-300 hover:bg-slate-800"
          >
            {isRTL ? (
              <>
                <ChevronRight className="h-4 w-4 ml-2" />
                {isRTL ? 'السابق' : 'Previous'}
              </>
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 mr-2" />
                Previous
              </>
            )}
          </Button>

          {currentStep < 3 ? (
            <Button
              onClick={nextStep}
              disabled={!isStepValid()}
              className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500"
            >
              {isRTL ? 'التالي' : 'Next'}
              {isRTL ? (
                <ChevronLeft className="h-4 w-4 mr-2" />
              ) : (
                <ChevronRight className="h-4 w-4 ml-2" />
              )}
            </Button>
          ) : (
            <Button
              onClick={() => createWebsiteMutation.mutate()}
              disabled={!isStepValid() || createWebsiteMutation.isPending}
              className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500"
            >
              {createWebsiteMutation.isPending ? (
                <>
                  <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {isRTL ? 'جاري الإنشاء...' : 'Creating...'}
                </>
              ) : (
                <>
                  <Sparkles className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                  {isRTL ? 'إنشاء المتجر' : 'Create Store'}
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
