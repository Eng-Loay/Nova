'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { Header } from '@/components/dashboard/header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { websiteApi, companyApi } from '@/lib/api';
import { getStoreDomainLabel, getStorePublicUrl } from '@/lib/store-subdomain';
import {
  Loader2,
  Save,
  Home,
  Info,
  Phone,
  Palette,
  Moon,
  Sun,
  Layers,
  Eye,
  Plus,
  Trash2,
  GripVertical,
  Upload,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Type,
  Layout,
  Sparkles,
  CheckCircle,
  Settings,
  PlusCircle,
  Edit3,
  X,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';

// Feature icons
const FEATURE_ICONS = [
  { value: 'truck', label: 'Shipping', icon: '🚚' },
  { value: 'shield', label: 'Security', icon: '🛡️' },
  { value: 'star', label: 'Quality', icon: '⭐' },
  { value: 'heart', label: 'Love', icon: '❤️' },
  { value: 'clock', label: 'Time', icon: '⏰' },
  { value: 'gift', label: 'Gift', icon: '🎁' },
  { value: 'percent', label: 'Discount', icon: '💰' },
  { value: 'headphones', label: 'Support', icon: '🎧' },
];

interface Feature {
  id: string;
  icon: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

interface Category {
  id: string;
  name: string;
  nameAr?: string;
  nameEn?: string;
  slug: string;
  description?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  icon?: string;
  sortOrder: number;
  isActive: boolean;
}

interface WebsiteSettings {
  id: string;
  companyId: string;
  template: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeMode: string;
  headingFont: string;
  bodyFont: string;
  heroTitleAr?: string;
  heroTitleEn?: string;
  heroSubtitleAr?: string;
  heroSubtitleEn?: string;
  heroButtonTextAr?: string;
  heroButtonTextEn?: string;
  heroButtonUrl?: string;
  heroImage?: string;
  features?: Feature[];
  aboutTitleAr?: string;
  aboutTitleEn?: string;
  aboutTextAr?: string;
  aboutTextEn?: string;
  ctaTitleAr?: string;
  ctaTitleEn?: string;
  ctaTextAr?: string;
  ctaTextEn?: string;
  ctaButtonTextAr?: string;
  ctaButtonTextEn?: string;
  ctaButtonUrl?: string;
  aboutPageTitleAr?: string;
  aboutPageTitleEn?: string;
  aboutPageContentAr?: string;
  aboutPageContentEn?: string;
  aboutPageImages?: string[];
  contactPhone?: string;
  contactEmail?: string;
  contactAddress?: string;
  contactAddressAr?: string;
  contactAddressEn?: string;
  businessHours?: any;
  socialLinks?: any;
  googleMapsUrl?: string;
  googleMapsEmbed?: string;
  isEnabled: boolean;
  isPublished: boolean;
  company?: any;
}

// Sidebar sections
const SECTIONS = [
  { id: 'home', labelAr: 'الصفحة الرئيسية', labelEn: 'Home Page', icon: Home },
  { id: 'about', labelAr: 'صفحة من نحن', labelEn: 'About Page', icon: Info },
  { id: 'contact', labelAr: 'صفحة التواصل', labelEn: 'Contact Page', icon: Phone },
  { id: 'design', labelAr: 'إعدادات التصميم', labelEn: 'Design Settings', icon: Palette },
  { id: 'theme', labelAr: 'الوضع المظلم / الفاتح', labelEn: 'Dark / Light Mode', icon: Moon },
  { id: 'domain', labelAr: 'النطاق المخصص', labelEn: 'Custom Domain', icon: Globe },
];

export default function EditWebsitePage() {
  const { toast } = useToast();
  const router = useRouter();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const isRTL = language === 'ar';

  const [activeSection, setActiveSection] = useState('home');
  const [hasChanges, setHasChanges] = useState(false);
  const [settings, setSettings] = useState<Partial<WebsiteSettings>>({});
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);

  // Fetch website settings
  const { data: websiteData, isLoading } = useQuery({
    queryKey: ['website-settings'],
    queryFn: async () => {
      const response = await websiteApi.getSettings();
      // Returns null if no website exists
      return response.data.data as WebsiteSettings | null;
    },
  });

  // Redirect to create page if no website exists
  useEffect(() => {
    if (!isLoading && websiteData === null) {
      router.push('/dashboard/website/create');
    }
  }, [isLoading, websiteData, router]);

  // Fetch categories
  const { data: categories = [], refetch: refetchCategories } = useQuery({
    queryKey: ['website-categories'],
    queryFn: async () => {
      const response = await websiteApi.getCategories();
      return response.data.data as Category[];
    },
  });

  // Fetch company
  const { data: company } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });


  // Initialize settings from fetched data
  useEffect(() => {
    if (websiteData) {
      setSettings(websiteData);
    }
  }, [websiteData]);

  // Update setting
  const updateSetting = <K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      const response = await websiteApi.updateSettings(settings);
      return response.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['website-settings'] });
      setHasChanges(false);
      toast({
        title: isRTL ? 'تم الحفظ بنجاح' : 'Saved successfully',
      });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: isRTL ? 'فشل الحفظ' : 'Save failed',
        description: error.response?.data?.error?.message,
      });
    },
  });

  // Publish mutation
  const publishMutation = useMutation({
    mutationFn: async (published: boolean) => {
      const response = await websiteApi.publish(published);
      return response.data.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['website-settings'] });
      toast({
        title: data.isPublished 
          ? (isRTL ? 'تم نشر الموقع' : 'Website published')
          : (isRTL ? 'تم إلغاء نشر الموقع' : 'Website unpublished'),
      });
    },
  });

  // Upload image mutation
  const uploadImageMutation = useMutation({
    mutationFn: async ({ file, type }: { file: File; type: 'hero' | 'about' }) => {
      const response = await websiteApi.uploadImage(file, type);
      return response.data.data;
    },
    onSuccess: (data, variables) => {
      if (variables.type === 'hero') {
        updateSetting('heroImage', data.url);
      }
      toast({
        title: isRTL ? 'تم رفع الصورة' : 'Image uploaded',
      });
    },
  });

  // Category mutations
  const createCategoryMutation = useMutation({
    mutationFn: async (data: Partial<Category>) => {
      const response = await websiteApi.createCategory(data);
      return response.data.data;
    },
    onSuccess: () => {
      refetchCategories();
      setShowCategoryModal(false);
      setEditingCategory(null);
      toast({ title: isRTL ? 'تم إنشاء التصنيف' : 'Category created' });
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Category> }) => {
      const response = await websiteApi.updateCategory(id, data);
      return response.data.data;
    },
    onSuccess: () => {
      refetchCategories();
      setShowCategoryModal(false);
      setEditingCategory(null);
      toast({ title: isRTL ? 'تم تحديث التصنيف' : 'Category updated' });
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: async (id: string) => {
      await websiteApi.deleteCategory(id);
    },
    onSuccess: () => {
      refetchCategories();
      toast({ title: isRTL ? 'تم حذف التصنيف' : 'Category deleted' });
    },
  });


  // Features management
  const addFeature = () => {
    const features = settings.features || [];
    const newFeature: Feature = {
      id: Date.now().toString(),
      icon: '⭐',
      titleAr: '',
      titleEn: '',
      descriptionAr: '',
      descriptionEn: '',
    };
    updateSetting('features', [...features, newFeature]);
  };

  const updateFeature = (id: string, field: keyof Feature, value: string) => {
    const features = (settings.features || []).map(f =>
      f.id === id ? { ...f, [field]: value } : f
    );
    updateSetting('features', features);
  };

  const removeFeature = (id: string) => {
    const features = (settings.features || []).filter(f => f.id !== id);
    updateSetting('features', features);
  };

  const moveFeature = (id: string, direction: 'up' | 'down') => {
    const features = [...(settings.features || [])];
    const index = features.findIndex(f => f.id === id);
    if (direction === 'up' && index > 0) {
      [features[index], features[index - 1]] = [features[index - 1], features[index]];
    } else if (direction === 'down' && index < features.length - 1) {
      [features[index], features[index + 1]] = [features[index + 1], features[index]];
    }
    updateSetting('features', features);
  };

  // Get image URL
  const getImageUrl = (path?: string) => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    return `${API_URL}${path}`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen" dir={isRTL ? 'rtl' : 'ltr'}>
      <Header
        title={isRTL ? 'تعديل الموقع' : 'Edit Website'}
        description={isRTL ? 'خصص موقعك الإلكتروني' : 'Customize your website'}
      />

      {/* Save Button in Header */}
      <div className="sticky top-0 z-30 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800 px-4 md:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            {hasChanges && (
              <span className="text-xs text-amber-400 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                {isRTL ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
              </span>
            )}
          </div>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !hasChanges}
            size="lg"
            className={`transition-all ${
              hasChanges 
                ? 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 shadow-lg shadow-blue-500/50' 
                : 'bg-slate-700 text-gray-400 cursor-not-allowed'
            }`}
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? 'ml-2' : 'mr-2'}`} />
                {isRTL ? 'جاري الحفظ...' : 'Saving...'}
              </>
            ) : (
              <>
                <Save className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                {isRTL ? 'حفظ التغييرات' : 'Save Changes'}
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="flex h-[calc(100vh-80px)]">
        {/* Sidebar */}
        <div className="w-64 bg-slate-900/50 border-r border-slate-800 p-4 overflow-y-auto hidden lg:block">
          <nav className="space-y-1">
            {SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeSection === section.id
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {isRTL ? section.labelAr : section.labelEn}
                </button>
              );
            })}
          </nav>

          {/* Preview Button */}
          <div className="mt-6 pt-6 border-t border-slate-800">
            {company?.slug && (
              <a
                href={getStorePublicUrl(company.slug)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <Eye className="h-4 w-4" />
                {isRTL ? 'معاينة الموقع' : 'Preview Website'}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* Publish Status */}
          <div className="mt-4 p-3 rounded-lg bg-slate-800/50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-gray-400">
                {isRTL ? 'حالة النشر' : 'Publish Status'}
              </span>
              <Switch
                checked={settings.isPublished}
                onCheckedChange={(checked) => publishMutation.mutate(checked)}
              />
            </div>
            <div className={`flex items-center gap-1 text-xs ${settings.isPublished ? 'text-green-400' : 'text-gray-500'}`}>
              <CheckCircle className="h-3 w-3" />
              {settings.isPublished 
                ? (isRTL ? 'الموقع منشور' : 'Website is live')
                : (isRTL ? 'الموقع غير منشور' : 'Website is not published')
              }
            </div>
          </div>
        </div>

        {/* Mobile Section Selector */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 z-50">
          <div className="flex overflow-x-auto p-2 gap-1">
            {SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id)}
                  className={`flex-shrink-0 flex flex-col items-center gap-1 px-3 py-2 rounded-lg text-xs ${
                    activeSection === section.id
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-400'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {isRTL ? section.labelAr : section.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 pb-24 lg:pb-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {/* Save Button (Always visible, floating) */}
            <div className="fixed bottom-20 lg:bottom-6 right-6 z-40">
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending || !hasChanges}
                className={`shadow-lg transition-all ${
                  hasChanges 
                    ? 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500' 
                    : 'bg-slate-700 text-gray-400 cursor-not-allowed'
                }`}
              >
                {saveMutation.isPending ? (
                  <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? 'ml-2' : 'mr-2'}`} />
                ) : (
                  <Save className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                )}
                {isRTL ? 'حفظ التغييرات' : 'Save Changes'}
              </Button>
            </div>

            {/* Home Page Section */}
            {activeSection === 'home' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <Home className="h-5 w-5 text-blue-400" />
                    {isRTL ? 'محتوى الصفحة الرئيسية' : 'Home Page Content'}
                  </h2>
                </div>

                {/* Hero Section */}
                <Card className="bg-slate-900/50 border-slate-800">
                  <CardHeader>
                    <CardTitle className="text-white flex items-center gap-2">
                      <Layout className="h-5 w-5 text-purple-400" />
                      {isRTL ? 'قسم الترحيب (Hero)' : 'Hero Section'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Tabs defaultValue="ar" className="w-full">
                      <TabsList className="bg-slate-800">
                        <TabsTrigger value="ar">عربي</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                      </TabsList>
                      <TabsContent value="ar" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'العنوان الرئيسي' : 'Main Title'}</Label>
                          <Input
                            value={settings.heroTitleAr || ''}
                            onChange={(e) => updateSetting('heroTitleAr', e.target.value)}
                            placeholder="مرحباً بكم في متجرنا"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'العنوان الفرعي' : 'Subtitle'}</Label>
                          <Textarea
                            value={settings.heroSubtitleAr || ''}
                            onChange={(e) => updateSetting('heroSubtitleAr', e.target.value)}
                            placeholder="نقدم لكم أفضل المنتجات"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'نص الزر' : 'Button Text'}</Label>
                          <Input
                            value={settings.heroButtonTextAr || ''}
                            onChange={(e) => updateSetting('heroButtonTextAr', e.target.value)}
                            placeholder="تصفح المنتجات"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                      </TabsContent>
                      <TabsContent value="en" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Main Title</Label>
                          <Input
                            value={settings.heroTitleEn || ''}
                            onChange={(e) => updateSetting('heroTitleEn', e.target.value)}
                            placeholder="Welcome to our store"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Subtitle</Label>
                          <Textarea
                            value={settings.heroSubtitleEn || ''}
                            onChange={(e) => updateSetting('heroSubtitleEn', e.target.value)}
                            placeholder="We offer the best products"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Button Text</Label>
                          <Input
                            value={settings.heroButtonTextEn || ''}
                            onChange={(e) => updateSetting('heroButtonTextEn', e.target.value)}
                            placeholder="Browse Products"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                      </TabsContent>
                    </Tabs>

                    {/* Hero Image */}
                    <div className="space-y-2">
                      <Label className="text-gray-300">{isRTL ? 'صورة الخلفية' : 'Background Image'}</Label>
                      <div className="flex items-start gap-4">
                        <div className="relative w-48 h-28 rounded-xl overflow-hidden bg-slate-800 border border-slate-700">
                          {settings.heroImage ? (
                            <Image
                              src={getImageUrl(settings.heroImage) || ''}
                              alt="Hero"
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <ImageIcon className="h-8 w-8 text-gray-600" />
                            </div>
                          )}
                        </div>
                        <div>
                          <input
                            type="file"
                            id="hero-image"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) uploadImageMutation.mutate({ file, type: 'hero' });
                            }}
                          />
                          <label htmlFor="hero-image">
                            <Button type="button" variant="outline" className="cursor-pointer border-slate-600" asChild>
                              <span>
                                {uploadImageMutation.isPending ? (
                                  <Loader2 className={`h-4 w-4 animate-spin ${isRTL ? 'ml-2' : 'mr-2'}`} />
                                ) : (
                                  <Upload className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                                )}
                                {isRTL ? 'رفع صورة' : 'Upload Image'}
                              </span>
                            </Button>
                          </label>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Features Section */}
                <Card className="bg-slate-900/50 border-slate-800">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-white flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-amber-400" />
                        {isRTL ? 'المميزات' : 'Features'}
                      </CardTitle>
                      <Button
                        onClick={addFeature}
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-500"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                    <CardDescription>
                      {isRTL ? 'أضف المميزات التي تظهر في الصفحة الرئيسية' : 'Add features to display on the home page'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {(settings.features || []).length === 0 ? (
                      <div className="text-center py-8 text-gray-500">
                        <Sparkles className="h-12 w-12 mx-auto mb-3 opacity-50" />
                        <p>{isRTL ? 'لا توجد مميزات بعد' : 'No features yet'}</p>
                        <Button onClick={addFeature} variant="outline" size="sm" className="mt-3 border-slate-600">
                          <Plus className="h-4 w-4 mr-2" />
                          {isRTL ? 'إضافة ميزة' : 'Add Feature'}
                        </Button>
                      </div>
                    ) : (
                      (settings.features || []).map((feature, index) => (
                        <div key={feature.id} className="p-4 rounded-xl bg-slate-800/50 border border-slate-700 space-y-4">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <GripVertical className="h-4 w-4 text-gray-500" />
                              <span className="text-sm text-gray-400">#{index + 1}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => moveFeature(feature.id, 'up')}
                                disabled={index === 0}
                              >
                                <ChevronUp className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => moveFeature(feature.id, 'down')}
                                disabled={index === (settings.features?.length || 0) - 1}
                              >
                                <ChevronDown className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                                onClick={() => removeFeature(feature.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>

                          {/* Icon Selector */}
                          <div className="flex gap-2 flex-wrap">
                            {FEATURE_ICONS.map((iconOpt) => (
                              <button
                                key={iconOpt.value}
                                onClick={() => updateFeature(feature.id, 'icon', iconOpt.icon)}
                                className={`w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-all ${
                                  feature.icon === iconOpt.icon
                                    ? 'bg-blue-500/20 ring-2 ring-blue-500'
                                    : 'bg-slate-700 hover:bg-slate-600'
                                }`}
                              >
                                {iconOpt.icon}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label className="text-gray-300 text-xs">العنوان (عربي)</Label>
                              <Input
                                value={feature.titleAr}
                                onChange={(e) => updateFeature(feature.id, 'titleAr', e.target.value)}
                                placeholder="شحن مجاني"
                                className="bg-slate-700 border-slate-600 text-white text-sm"
                                dir="rtl"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-gray-300 text-xs">Title (English)</Label>
                              <Input
                                value={feature.titleEn}
                                onChange={(e) => updateFeature(feature.id, 'titleEn', e.target.value)}
                                placeholder="Free Shipping"
                                className="bg-slate-700 border-slate-600 text-white text-sm"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-gray-300 text-xs">الوصف (عربي)</Label>
                              <Input
                                value={feature.descriptionAr}
                                onChange={(e) => updateFeature(feature.id, 'descriptionAr', e.target.value)}
                                placeholder="على جميع الطلبات"
                                className="bg-slate-700 border-slate-600 text-white text-sm"
                                dir="rtl"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-gray-300 text-xs">Description (English)</Label>
                              <Input
                                value={feature.descriptionEn}
                                onChange={(e) => updateFeature(feature.id, 'descriptionEn', e.target.value)}
                                placeholder="On all orders"
                                className="bg-slate-700 border-slate-600 text-white text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                {/* About Preview & CTA */}
                <Card className="bg-slate-900/50 border-slate-800">
                  <CardHeader>
                    <CardTitle className="text-white flex items-center gap-2">
                      <Info className="h-5 w-5 text-emerald-400" />
                      {isRTL ? 'قسم من نحن (معاينة)' : 'About Section (Preview)'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Tabs defaultValue="ar" className="w-full">
                      <TabsList className="bg-slate-800">
                        <TabsTrigger value="ar">عربي</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                      </TabsList>
                      <TabsContent value="ar" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'العنوان' : 'Title'}</Label>
                          <Input
                            value={settings.aboutTitleAr || ''}
                            onChange={(e) => updateSetting('aboutTitleAr', e.target.value)}
                            placeholder="من نحن"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'النص' : 'Text'}</Label>
                          <Textarea
                            value={settings.aboutTextAr || ''}
                            onChange={(e) => updateSetting('aboutTextAr', e.target.value)}
                            placeholder="نبذة مختصرة عن شركتكم..."
                            className="bg-slate-800 border-slate-700 text-white min-h-[100px]"
                            dir="rtl"
                          />
                        </div>
                      </TabsContent>
                      <TabsContent value="en" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Title</Label>
                          <Input
                            value={settings.aboutTitleEn || ''}
                            onChange={(e) => updateSetting('aboutTitleEn', e.target.value)}
                            placeholder="About Us"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Text</Label>
                          <Textarea
                            value={settings.aboutTextEn || ''}
                            onChange={(e) => updateSetting('aboutTextEn', e.target.value)}
                            placeholder="Brief description about your company..."
                            className="bg-slate-800 border-slate-700 text-white min-h-[100px]"
                          />
                        </div>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>

                {/* CTA Section */}
                <Card className="bg-slate-900/50 border-slate-800">
                  <CardHeader>
                    <CardTitle className="text-white flex items-center gap-2">
                      <Type className="h-5 w-5 text-pink-400" />
                      {isRTL ? 'قسم الدعوة للإجراء (CTA)' : 'Call to Action Section'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Tabs defaultValue="ar" className="w-full">
                      <TabsList className="bg-slate-800">
                        <TabsTrigger value="ar">عربي</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                      </TabsList>
                      <TabsContent value="ar" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'العنوان' : 'Title'}</Label>
                          <Input
                            value={settings.ctaTitleAr || ''}
                            onChange={(e) => updateSetting('ctaTitleAr', e.target.value)}
                            placeholder="هل أنت مستعد للبدء؟"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'النص' : 'Text'}</Label>
                          <Textarea
                            value={settings.ctaTextAr || ''}
                            onChange={(e) => updateSetting('ctaTextAr', e.target.value)}
                            placeholder="تصفح منتجاتنا الآن"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'نص الزر' : 'Button Text'}</Label>
                          <Input
                            value={settings.ctaButtonTextAr || ''}
                            onChange={(e) => updateSetting('ctaButtonTextAr', e.target.value)}
                            placeholder="تسوق الآن"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                      </TabsContent>
                      <TabsContent value="en" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Title</Label>
                          <Input
                            value={settings.ctaTitleEn || ''}
                            onChange={(e) => updateSetting('ctaTitleEn', e.target.value)}
                            placeholder="Ready to get started?"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Text</Label>
                          <Textarea
                            value={settings.ctaTextEn || ''}
                            onChange={(e) => updateSetting('ctaTextEn', e.target.value)}
                            placeholder="Browse our products now"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Button Text</Label>
                          <Input
                            value={settings.ctaButtonTextEn || ''}
                            onChange={(e) => updateSetting('ctaButtonTextEn', e.target.value)}
                            placeholder="Shop Now"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                      </TabsContent>
                    </Tabs>
                    <div className="space-y-2">
                      <Label className="text-gray-300">{isRTL ? 'رابط الزر' : 'Button URL'}</Label>
                      <Input
                        value={settings.ctaButtonUrl || ''}
                        onChange={(e) => updateSetting('ctaButtonUrl', e.target.value)}
                        placeholder="/catalog"
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* About Page Section */}
            {activeSection === 'about' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Info className="h-5 w-5 text-emerald-400" />
                  {isRTL ? 'صفحة من نحن' : 'About Page'}
                </h2>

                <Card className="bg-slate-900/50 border-slate-800">
                  <CardContent className="p-6 space-y-4">
                    <Tabs defaultValue="ar" className="w-full">
                      <TabsList className="bg-slate-800">
                        <TabsTrigger value="ar">عربي</TabsTrigger>
                        <TabsTrigger value="en">English</TabsTrigger>
                      </TabsList>
                      <TabsContent value="ar" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'عنوان الصفحة' : 'Page Title'}</Label>
                          <Input
                            value={settings.aboutPageTitleAr || ''}
                            onChange={(e) => updateSetting('aboutPageTitleAr', e.target.value)}
                            placeholder="من نحن"
                            className="bg-slate-800 border-slate-700 text-white"
                            dir="rtl"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">{isRTL ? 'المحتوى' : 'Content'}</Label>
                          <Textarea
                            value={settings.aboutPageContentAr || ''}
                            onChange={(e) => updateSetting('aboutPageContentAr', e.target.value)}
                            placeholder="اكتب محتوى صفحة من نحن هنا..."
                            className="bg-slate-800 border-slate-700 text-white min-h-[300px]"
                            dir="rtl"
                          />
                        </div>
                      </TabsContent>
                      <TabsContent value="en" className="space-y-4 mt-4">
                        <div className="space-y-2">
                          <Label className="text-gray-300">Page Title</Label>
                          <Input
                            value={settings.aboutPageTitleEn || ''}
                            onChange={(e) => updateSetting('aboutPageTitleEn', e.target.value)}
                            placeholder="About Us"
                            className="bg-slate-800 border-slate-700 text-white"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-gray-300">Content</Label>
                          <Textarea
                            value={settings.aboutPageContentEn || ''}
                            onChange={(e) => updateSetting('aboutPageContentEn', e.target.value)}
                            placeholder="Write your about page content here..."
                            className="bg-slate-800 border-slate-700 text-white min-h-[300px]"
                          />
                        </div>
                      </TabsContent>
                    </Tabs>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Contact Page Section */}
            {activeSection === 'contact' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Phone className="h-5 w-5 text-blue-400" />
                  {isRTL ? 'صفحة التواصل' : 'Contact Page'}
                </h2>

                <Card className="bg-slate-900/50 border-slate-800">
                  <CardContent className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'رقم الهاتف' : 'Phone Number'}</Label>
                        <Input
                          value={settings.contactPhone || ''}
                          onChange={(e) => updateSetting('contactPhone', e.target.value)}
                          placeholder="+201234567890"
                          className="bg-slate-800 border-slate-700 text-white"
                          dir="ltr"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'البريد الإلكتروني' : 'Email'}</Label>
                        <Input
                          value={settings.contactEmail || ''}
                          onChange={(e) => updateSetting('contactEmail', e.target.value)}
                          placeholder="contact@example.com"
                          className="bg-slate-800 border-slate-700 text-white"
                        />
                      </div>
                    </div>

                    <Tabs defaultValue="ar" className="w-full">
                      <TabsList className="bg-slate-800">
                        <TabsTrigger value="ar">العنوان (عربي)</TabsTrigger>
                        <TabsTrigger value="en">Address (English)</TabsTrigger>
                      </TabsList>
                      <TabsContent value="ar" className="space-y-2 mt-4">
                        <Textarea
                          value={settings.contactAddressAr || ''}
                          onChange={(e) => updateSetting('contactAddressAr', e.target.value)}
                          placeholder="العنوان بالعربية"
                          className="bg-slate-800 border-slate-700 text-white"
                          dir="rtl"
                        />
                      </TabsContent>
                      <TabsContent value="en" className="space-y-2 mt-4">
                        <Textarea
                          value={settings.contactAddressEn || ''}
                          onChange={(e) => updateSetting('contactAddressEn', e.target.value)}
                          placeholder="Address in English"
                          className="bg-slate-800 border-slate-700 text-white"
                        />
                      </TabsContent>
                    </Tabs>

                    <div className="space-y-2">
                      <Label className="text-gray-300">{isRTL ? 'رابط خرائط جوجل' : 'Google Maps URL'}</Label>
                      <Input
                        value={settings.googleMapsUrl || ''}
                        onChange={(e) => updateSetting('googleMapsUrl', e.target.value)}
                        placeholder="https://maps.google.com/..."
                        className="bg-slate-800 border-slate-700 text-white"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-gray-300">{isRTL ? 'كود تضمين خرائط جوجل' : 'Google Maps Embed Code'}</Label>
                      <Textarea
                        value={settings.googleMapsEmbed || ''}
                        onChange={(e) => updateSetting('googleMapsEmbed', e.target.value)}
                        placeholder='<iframe src="https://www.google.com/maps/embed?..."'
                        className="bg-slate-800 border-slate-700 text-white font-mono text-sm"
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Design Settings Section */}
            {activeSection === 'design' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Palette className="h-5 w-5 text-pink-400" />
                  {isRTL ? 'إعدادات التصميم' : 'Design Settings'}
                </h2>

                <Card className="bg-slate-900/50 border-slate-800">
                  <CardContent className="p-6 space-y-6">
                    {/* Color Preview */}
                    <div 
                      className="h-24 rounded-xl flex items-center justify-center relative overflow-hidden"
                      style={{ 
                        background: `linear-gradient(135deg, ${settings.primaryColor} 0%, ${settings.secondaryColor} 100%)` 
                      }}
                    >
                      <p className="text-white font-bold drop-shadow-lg">{isRTL ? 'معاينة الألوان' : 'Color Preview'}</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'اللون الأساسي' : 'Primary Color'}</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={settings.primaryColor || '#3B82F6'}
                            onChange={(e) => updateSetting('primaryColor', e.target.value)}
                            className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                          />
                          <Input
                            value={settings.primaryColor || '#3B82F6'}
                            onChange={(e) => updateSetting('primaryColor', e.target.value)}
                            className="bg-slate-800 border-slate-700 text-white font-mono"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'اللون الثانوي' : 'Secondary Color'}</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={settings.secondaryColor || '#10B981'}
                            onChange={(e) => updateSetting('secondaryColor', e.target.value)}
                            className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                          />
                          <Input
                            value={settings.secondaryColor || '#10B981'}
                            onChange={(e) => updateSetting('secondaryColor', e.target.value)}
                            className="bg-slate-800 border-slate-700 text-white font-mono"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'لون التمييز' : 'Accent Color'}</Label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={settings.accentColor || '#F59E0B'}
                            onChange={(e) => updateSetting('accentColor', e.target.value)}
                            className="w-10 h-10 rounded-lg cursor-pointer border-2 border-slate-600"
                          />
                          <Input
                            value={settings.accentColor || '#F59E0B'}
                            onChange={(e) => updateSetting('accentColor', e.target.value)}
                            className="bg-slate-800 border-slate-700 text-white font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'خط العناوين' : 'Heading Font'}</Label>
                        <select
                          value={settings.headingFont || 'Cairo'}
                          onChange={(e) => updateSetting('headingFont', e.target.value)}
                          className="w-full bg-slate-800 border border-slate-700 rounded-md text-white px-3 py-2"
                        >
                          <option value="Cairo">Cairo</option>
                          <option value="Tajawal">Tajawal</option>
                          <option value="Almarai">Almarai</option>
                          <option value="Inter">Inter</option>
                          <option value="Poppins">Poppins</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-gray-300">{isRTL ? 'خط النص' : 'Body Font'}</Label>
                        <select
                          value={settings.bodyFont || 'Cairo'}
                          onChange={(e) => updateSetting('bodyFont', e.target.value)}
                          className="w-full bg-slate-800 border border-slate-700 rounded-md text-white px-3 py-2"
                        >
                          <option value="Cairo">Cairo</option>
                          <option value="Tajawal">Tajawal</option>
                          <option value="Almarai">Almarai</option>
                          <option value="Inter">Inter</option>
                          <option value="Poppins">Poppins</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-gray-300">{isRTL ? 'القالب' : 'Template'}</Label>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {['modern', 'minimal', 'bold', 'elegant'].map((template) => (
                          <button
                            key={template}
                            onClick={() => updateSetting('template', template)}
                            className={`p-4 rounded-xl border-2 text-center transition-all ${
                              settings.template === template
                                ? 'border-blue-500 bg-blue-500/10'
                                : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
                            }`}
                          >
                            <span className="text-white capitalize">{template}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Theme Mode Section */}
            {activeSection === 'theme' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Moon className="h-5 w-5 text-indigo-400" />
                  {isRTL ? 'الوضع المظلم / الفاتح' : 'Dark / Light Mode'}
                </h2>

                <Card className="bg-slate-900/50 border-slate-800">
                  <CardContent className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[
                        { value: 'light', labelAr: 'فاتح', labelEn: 'Light', icon: Sun },
                        { value: 'dark', labelAr: 'مظلم', labelEn: 'Dark', icon: Moon },
                        { value: 'auto', labelAr: 'تلقائي', labelEn: 'Auto (System)', icon: Settings },
                      ].map((mode) => {
                        const Icon = mode.icon;
                        return (
                          <button
                            key={mode.value}
                            onClick={() => updateSetting('themeMode', mode.value)}
                            className={`p-6 rounded-xl border-2 transition-all ${
                              settings.themeMode === mode.value
                                ? 'border-blue-500 bg-blue-500/10'
                                : 'border-slate-700 bg-slate-800/50 hover:border-slate-600'
                            }`}
                          >
                            <Icon className={`h-8 w-8 mx-auto mb-3 ${
                              settings.themeMode === mode.value ? 'text-blue-400' : 'text-gray-400'
                            }`} />
                            <p className="text-white font-medium">
                              {isRTL ? mode.labelAr : mode.labelEn}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-4 bg-slate-800/30 rounded-xl">
                      <p className="text-gray-400 text-sm">
                        {isRTL 
                          ? 'ملاحظة: إذا اخترت "تلقائي"، سيتم احترام إعدادات النظام للزائر. يمكن للزوار أيضًا تبديل الوضع من الموقع.'
                          : 'Note: If you choose "Auto", the visitor\'s system preference will be respected. Visitors can also toggle the mode from the website.'
                        }
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Custom Domain Section */}
            {activeSection === 'domain' && (
              <div className="space-y-6">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <Globe className="h-5 w-5 text-cyan-400" />
                  {isRTL ? 'ربط نطاق مخصص' : 'Connect Custom Domain'}
                </h2>

                <Card className="bg-slate-900/50 border-slate-800">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20">
                          <Globe className="h-6 w-6 text-cyan-400" />
                        </div>
                        <div>
                          <CardTitle className="text-white flex items-center gap-2">
                            {isRTL ? 'نطاقك المخصص' : 'Your Custom Domain'}
                            <span className="px-2 py-0.5 text-xs rounded-full bg-amber-500/20 text-amber-400 font-medium">
                              {isRTL ? 'قريباً' : 'Coming Soon'}
                            </span>
                          </CardTitle>
                          <CardDescription>
                            {isRTL ? 'اربط نطاقك الخاص بموقعك' : 'Connect your own domain to your website'}
                          </CardDescription>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    {/* Current Domain */}
                    <div className="p-4 rounded-xl bg-slate-800/50 border border-slate-700">
                      <Label className="text-gray-400 text-sm">
                        {isRTL ? 'نطاقك الحالي' : 'Your Current Domain'}
                      </Label>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex-1 p-3 rounded-lg bg-slate-900 border border-slate-700">
                          <code className="text-cyan-400 text-lg">
                            {getStoreDomainLabel(company?.slug || 'your-store')}
                          </code>
                        </div>
                        <Button
                          variant="outline"
                          size="icon"
                          className="border-slate-600 h-12 w-12"
                          onClick={() => {
                            navigator.clipboard.writeText(getStorePublicUrl(company?.slug || 'your-store'));
                            toast({
                              title: isRTL ? 'تم نسخ الرابط' : 'Link copied',
                            });
                          }}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Coming Soon Notice */}
                    <div className="p-6 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border border-cyan-500/20">
                      <div className="flex items-start gap-4">
                        <div className="p-3 rounded-xl bg-cyan-500/20">
                          <Sparkles className="h-6 w-6 text-cyan-400" />
                        </div>
                        <div className="space-y-3">
                          <h3 className="text-lg font-semibold text-white">
                            {isRTL ? 'ميزة قادمة قريباً!' : 'Coming Soon!'}
                          </h3>
                          <p className="text-gray-400">
                            {isRTL 
                              ? 'قريباً ستتمكن من ربط نطاقك المخصص (مثل example.com) بموقعك. سنقوم بتثبيت شهادة SSL تلقائياً.'
                              : 'Soon you will be able to connect your custom domain (like example.com) to your website. We will automatically install an SSL certificate.'}
                          </p>
                          <div className="space-y-2">
                            <p className="text-sm text-gray-500 flex items-center gap-2">
                              <CheckCircle className="h-4 w-4 text-cyan-400" />
                              {isRTL ? 'ربط نطاق مخصص' : 'Connect custom domain'}
                            </p>
                            <p className="text-sm text-gray-500 flex items-center gap-2">
                              <CheckCircle className="h-4 w-4 text-cyan-400" />
                              {isRTL ? 'شهادة SSL مجانية' : 'Free SSL certificate'}
                            </p>
                            <p className="text-sm text-gray-500 flex items-center gap-2">
                              <CheckCircle className="h-4 w-4 text-cyan-400" />
                              {isRTL ? 'إعداد DNS تلقائي' : 'Automatic DNS setup'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Disabled Form Preview */}
                    <div className="space-y-4 opacity-50 pointer-events-none">
                      <div className="space-y-2">
                        <Label className="text-gray-300">
                          {isRTL ? 'اسم النطاق المخصص' : 'Custom Domain Name'}
                        </Label>
                        <Input
                          disabled
                          placeholder="example.com"
                          className="bg-slate-800 border-slate-700 text-white"
                        />
                      </div>
                      <Button
                        disabled
                        className="w-full bg-cyan-600 hover:bg-cyan-500"
                      >
                        <Globe className={`h-4 w-4 ${isRTL ? 'ml-2' : 'mr-2'}`} />
                        {isRTL ? 'ربط النطاق' : 'Connect Domain'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Category Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <Card className="bg-slate-900 border-slate-800 w-full max-w-lg">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-white">
                  {editingCategory 
                    ? (isRTL ? 'تعديل التصنيف' : 'Edit Category')
                    : (isRTL ? 'إضافة تصنيف جديد' : 'Add New Category')
                  }
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setShowCategoryModal(false);
                    setEditingCategory(null);
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  const data = {
                    nameAr: formData.get('nameAr') as string,
                    nameEn: formData.get('nameEn') as string,
                    slug: formData.get('slug') as string,
                    descriptionAr: formData.get('descriptionAr') as string,
                    descriptionEn: formData.get('descriptionEn') as string,
                    icon: formData.get('icon') as string,
                  };

                  if (editingCategory) {
                    updateCategoryMutation.mutate({ id: editingCategory.id, data });
                  } else {
                    createCategoryMutation.mutate(data);
                  }
                }}
                className="space-y-4"
              >
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300">الاسم (عربي)</Label>
                    <Input
                      name="nameAr"
                      defaultValue={editingCategory?.nameAr || ''}
                      placeholder="التصنيف"
                      className="bg-slate-800 border-slate-700 text-white"
                      dir="rtl"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300">Name (English)</Label>
                    <Input
                      name="nameEn"
                      defaultValue={editingCategory?.nameEn || ''}
                      placeholder="Category"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-gray-300">Slug</Label>
                  <Input
                    name="slug"
                    defaultValue={editingCategory?.slug || ''}
                    placeholder="category-slug"
                    className="bg-slate-800 border-slate-700 text-white font-mono"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-gray-300">{isRTL ? 'الأيقونة' : 'Icon'}</Label>
                  <Input
                    name="icon"
                    defaultValue={editingCategory?.icon || ''}
                    placeholder="📦"
                    className="bg-slate-800 border-slate-700 text-white text-center text-2xl"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-gray-300">الوصف (عربي)</Label>
                    <Textarea
                      name="descriptionAr"
                      defaultValue={editingCategory?.descriptionAr || ''}
                      placeholder="وصف التصنيف"
                      className="bg-slate-800 border-slate-700 text-white"
                      dir="rtl"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-gray-300">Description (English)</Label>
                    <Textarea
                      name="descriptionEn"
                      defaultValue={editingCategory?.descriptionEn || ''}
                      placeholder="Category description"
                      className="bg-slate-800 border-slate-700 text-white"
                    />
                  </div>
                </div>

                <div className="flex gap-3 justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowCategoryModal(false);
                      setEditingCategory(null);
                    }}
                    className="border-slate-600"
                  >
                    {isRTL ? 'إلغاء' : 'Cancel'}
                  </Button>
                  <Button
                    type="submit"
                    disabled={createCategoryMutation.isPending || updateCategoryMutation.isPending}
                    className="bg-blue-600 hover:bg-blue-500"
                  >
                    {(createCategoryMutation.isPending || updateCategoryMutation.isPending) && (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    )}
                    {editingCategory 
                      ? (isRTL ? 'تحديث' : 'Update')
                      : (isRTL ? 'إنشاء' : 'Create')
                    }
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

    </div>
  );
}







