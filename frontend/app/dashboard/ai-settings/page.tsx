'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { companyApi, knowledgeBaseApi } from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { useAuthStore } from '@/stores/auth.store';
import { useLanguageStore } from '@/stores/language.store';
import { businessTypes, botGoalTypes, getCategoriesByType } from '@/lib/business-categories';
import {
  Loader2,
  Save,
  Bot,
  Building2,
  Target,
  Sparkles,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  AlertCircle,
  Globe,
  Languages,
  MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Language options
const languageOptions = [
  { value: 'ar', labelAr: 'العربية', labelEn: 'Arabic', icon: '🇪🇬' },
  { value: 'en', labelAr: 'الإنجليزية', labelEn: 'English', icon: '🇺🇸' },
  { value: 'fr', labelAr: 'الفرنسية', labelEn: 'French', icon: '🇫🇷' },
  { value: 'de', labelAr: 'الألمانية', labelEn: 'German', icon: '🇩🇪' },
  { value: 'es', labelAr: 'الإسبانية', labelEn: 'Spanish', icon: '🇪🇸' },
  { value: 'other', labelAr: 'أخرى', labelEn: 'Other', icon: '🌍' },
];

// Arabic style options
const arabicStyleOptions = [
  { value: 'colloquial', labelAr: 'العامية المصرية', labelEn: 'Egyptian Colloquial (عامية)', icon: '💬' },
  { value: 'formal', labelAr: 'العربية الفصحى', labelEn: 'Formal Arabic (فصحى)', icon: '📝' },
];

export default function AISettingsPage() {
  const { toast } = useToast();
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const queryClient = useQueryClient();
  const router = useRouter();

  // Form State
  const [botName, setBotName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const [botGoalType, setBotGoalType] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['ar']);
  const [customLanguage, setCustomLanguage] = useState('');
  const [arabicStyle, setArabicStyle] = useState('colloquial');
  const [isSaving, setIsSaving] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // Fetch company data
  const { data: company, isLoading } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  // Fetch knowledge base count
  const { data: knowledgeBaseData } = useQuery({
    queryKey: ['knowledge-base'],
    queryFn: async () => {
      const response = await knowledgeBaseApi.list({ limit: 1 });
      return response.data.data;
    },
  });

  const hasKnowledgeBase = knowledgeBaseData && knowledgeBaseData.length > 0;

  // Update form when company data loads
  useEffect(() => {
    if (company) {
      setBotName(company.botName || '');
      setBusinessType(company.businessType || '');
      setBusinessCategory(company.businessCategory || '');
      setBotGoalType(company.botGoalType || '');
      
      // Parse language settings - support multiple languages
      if (company.botLanguages) {
        try {
          const langs = JSON.parse(company.botLanguages);
          if (Array.isArray(langs) && langs.length > 0) {
            // Filter valid languages and separate custom ones
            const validLangs = langs.filter(lang => 
              languageOptions.find(l => l.value === lang)
            );
            const customLangs = langs.filter(lang => 
              !languageOptions.find(l => l.value === lang)
            );
            
            if (validLangs.length > 0) {
              setSelectedLanguages(validLangs);
            } else {
              setSelectedLanguages(['ar']); // Default fallback
            }
            
            // Handle custom languages (if any)
            if (customLangs.length > 0) {
              setCustomLanguage(customLangs.join(', '));
            }
          } else {
            setSelectedLanguages(['ar']);
          }
        } catch (e) {
          setSelectedLanguages(['ar']);
        }
      } else {
        setSelectedLanguages(['ar']);
      }
      
      // Set Arabic style
      if (company.botLanguageStyle) {
        setArabicStyle(company.botLanguageStyle);
      }

      // Check if category is custom (not in predefined list)
      if (company.businessType && company.businessCategory) {
        const categories = getCategoriesByType(company.businessType);
        const isCustom = !categories.find(c => c.value === company.businessCategory);
        if (isCustom) {
          setCustomCategory(company.businessCategory);
          setBusinessCategory('other');
        }
      }
    }
  }, [company]);

  // Reset category when business type changes
  useEffect(() => {
    if (businessType && company?.businessType !== businessType) {
      setBusinessCategory('');
      setCustomCategory('');
    }
  }, [businessType, company?.businessType]);

  // Get categories for selected business type with "Other" option
  const getCategories = () => {
  const categories = getCategoriesByType(businessType);
    return [
      ...categories,
      { value: 'other', labelAr: 'أخرى (حدد بنفسك)', labelEn: 'Other (Specify)' }
    ];
  };

  const categories = getCategories();

  // Determine effective category
  const effectiveCategory = businessCategory === 'other' ? customCategory : businessCategory;

  // Check if form is complete
  const isFormComplete = botName.trim() && 
    businessType && 
    (businessCategory && (businessCategory !== 'other' || customCategory.trim())) && 
    botGoalType &&
    selectedLanguages.length > 0;

  // Create Knowledge Base entry from settings
  const createKnowledgeBase = async () => {
    try {
      const selectedType = businessTypes.find(t => t.value === businessType);
      const selectedCat = getCategoriesByType(businessType).find(c => c.value === effectiveCategory);
      const selectedGoal = botGoalTypes.find(g => g.value === botGoalType);

      const businessTypeName = language === 'ar' ? selectedType?.labelAr : selectedType?.labelEn;
      const categoryName = businessCategory === 'other' ? customCategory : 
        (language === 'ar' ? selectedCat?.labelAr : selectedCat?.labelEn);
      const goalName = language === 'ar' ? selectedGoal?.labelAr : selectedGoal?.labelEn;

      // Determine language names (multiple languages)
      const langNames = selectedLanguages.map(langValue => {
        const langOption = languageOptions.find(l => l.value === langValue);
        return language === 'ar' ? (langOption?.labelAr || langValue) : (langOption?.labelEn || langValue);
      });
      if (customLanguage.trim()) {
        langNames.push(customLanguage);
      }
      const langName = langNames.join(', ');

      // Determine style name (only for Arabic)
      const styleName = selectedLanguages.includes('ar') ? 
        (arabicStyle === 'colloquial' ? 'العامية المصرية' : 'العربية الفصحى') : '';

      const content = language === 'ar' ? 
        `## معلومات الشركة الأساسية

**اسم البوت:** ${botName}
**نوع النشاط:** ${businessTypeName || businessType}
**تخصص النشاط:** ${categoryName || effectiveCategory}
**هدف البوت:** ${goalName || botGoalType}
**لغة التواصل:** ${langName}${styleName ? ` (${styleName})` : ''}

---

هذا البوت مخصص لـ${goalName === 'مبيعات' ? 'مساعدة العملاء في الشراء وإتمام الطلبات' : 'الرد على الأسئلة والاستفسارات وحل المشاكل'}.

يجب أن يرد البوت فقط على الأسئلة المتعلقة بـ${categoryName || effectiveCategory} في مجال ${businessTypeName || businessType}.
أي سؤال خارج هذا النطاق يجب أن يُوجّه العميل للتواصل مع الدعم أو يُبلغ بأن هذا خارج نطاق الخدمة.

**قاعدة مهمة:** عند سؤال العميل عن اسم البوت، يجب الرد بـ"${botName}" فقط.
` : 
        `## Basic Company Information

**Bot Name:** ${botName}
**Business Type:** ${businessTypeName || businessType}
**Business Category:** ${categoryName || effectiveCategory}
**Bot Goal:** ${goalName || botGoalType}
**Communication Language:** ${langName}${styleName ? ` (${styleName})` : ''}

---

This bot is designed to ${goalName === 'Sales' ? 'help customers with purchases and completing orders' : 'answer questions, inquiries and solve problems'}.

The bot should only respond to questions related to ${categoryName || effectiveCategory} in the ${businessTypeName || businessType} field.
Any question outside this scope should direct the customer to contact support or inform them that this is outside the service scope.

**Important Rule:** When asked about the bot's name, respond with "${botName}" only.
`;

      await knowledgeBaseApi.create({
        title: language === 'ar' ? 'معلومات الشركة الأساسية' : 'Basic Company Information',
        content,
        category: language === 'ar' ? 'إعدادات' : 'Settings',
        priority: 100, // High priority
      });

      return true;
    } catch (error) {
      console.error('Error creating knowledge base:', error);
      return false;
    }
  };

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      // Determine the effective values
      const finalCategory = businessCategory === 'other' ? customCategory.trim() : businessCategory;
      
      // Combine selected languages with custom language if provided
      const finalLanguages = [...selectedLanguages];
      if (customLanguage.trim()) {
        // Split custom language by comma and add each
        const customLangs = customLanguage.split(',').map(l => l.trim()).filter(l => l);
        finalLanguages.push(...customLangs);
      }

      // إذا كان هدف البوت "المبيعات"، قم بتعيين businessType إلى 'ecommerce' تلقائياً
      const finalBusinessType = botGoalType === 'sales' ? 'ecommerce' : businessType;

      return companyApi.updateAISettings(user?.companyId!, {
        botName: botName.trim(),
        businessType: finalBusinessType,
        businessCategory: finalCategory,
        botGoalType,
        botLanguages: finalLanguages,
        botLanguageStyle: selectedLanguages.includes('ar') ? arabicStyle : 'formal',
        isAIConfigured: true,
        // Keep audio settings always enabled
        enableAudioReceive: true,
        enableSpeechToText: true,
        enableAudioResponses: true,
      });
    },
    onSuccess: async () => {
      // Create or update knowledge base entry
      await createKnowledgeBase();
      
      queryClient.invalidateQueries({ queryKey: ['company'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      setShowSuccessModal(true);
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'فشل حفظ الإعدادات' : 'Failed to save settings',
        description: error.response?.data?.error?.message,
      });
    },
  });

  const handleSave = async () => {
    if (!isFormComplete) {
      toast({
        variant: 'destructive',
        title: language === 'ar' ? 'يرجى إكمال جميع الحقول' : 'Please complete all fields',
      });
      return;
    }
    setIsSaving(true);
    await saveMutation.mutateAsync();
    setIsSaving(false);
  };

  const handleGoToKnowledgeBase = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setShowSuccessModal(false);
    // Check if user is in onboarding flow
    const isOnboarding = typeof window !== 'undefined' && 
      (window.location.search.includes('onboarding=true') || localStorage.getItem('onboarding_step'));
    if (isOnboarding) {
      localStorage.setItem('onboarding_step', '2');
      // Use window.location for immediate navigation
      window.location.href = '/dashboard/knowledge-base?onboarding=true';
    } else {
      // Use window.location for immediate navigation
      window.location.href = '/dashboard/knowledge-base';
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
        <div className="text-center">
          <Loader2 className="h-12 w-12 text-primary animate-spin mx-auto mb-4" />
          <p className="text-gray-400">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</p>
        </div>
      </div>
    );
  }

  // Calculate progress steps
  const totalSteps = 5;
  let completedSteps = 0;
  if (botName.trim()) completedSteps++;
  if (selectedLanguages.length > 0) completedSteps++;
  if (businessType) completedSteps++;
  if (businessCategory && (businessCategory !== 'other' || customCategory.trim())) completedSteps++;
  if (botGoalType) completedSteps++;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Header
        title={language === 'ar' ? 'تخصيص البوت الذكي' : 'Customize AI Bot'}
        description={language === 'ar' ? 'خصص بوتك الذكي في خطوات بسيطة' : 'Customize your AI bot in simple steps'}
      />

      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4 md:space-y-6">
        {/* Progress Indicator - Mobile Friendly */}
        <Card className="bg-slate-900/50 border-slate-800">
          <CardContent className="p-4 md:p-6">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm md:text-base text-gray-400 font-medium">
                {language === 'ar' ? 'تقدم الإعداد' : 'Setup Progress'}
              </span>
              <span className="text-sm md:text-base font-bold text-emerald-400">
                {completedSteps}/{totalSteps}
              </span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-2 md:h-3 overflow-hidden">
              <div 
                className="bg-gradient-to-r from-emerald-500 to-blue-500 h-full transition-all duration-500 rounded-full"
                style={{ width: `${(completedSteps / totalSteps) * 100}%` }}
              />
            </div>
            <p className="text-xs md:text-sm text-gray-500 mt-2">
              {language === 'ar' 
                ? 'أكمل جميع الخطوات لإتمام الإعداد'
                : 'Complete all steps to finish setup'}
            </p>
          </CardContent>
        </Card>

        {/* Step 1: Bot Name */}
        <Card className="bg-slate-900/50 border-slate-800 overflow-hidden">
          <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-primary/10 to-primary/5">
            <CardTitle className="text-white flex items-center gap-3">
              <div className="p-2 rounded-xl bg-primary/20">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <span className="text-lg">{language === 'ar' ? '١. اسم البوت' : '1. Bot Name'}</span>
            </CardTitle>
            <CardDescription>
              {language === 'ar' 
                ? 'اختر اسم للبوت الذكي اللي هيتكلم مع عملائك. البوت هيستخدم الاسم ده لما حد يسأله "اسمك إيه؟"'
                : 'Choose a name for the AI bot that will talk to your customers. The bot will use this name when asked "What\'s your name?"'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 md:p-6">
            <Input
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              placeholder={language === 'ar' ? 'مثال: سارة، أحمد، مساعد المتجر' : 'e.g., Sara, Ahmed, Store Assistant'}
              className="bg-slate-800/50 border-slate-700 text-white text-base md:text-lg py-4 md:py-6 px-4 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary"
              maxLength={50}
            />
            <p className="text-xs text-gray-500 mt-2">
              {language === 'ar' 
                ? '💡 نصيحة: اختر اسم سهل وودود يعكس شخصية علامتك التجارية'
                : '💡 Tip: Choose an easy and friendly name that reflects your brand personality'}
            </p>
          </CardContent>
        </Card>

        {/* Step 2: Language Selection */}
        <Card className="bg-slate-900/50 border-slate-800 overflow-hidden animate-in slide-in-from-top-4 duration-300">
          <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-cyan-500/10 to-teal-500/10">
            <CardTitle className="text-white flex items-center gap-3">
              <div className="p-2 rounded-xl bg-cyan-500/20">
                <Globe className="h-5 w-5 text-cyan-400" />
              </div>
              <span className="text-lg">{language === 'ar' ? '٢. لغة التواصل' : '2. Communication Language'}</span>
            </CardTitle>
            <CardDescription>
              {language === 'ar' 
                ? 'اختر اللغات التي يريد البوت استخدامها (يمكن اختيار أكثر من لغة)'
                : 'Select the languages the bot should use (you can select multiple languages)'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 md:p-6 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
              {languageOptions.filter(lang => lang.value !== 'other').map((lang) => {
                const isSelected = selectedLanguages.includes(lang.value);
                return (
                  <button
                    key={lang.value}
                    onClick={() => {
                      if (isSelected) {
                        // Remove language if already selected
                        setSelectedLanguages(prev => prev.filter(l => l !== lang.value));
                      } else {
                        // Add language
                        setSelectedLanguages(prev => [...prev, lang.value]);
                      }
                    }}
                    className={cn(
                      "p-4 rounded-xl text-center transition-all duration-200 border relative",
                      isSelected
                        ? "bg-gradient-to-br from-cyan-600/20 to-teal-600/20 border-cyan-500 text-cyan-300"
                        : "bg-slate-800/50 border-slate-700 text-gray-300 hover:border-slate-600 hover:bg-slate-800"
                    )}
                  >
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 bg-cyan-500 rounded-full flex items-center justify-center">
                        <CheckCircle2 className="h-3 w-3 text-white" />
                      </div>
                    )}
                    <span className="text-2xl block mb-1">{lang.icon}</span>
                    <span className="text-sm font-medium">
                      {language === 'ar' ? lang.labelAr : lang.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom language input */}
            <div className="animate-in slide-in-from-top-2 duration-200 pt-4 border-t border-slate-800">
              <Label className="text-gray-400 text-sm">
                {language === 'ar' ? 'لغات إضافية (افصل بينها بفاصلة)' : 'Additional Languages (comma-separated)'}
              </Label>
              <Input
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder={language === 'ar' ? 'مثال: إيطالية، برتغالية...' : 'Example: Italian, Portuguese...'}
                className="mt-2 bg-slate-800/50 border-slate-700 text-white rounded-xl focus:ring-2 focus:ring-cyan-500"
              />
              <p className="text-xs text-gray-500 mt-2">
                {language === 'ar' 
                  ? '💡 يمكنك إضافة لغات أخرى غير الموجودة في القائمة أعلاه'
                  : '💡 You can add other languages not listed above'}
              </p>
            </div>

            {/* Arabic style selection */}
            {selectedLanguages.includes('ar') && (
              <div className="animate-in slide-in-from-top-2 duration-200 pt-4 border-t border-slate-800">
                <Label className="text-gray-400 text-sm flex items-center gap-2 mb-3">
                  <Languages className="h-4 w-4" />
                  {language === 'ar' ? 'نوع اللغة العربية' : 'Arabic Style'}
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  {arabicStyleOptions.map((style) => (
                    <button
                      key={style.value}
                      onClick={() => setArabicStyle(style.value)}
                      className={cn(
                        "p-4 rounded-xl text-center transition-all duration-200 border",
                        arabicStyle === style.value
                          ? "bg-gradient-to-br from-amber-600/20 to-orange-600/20 border-amber-500 text-amber-300"
                          : "bg-slate-800/50 border-slate-700 text-gray-300 hover:border-slate-600 hover:bg-slate-800"
                      )}
                    >
                      <span className="text-xl block mb-1">{style.icon}</span>
                      <span className="text-sm font-medium">
                        {language === 'ar' ? style.labelAr : style.labelEn}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  {language === 'ar' 
                    ? '💡 العامية المصرية مناسبة للتواصل الودي، والفصحى للتواصل الرسمي'
                    : '💡 Egyptian colloquial is suitable for friendly communication, formal Arabic for official communication'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Business Type */}
        <Card className="bg-slate-900/50 border-slate-800 overflow-hidden">
          <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-green-500/10 to-emerald-500/10">
            <CardTitle className="text-white flex items-center gap-3">
              <div className="p-2 rounded-xl bg-green-500/20">
                <Building2 className="h-5 w-5 text-green-400" />
              </div>
              <span className="text-lg">{language === 'ar' ? '٣. نوع النشاط' : '3. Business Type'}</span>
            </CardTitle>
            <CardDescription>
              {language === 'ar' 
                ? 'اختر نوع نشاطك التجاري'
                : 'Select your business type'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 md:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
              {businessTypes.map((type) => (
                <button
                  key={type.value}
                  onClick={() => setBusinessType(type.value)}
                  className={cn(
                    "p-6 rounded-2xl text-center transition-all duration-300 border-2",
                    businessType === type.value
                      ? "bg-gradient-to-br from-green-600/20 to-emerald-600/20 border-green-500 shadow-lg shadow-green-500/20"
                      : "bg-slate-800/50 border-slate-700 hover:border-slate-600 hover:bg-slate-800"
                  )}
                >
                  <div className="text-4xl mb-3">{type.icon}</div>
                  <div className={cn(
                    "text-lg font-semibold",
                    businessType === type.value ? "text-green-400" : "text-white"
                  )}>
                    {language === 'ar' ? type.labelAr : type.labelEn}
                  </div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Step 4: Business Category */}
        {businessType && (
          <Card className="bg-slate-900/50 border-slate-800 overflow-hidden animate-in slide-in-from-top-4 duration-300">
            <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-purple-500/10 to-pink-500/10">
              <CardTitle className="text-white flex items-center gap-3">
                <div className="p-2 rounded-xl bg-purple-500/20">
                  <Bot className="h-5 w-5 text-purple-400" />
                </div>
                <span className="text-lg">{language === 'ar' ? '٤. تخصص النشاط' : '4. Business Category'}</span>
              </CardTitle>
              <CardDescription>
                {language === 'ar' 
                  ? 'اختر التخصص المناسب لنشاطك أو اختر "أخرى" لتحديد تخصص مخصص'
                  : 'Select the category that fits your business or choose "Other" to specify a custom category'}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 md:p-6 space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
                {categories.map((category) => (
                  <button
                    key={category.value}
                    onClick={() => {
                      setBusinessCategory(category.value);
                      if (category.value !== 'other') setCustomCategory('');
                    }}
                    className={cn(
                      "p-4 rounded-xl text-center transition-all duration-200 border",
                      businessCategory === category.value
                        ? "bg-gradient-to-br from-purple-600/20 to-pink-600/20 border-purple-500 text-purple-300"
                        : "bg-slate-800/50 border-slate-700 text-gray-300 hover:border-slate-600 hover:bg-slate-800"
                    )}
                  >
                    <span className="text-sm font-medium">
                      {language === 'ar' ? category.labelAr : category.labelEn}
                    </span>
                  </button>
                ))}
              </div>

              {/* Custom category input */}
              {businessCategory === 'other' && (
                <div className="animate-in slide-in-from-top-2 duration-200">
                  <Label className="text-gray-400 text-sm">
                    {language === 'ar' ? 'حدد تخصص نشاطك' : 'Specify your business category'}
                  </Label>
                  <Input
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder={language === 'ar' ? 'مثال: صناعة الحلويات، تصميم الأزياء...' : 'e.g., Pastry making, Fashion design...'}
                    className="mt-2 bg-slate-800/50 border-slate-700 text-white rounded-xl focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Step 5: Bot Goal */}
        {(businessCategory && (businessCategory !== 'other' || customCategory.trim())) && (
          <Card className="bg-slate-900/50 border-slate-800 overflow-hidden animate-in slide-in-from-top-4 duration-300">
            <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-orange-500/10 to-red-500/10">
              <CardTitle className="text-white flex items-center gap-3">
                <div className="p-2 rounded-xl bg-orange-500/20">
                  <Target className="h-5 w-5 text-orange-400" />
                </div>
                <span className="text-lg">{language === 'ar' ? '٥. هدف البوت' : '5. Bot Goal'}</span>
              </CardTitle>
              <CardDescription>
                {language === 'ar' 
                  ? 'اختر المهمة الأساسية للبوت - كل مهمة ليها سلوك مختلف تماماً'
                  : 'Choose the bot\'s main mission - each has completely different behavior'}
              </CardDescription>
            </CardHeader>
          <CardContent className="p-4 md:p-6 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:gap-4">
                {botGoalTypes.map((goal) => {
                  const colorSchemes: Record<string, { bg: string; border: string; text: string; shadow: string; gradient: string }> = {
                    sales: {
                      bg: 'from-emerald-600/20 to-green-600/20',
                      border: 'border-emerald-500',
                      text: 'text-emerald-400',
                      shadow: 'shadow-emerald-500/20',
                      gradient: 'from-emerald-500 to-green-500'
                    },
                    catalog_only: {
                      bg: 'from-violet-600/20 to-purple-600/20',
                      border: 'border-violet-500',
                      text: 'text-violet-400',
                      shadow: 'shadow-violet-500/20',
                      gradient: 'from-violet-500 to-purple-500'
                    },
                    leads: {
                      bg: 'from-blue-600/20 to-cyan-600/20',
                      border: 'border-blue-500',
                      text: 'text-blue-400',
                      shadow: 'shadow-blue-500/20',
                      gradient: 'from-blue-500 to-cyan-500'
                    },
                    support: {
                      bg: 'from-orange-600/20 to-amber-600/20',
                      border: 'border-orange-500',
                      text: 'text-orange-400',
                      shadow: 'shadow-orange-500/20',
                      gradient: 'from-orange-500 to-amber-500'
                    }
                  };
                  const colors = colorSchemes[goal.value] || colorSchemes.sales;
                  
                  return (
                  <button
                    key={goal.value}
                    onClick={() => setBotGoalType(goal.value)}
                    className={cn(
                      "p-6 rounded-2xl text-right transition-all duration-300 border-2 relative overflow-hidden",
                      botGoalType === goal.value
                        ? `bg-gradient-to-br ${colors.bg} ${colors.border} shadow-lg ${colors.shadow}`
                        : "bg-slate-800/50 border-slate-700 hover:border-slate-600 hover:bg-slate-800"
                    )}
                  >
                    {botGoalType === goal.value && (
                      <div className={cn("absolute top-0 left-0 right-0 h-1 bg-gradient-to-r", colors.gradient)} />
                    )}
                    <div className="flex items-start gap-4">
                      <div className={cn(
                        "text-4xl p-3 rounded-xl",
                        botGoalType === goal.value ? `bg-gradient-to-br ${colors.bg}` : "bg-slate-700/50"
                      )}>{goal.icon}</div>
                      <div className="flex-1">
                        <div className={cn(
                          "text-lg font-bold mb-2",
                          botGoalType === goal.value ? colors.text : "text-white"
                        )}>
                          {language === 'ar' ? goal.labelAr : goal.labelEn}
                        </div>
                        <div className="text-sm text-gray-400 leading-relaxed mb-3">
                          {language === 'ar' ? goal.descriptionAr : goal.descriptionEn}
                        </div>
                        {/* Feature tags */}
                        <div className="flex flex-wrap gap-2">
                          {goal.value === 'sales' && (
                            <>
                              <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {language === 'ar' ? '📦 كتالوج منتجات' : '📦 Product Catalog'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                {language === 'ar' ? '🛒 إتمام طلبات' : '🛒 Complete Orders'}
                              </span>
                            </>
                          )}
                          {goal.value === 'catalog_only' && (
                            <>
                              <span className="text-xs px-2 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                {language === 'ar' ? '📦 كتالوج منتجات' : '📦 Product Catalog'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                {language === 'ar' ? '❓ رد على استفسارات' : '❓ Answer Questions'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
                                {language === 'ar' ? '🚫 بدون طلبات' : '🚫 No Orders'}
                              </span>
                            </>
                          )}
                          {goal.value === 'leads' && (
                            <>
                              <span className="text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                {language === 'ar' ? '❓ أسئلة ذكية' : '❓ Smart Questions'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                {language === 'ar' ? '📋 جمع بيانات' : '📋 Collect Data'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                {language === 'ar' ? '📞 متابعة الفريق' : '📞 Team Follow-up'}
                              </span>
                            </>
                          )}
                          {goal.value === 'support' && (
                            <>
                              <span className="text-xs px-2 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                                {language === 'ar' ? '🛠️ دعم فني' : '🛠️ Tech Support'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                                {language === 'ar' ? '📱 جمع رقم فقط' : '📱 Phone Only'}
                              </span>
                              <span className="text-xs px-2 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                                {language === 'ar' ? '🚫 بدون كتالوج' : '🚫 No Catalog'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {botGoalType === goal.value && (
                        <div className={cn("p-2 rounded-full", `bg-gradient-to-br ${colors.bg}`)}>
                          <CheckCircle2 className={cn("h-6 w-6", colors.text)} />
                        </div>
                      )}
                    </div>
                  </button>
                  );
                })}
              </div>
              
              {/* Warning for sales mode without ecommerce */}
              {botGoalType === 'sales' && businessType !== 'ecommerce' && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-300">
                    {language === 'ar' 
                      ? '💡 نصيحة: وضع المبيعات مناسب أكثر للمتاجر الإلكترونية (تجارة إلكترونية). هل تريد تغيير نوع النشاط؟'
                      : '💡 Tip: Sales mode is more suitable for e-commerce stores. Would you like to change your business type?'}
                  </div>
                </div>
              )}
              
              {/* Info about leads mode */}
              {botGoalType === 'leads' && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-blue-500/10 border border-blue-500/30 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="h-5 w-5 text-blue-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-300">
                    {language === 'ar' 
                      ? '📋 في هذا الوضع: البوت هيسأل العميل أسئلة عن احتياجاته، ويجمع الاسم والرقم بشكل طبيعي، وبعدها يخبره إن حد من الفريق هيتواصل معاه. البيانات هتظهر في صفحة "ليدز".'
                      : '📋 In this mode: The bot will ask questions about customer needs, naturally collect name & phone, then inform them that a team member will follow up. Data will appear in the "Leads" page.'}
                  </div>
                </div>
              )}
              
              {/* Info about catalog only mode */}
              {botGoalType === 'catalog_only' && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="h-5 w-5 text-violet-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-violet-300">
                    {language === 'ar' 
                      ? '📖 في هذا الوضع: البوت هيساعد العملاء يختاروا المنتج المناسب ويرد على كل الاستفسارات، وهيبعتلهم رابط الكاتالوج عشان يطلبوا منه مباشرة. البوت مش هياخد بيانات لعمل طلبات نهائياً.'
                      : '📖 In this mode: The bot will help customers choose the right product and answer all questions, then send them the catalog link to order directly. The bot will NOT collect data to create orders.'}
                  </div>
                </div>
              )}
              
              {/* Info about support mode */}
              {botGoalType === 'support' && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-orange-500/10 border border-orange-500/30 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="h-5 w-5 text-orange-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-orange-300">
                    {language === 'ar' 
                      ? '🛠️ في هذا الوضع: البوت هيرد على الأسئلة التقنية ويجمع الاسم ورقم الموبايل فقط للتواصل. مش هيبعت رابط الكتالوج أو يعمل طلبات.'
                      : '🛠️ In this mode: The bot will answer technical questions and only collect name & phone for contact. It won\'t send catalog links or create orders.'}
                  </div>
                </div>
              )}
              
              {/* Info about catalog_only mode */}
              {botGoalType === 'catalog_only' && (
                <div className="flex items-start gap-3 p-4 rounded-xl bg-violet-500/10 border border-violet-500/30 animate-in slide-in-from-top-2 duration-200">
                  <AlertCircle className="h-5 w-5 text-violet-400 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-violet-300">
                    {language === 'ar' 
                      ? '📖 في هذا الوضع: البوت هيساعد العملاء في اختيار المنتجات ويرد على كل الاستفسارات ويبعت رابط الكاتالوج عشان يطلبوا منه. لكن مش هيستقبل أي طلبات نهائياً - العميل لازم يطلب من الكاتالوج مباشرة.'
                      : '📖 In this mode: The bot helps customers choose products, answers all questions, and sends the catalog link for ordering. But it does NOT accept any orders directly - customers must order through the catalog.'}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Save Button */}
        <div className="flex justify-center pt-4">
          <Button
            onClick={handleSave}
            disabled={!isFormComplete || isSaving}
            className={cn(
              "w-full md:w-auto px-8 md:px-12 py-4 md:py-6 text-base md:text-lg rounded-xl md:rounded-2xl transition-all duration-300",
              isFormComplete
                ? "bg-primary hover:bg-primary/90 shadow-lg shadow-primary/25"
                : "bg-slate-700 text-gray-400 cursor-not-allowed"
            )}
            size="lg"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-5 w-5 ml-2 animate-spin" />
                {language === 'ar' ? 'جاري الحفظ...' : 'Saving...'}
              </>
            ) : (
              <>
                <Save className="h-5 w-5 ml-2" />
                {language === 'ar' ? 'حفظ الإعدادات' : 'Save Settings'}
              </>
            )}
          </Button>
        </div>

        {/* Info Note */}
        {!company?.isAIConfigured && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <AlertCircle className="h-5 w-5 text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-300">
              {language === 'ar' 
                ? 'يجب إكمال إعدادات البوت قبل استخدام معاينة الشات أو ربط الواتساب. سيتم إنشاء قاعدة معرفة تلقائية من هذه البيانات.'
                : 'You must complete bot settings before using chat preview or connecting WhatsApp. A knowledge base will be automatically created from this data.'}
            </div>
          </div>
        )}

        {/* Summary Card */}
        {isFormComplete && (
          <Card className="bg-slate-900/50 border-slate-800 overflow-hidden animate-in slide-in-from-bottom-4 duration-300">
            <CardHeader className="border-b border-slate-800 bg-gradient-to-r from-primary/10 to-primary/5">
              <CardTitle className="text-white flex items-center gap-3">
                <MessageSquare className="h-5 w-5 text-primary" />
                <span className="text-lg">{language === 'ar' ? 'ملخص الإعدادات' : 'Settings Summary'}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 md:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 text-sm">
                <div>
                  <span className="text-gray-400 block mb-1">{language === 'ar' ? 'اسم البوت' : 'Bot Name'}</span>
                  <span className="text-white font-medium">{botName}</span>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">{language === 'ar' ? 'اللغة' : 'Language'}</span>
                  <span className="text-white font-medium">
                    {selectedLanguages.length > 0 
                      ? selectedLanguages.map(lang => {
                          const langOption = languageOptions.find(l => l.value === lang);
                          return langOption?.labelAr || lang;
                        }).join(', ')
                      : 'غير محدد'}
                    {selectedLanguages.includes('ar') && ` (${arabicStyle === 'colloquial' ? 'عامية' : 'فصحى'})`}
                    {customLanguage && `, ${customLanguage}`}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">{language === 'ar' ? 'نوع النشاط' : 'Business Type'}</span>
                  <span className="text-white font-medium">
                    {businessTypes.find(t => t.value === businessType)?.labelAr}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">{language === 'ar' ? 'التخصص' : 'Category'}</span>
                  <span className="text-white font-medium">
                    {businessCategory === 'other' 
                      ? customCategory 
                      : getCategoriesByType(businessType).find(c => c.value === businessCategory)?.labelAr}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block mb-1">{language === 'ar' ? 'الهدف' : 'Goal'}</span>
                  <span className="text-white font-medium">
                    {botGoalTypes.find(g => g.value === botGoalType)?.labelAr}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Success Modal - Mobile Friendly */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center z-50 p-0 md:p-4">
          <div className="bg-slate-900 border-t md:border border-slate-700 rounded-t-3xl md:rounded-3xl p-6 md:p-8 max-w-md w-full animate-in slide-in-from-bottom-4 md:zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto">
            <div className="text-center">
              <div className="w-16 h-16 md:w-20 md:h-20 mx-auto mb-4 md:mb-6 rounded-full bg-green-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 md:h-10 md:w-10 text-green-400" />
              </div>
              <h2 className="text-xl md:text-2xl font-bold text-white mb-2 md:mb-3">
                {language === 'ar' ? 'تم حفظ الإعدادات! 🎉' : 'Settings Saved! 🎉'}
              </h2>
              <p className="text-sm md:text-base text-gray-400 mb-2 px-2">
                {language === 'ar' 
                  ? 'ممتاز! تم إنشاء قاعدة معرفة تلقائية من بياناتك.'
                  : 'Excellent! A knowledge base has been automatically created from your data.'}
              </p>
              <p className="text-xs md:text-sm text-gray-400 mb-4 md:mb-6 px-2">
                {language === 'ar' 
                  ? 'الخطوة التالية: أضف معلومات تفصيلية لقاعدة المعرفة'
                  : 'Next step: Add detailed information to the knowledge base'}
              </p>

              <div className="space-y-2 md:space-y-3">
                <Button
                  onClick={handleGoToKnowledgeBase}
                  className="w-full bg-primary hover:bg-primary/90 py-4 md:py-6 rounded-xl text-base md:text-lg"
                  size="lg"
                >
                  <BookOpen className="h-4 w-4 md:h-5 md:w-5 ml-2" />
                  {language === 'ar' ? 'إضافة معلومات' : 'Add Info'}
                  {language === 'ar' ? <ArrowLeft className="h-4 w-4 md:h-5 md:w-5 mr-2" /> : <ArrowRight className="h-4 w-4 md:h-5 md:w-5 ml-2" />}
                </Button>
                <Button
                  onClick={() => setShowSuccessModal(false)}
                  variant="ghost"
                  className="w-full text-gray-400 hover:text-white text-sm md:text-base py-2"
                  size="sm"
                >
                  {language === 'ar' ? 'البقاء هنا' : 'Stay Here'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
