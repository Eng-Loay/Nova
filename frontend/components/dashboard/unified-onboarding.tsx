'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/components/ui/use-toast';
import { knowledgeBaseApi, companyApi, websiteApi } from '@/lib/api';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/auth.store';
import { businessTypes, botGoalTypes, getCategoriesByType } from '@/lib/business-categories';
import {
  Send,
  Bot,
  User,
  Loader2,
  PartyPopper,
  Rocket,
  CheckCircle2,
  Store,
  Globe,
  Sparkles,
  MessageSquare,
  ArrowLeft,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  getStoreDomainLabel,
  getStorePublicUrl,
  STORE_SUBDOMAIN_SUFFIX,
} from '@/lib/store-subdomain';
import { ttqStartOnboarding, ttqCompleteOnboarding, ttqViewContent } from '@/components/tiktok-pixel';

// Primary brand color
const PRIMARY_COLOR = '#2663EB';

// Language options
const languageOptions = [
  { value: 'ar', labelAr: 'العربية', labelEn: 'Arabic', icon: '🇪🇬' },
  { value: 'en', labelAr: 'الإنجليزية', labelEn: 'English', icon: '🇺🇸' },
  { value: 'fr', labelAr: 'الفرنسية', labelEn: 'French', icon: '🇫🇷' },
  { value: 'de', labelAr: 'الألمانية', labelEn: 'German', icon: '🇩🇪' },
  { value: 'es', labelAr: 'الإسبانية', labelEn: 'Spanish', icon: '🇪🇸' },
];

// Arabic style options
const arabicStyleOptions = [
  { value: 'colloquial', labelAr: 'العامية المصرية', labelEn: 'Egyptian Colloquial', icon: '💬' },
  { value: 'formal', labelAr: 'العربية الفصحى', labelEn: 'Formal Arabic', icon: '📝' },
];

// Industries for website
const INDUSTRIES = [
  { value: 'fashion', labelAr: 'أزياء وملابس' },
  { value: 'electronics', labelAr: 'إلكترونيات' },
  { value: 'food', labelAr: 'طعام ومشروبات' },
  { value: 'beauty', labelAr: 'جمال ومستحضرات تجميل' },
  { value: 'health', labelAr: 'صحة ورياضة' },
  { value: 'home', labelAr: 'منزل وديكور' },
  { value: 'services', labelAr: 'خدمات عامة' },
  { value: 'other', labelAr: 'أخرى' },
];

interface Message {
  id: string;
  role: 'bot' | 'user';
  content: string;
  options?: Array<{ value: string; label: string; icon?: string }>;
  type?: 'text' | 'options' | 'input' | 'success' | 'multi-select' | 'color-picker';
  inputPlaceholder?: string;
  colors?: Array<{ primary: string; secondary: string; name: string }>;
}

interface CollectedData {
  // Company info
  companyName: string;
  // AI Settings
  botName: string;
  selectedLanguages: string[];
  arabicStyle: string;
  businessType: string;
  businessCategory: string;
  customCategory: string;
  botGoalType: string;
  // Contact info
  contactMethods: {
    whatsapp?: string;
    phone?: string;
    instagram?: string;
    facebook?: string;
  };
  shippingZones: string;
  returnPolicy: string;
  // Sample product
  sampleProductName: string;
  sampleProductPrice: string;
  // Website
  wantWebsite: boolean;
  websiteSlug: string;
  websiteColors: { primary: string; secondary: string };
}

// Onboarding steps
type OnboardingStep = 
  | 'intro'
  | 'company_name'
  | 'bot_name'
  | 'language'
  | 'arabic_style'
  | 'business_type'
  | 'business_category'
  | 'bot_goal'
  | 'contact_whatsapp'
  | 'contact_more'
  | 'shipping'
  | 'return_policy'
  | 'sample_product'
  | 'sample_product_price'
  | 'want_website'
  | 'website_slug'
  | 'website_colors'
  | 'saving'
  | 'complete';

const COLOR_PRESETS = [
  { primary: '#2663EB', secondary: '#10B981', name: 'أزرق أخضر' },
  { primary: '#8B5CF6', secondary: '#EC4899', name: 'بنفسجي وردي' },
  { primary: '#EF4444', secondary: '#F97316', name: 'أحمر برتقالي' },
  { primary: '#10B981', secondary: '#3B82F6', name: 'أخضر أزرق' },
  { primary: '#F59E0B', secondary: '#EF4444', name: 'ذهبي أحمر' },
  { primary: '#1F2937', secondary: '#F59E0B', name: 'داكن ذهبي' },
];

interface UnifiedOnboardingProps {
  onComplete: () => void;
  existingData?: any;
}

export function UnifiedOnboarding({ onComplete, existingData }: UnifiedOnboardingProps) {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [showIntro, setShowIntro] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [currentStep, setCurrentStep] = useState<OnboardingStep>('company_name');
  const [isSaving, setIsSaving] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [savingProgress, setSavingProgress] = useState(0);
  const [botNameForSuccess, setBotNameForSuccess] = useState('');

  const [collectedData, setCollectedData] = useState<CollectedData>({
    companyName: '',
    botName: '',
    selectedLanguages: ['ar'],
    arabicStyle: 'colloquial',
    businessType: '',
    businessCategory: '',
    customCategory: '',
    botGoalType: '',
    contactMethods: {},
    shippingZones: '',
    returnPolicy: '',
    sampleProductName: '',
    sampleProductPrice: '',
    wantWebsite: false,
    websiteSlug: '',
    websiteColors: { primary: '#2663EB', secondary: '#10B981' },
  });

  // Fetch company data
  const { data: company } = useQuery({
    queryKey: ['company', 'current'],
    queryFn: async () => {
      const response = await companyApi.getCurrent();
      return response.data.data;
    },
  });

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  const addBotMessage = useCallback((
    content: string, 
    options?: Message['options'], 
    type?: Message['type'],
    extra?: Partial<Message>
  ) => {
    const message: Message = {
      id: Date.now().toString(),
      role: 'bot',
      content,
      options,
      type: type || (options ? 'options' : 'text'),
      ...extra,
    };
    
    setIsTyping(true);
    setTimeout(() => {
      setMessages(prev => [...prev, message]);
      setIsTyping(false);
      scrollToBottom();
      // Focus input after bot message
      setTimeout(() => inputRef.current?.focus(), 100);
    }, 400);
  }, [scrollToBottom]);

  const addUserMessage = useCallback((content: string) => {
    const message: Message = {
      id: Date.now().toString(),
      role: 'user',
      content,
    };
    setMessages(prev => [...prev, message]);
    scrollToBottom();
  }, [scrollToBottom]);

  // Start onboarding chat after intro
  const startOnboarding = () => {
    // Track TikTok Pixel - Onboarding Started
    ttqStartOnboarding();
    
    setShowIntro(false);
    setTimeout(() => {
      addBotMessage('أهلاً بيك! 👋 أنا هنا أساعدك تجهز موظف المبيعات الذكي بتاعك.');
      setTimeout(() => {
        addBotMessage('إيه اسم الشركة أو البراند بتاعك؟', undefined, 'input', {
          inputPlaceholder: 'مثلاً: متجر أحمد، براند X، شركة ABC...'
        });
      }, 600);
    }, 300);
  };

  // Generate knowledge base content
  const generateKnowledgeBaseContent = (data: CollectedData) => {
    const entries: Array<{title: string, content: string, category: string, priority: number}> = [];

    // Company/Bot info
    const selectedType = businessTypes.find(t => t.value === data.businessType);
    const selectedCat = getCategoriesByType(data.businessType).find(c => c.value === data.businessCategory);
    const selectedGoal = botGoalTypes.find(g => g.value === data.botGoalType);
    
    const langNames = data.selectedLanguages.map(l => languageOptions.find(opt => opt.value === l)?.labelAr || l).join('، ');
    const styleName = data.selectedLanguages.includes('ar') ? 
      (data.arabicStyle === 'colloquial' ? 'العامية المصرية' : 'العربية الفصحى') : '';

    entries.push({
      title: 'معلومات الشركة الأساسية',
      content: `## معلومات الشركة والبوت

**اسم الشركة/البراند:** ${data.companyName}
**اسم البوت:** ${data.botName}
**نوع النشاط:** ${selectedType?.labelAr || data.businessType}
**تخصص النشاط:** ${data.businessCategory === 'other' ? data.customCategory : (selectedCat?.labelAr || data.businessCategory)}
**هدف البوت:** ${selectedGoal?.labelAr || data.botGoalType}
**لغة التواصل:** ${langNames}${styleName ? ` (${styleName})` : ''}

---

هذا البوت مخصص لـ${selectedGoal?.labelAr === 'مبيعات' ? 'مساعدة العملاء في الشراء وإتمام الطلبات' : 'الرد على الأسئلة والاستفسارات'} في ${data.companyName}.

**قاعدة مهمة:** عند سؤال العميل عن اسم الشركة أو البراند، يجب الرد بـ"${data.companyName}".
**قاعدة مهمة:** عند سؤال العميل عن اسم البوت، يجب الرد بـ"${data.botName}" فقط.`,
      category: 'إعدادات',
      priority: 100,
    });

    // Contact methods
    const contactLines: string[] = [];
    if (data.contactMethods.whatsapp) contactLines.push(`واتساب: ${data.contactMethods.whatsapp}`);
    if (data.contactMethods.phone) contactLines.push(`تليفون: ${data.contactMethods.phone}`);
    if (data.contactMethods.instagram) contactLines.push(`انستجرام: ${data.contactMethods.instagram}`);
    if (data.contactMethods.facebook) contactLines.push(`فيسبوك: ${data.contactMethods.facebook}`);
    
    if (contactLines.length > 0) {
      entries.push({
        title: 'طرق التواصل',
        content: contactLines.join('\n'),
        category: 'contact',
        priority: 90,
      });
    }

    // Shipping
    if (data.shippingZones) {
      entries.push({
        title: 'مناطق الشحن والتوصيل',
        content: `بنوصل لـ: ${data.shippingZones}\n\nلو عايز تعرف لو بنوصلك، ابعتلنا المنطقة بتاعتك وهنرد عليك.`,
        category: 'policies',
        priority: 80,
      });
    }

    // Return policy
    if (data.returnPolicy) {
      entries.push({
        title: 'سياسة الاسترجاع والاستبدال',
        content: data.returnPolicy,
        category: 'policies',
        priority: 70,
      });
    }

    // Sample product
    if (data.sampleProductName) {
      entries.push({
        title: data.sampleProductName,
        content: `**${data.sampleProductName}**\n\nالسعر: ${data.sampleProductPrice || 'غير محدد'}\n\nمنتج متاح للبيع. يمكن للعملاء طلبه مباشرة.`,
        category: 'products',
        priority: 60,
      });
    }

    return entries;
  };

  // Save all collected data
  const saveAllData = async (finalData: CollectedData) => {
    setIsSaving(true);
    setSavingProgress(0);

    try {
      // Step 1: Save AI settings
      setSavingProgress(20);
      const finalCategory = finalData.businessCategory === 'other' ? finalData.customCategory : finalData.businessCategory;
      const finalBusinessType = finalData.botGoalType === 'sales' ? 'ecommerce' : finalData.businessType;

      await companyApi.updateAISettings(user?.companyId!, {
        name: finalData.companyName,
        botName: finalData.botName,
        businessType: finalBusinessType,
        businessCategory: finalCategory,
        botGoalType: finalData.botGoalType,
        botLanguages: finalData.selectedLanguages,
        botLanguageStyle: finalData.selectedLanguages.includes('ar') ? finalData.arabicStyle : 'formal',
        isAIConfigured: true,
        enableAudioReceive: true,
        enableSpeechToText: true,
        enableAudioResponses: true,
      });

      // Step 2: Save knowledge base
      setSavingProgress(40);
      const entries = generateKnowledgeBaseContent(finalData);
      await knowledgeBaseApi.bulkImport(entries);

      // Step 3: Create website if requested
      if (finalData.wantWebsite && finalData.websiteSlug) {
        setSavingProgress(60);
        
        // Update slug
        try {
          await websiteApi.updateSlug(finalData.websiteSlug);
        } catch (e) {
          console.log('Slug might already be set');
        }

        // Create website
        setSavingProgress(80);
        await websiteApi.createWebsite({
          template: 'modern',
          primaryColor: finalData.websiteColors.primary,
          secondaryColor: finalData.websiteColors.secondary,
          accentColor: '#F59E0B',
          isEnabled: true,
          isPublished: false,
          heroTitleAr: `مرحباً بك في ${finalData.botName}`,
          heroTitleEn: `Welcome to ${finalData.botName}`,
          heroSubtitleAr: 'اكتشف أفضل المنتجات بأفضل الأسعار',
          heroSubtitleEn: 'Discover the best products at the best prices',
          heroButtonTextAr: 'تسوق الآن',
          heroButtonTextEn: 'Shop Now',
        });
      }

      setSavingProgress(100);
      queryClient.invalidateQueries({ queryKey: ['company'] });
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
      
      // Clear onboarding flag
      localStorage.removeItem('onboarding_step');
      
      return true;
    } catch (error: any) {
      console.error('Save error:', error);
      toast({
        variant: 'destructive',
        title: 'حصل مشكلة في الحفظ',
        description: error.response?.data?.error?.message || 'حاول تاني',
      });
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  // Process user input based on current step
  const processInput = async (userInput: string) => {
    switch (currentStep) {
      case 'company_name':
        if (userInput.trim().length < 2) {
          addBotMessage('الاسم قصير شوية، اكتب اسم من حرفين على الأقل 😊');
          return;
        }
        setCollectedData(prev => ({ ...prev, companyName: userInput }));
        setTimeout(() => {
          addBotMessage(`${userInput}! اسم ممتاز 🎯`);
          setTimeout(() => {
            addBotMessage('إيه الاسم اللي تحب يكون للبوت بتاعك؟', undefined, 'input', {
              inputPlaceholder: 'مثلاً: سارة، أحمد، مساعد المتجر...'
            });
          }, 500);
        }, 300);
        setCurrentStep('bot_name');
        break;

      case 'bot_name':
        if (userInput.trim().length < 2) {
          addBotMessage('الاسم قصير شوية، اكتب اسم من حرفين على الأقل 😊');
          return;
        }
        setCollectedData(prev => ({ ...prev, botName: userInput }));
        setBotNameForSuccess(userInput);
        setTimeout(() => {
          addBotMessage(`${userInput}! اسم حلو 💪`);
          setTimeout(() => {
            addBotMessage('إيه اللغة اللي البوت هيتكلم بيها مع العملاء؟', 
              languageOptions.map(l => ({ value: l.value, label: `${l.icon} ${l.labelAr}` })),
              'multi-select'
            );
          }, 500);
        }, 300);
        setCurrentStep('language');
        break;

      case 'language':
        const selectedLangs = userInput.split(',').filter(l => l.trim());
        setCollectedData(prev => ({ ...prev, selectedLanguages: selectedLangs.length > 0 ? selectedLangs : ['ar'] }));
        
        if (selectedLangs.includes('ar')) {
          setTimeout(() => {
            addBotMessage('تحب البوت يتكلم بالعامية المصرية ولا الفصحى؟',
              arabicStyleOptions.map(s => ({ value: s.value, label: `${s.icon} ${s.labelAr}` })),
              'options'
            );
          }, 300);
          setCurrentStep('arabic_style');
        } else {
          setTimeout(() => {
            addBotMessage('ممتاز! نوع النشاط بتاعك إيه؟',
              businessTypes.map(t => ({ value: t.value, label: `${t.icon} ${t.labelAr}` })),
              'options'
            );
          }, 300);
          setCurrentStep('business_type');
        }
        break;

      case 'arabic_style':
        setCollectedData(prev => ({ ...prev, arabicStyle: userInput }));
        setTimeout(() => {
          addBotMessage('ممتاز! نوع النشاط بتاعك إيه؟',
            businessTypes.map(t => ({ value: t.value, label: `${t.icon} ${t.labelAr}` })),
            'options'
          );
        }, 300);
        setCurrentStep('business_type');
        break;

      case 'business_type':
        setCollectedData(prev => ({ ...prev, businessType: userInput }));
        const categories = getCategoriesByType(userInput);
        setTimeout(() => {
          addBotMessage('تخصص النشاط بتاعك إيه بالظبط؟',
            [...categories.map(c => ({ value: c.value, label: c.labelAr })), { value: 'other', label: 'أخرى (حدد بنفسك)' }],
            'options'
          );
        }, 300);
        setCurrentStep('business_category');
        break;

      case 'business_category':
        if (userInput === 'other') {
          setCollectedData(prev => ({ ...prev, businessCategory: 'other' }));
          setTimeout(() => {
            addBotMessage('اكتب تخصص نشاطك:', undefined, 'input', {
              inputPlaceholder: 'مثلاً: صناعة الحلويات، تصميم الأزياء...'
            });
          }, 300);
          return; // Wait for custom category input
        }
        setCollectedData(prev => ({ ...prev, businessCategory: userInput, customCategory: '' }));
        setTimeout(() => {
          addBotMessage('إيه الهدف الأساسي للبوت؟',
            botGoalTypes.map(g => ({ value: g.value, label: `${g.icon} ${g.labelAr}` })),
            'options'
          );
        }, 300);
        setCurrentStep('bot_goal');
        break;

      case 'bot_goal':
        // Check if this is a custom category input
        if (collectedData.businessCategory === 'other' && !collectedData.customCategory) {
          setCollectedData(prev => ({ ...prev, customCategory: userInput }));
          setTimeout(() => {
            addBotMessage('إيه الهدف الأساسي للبوت؟',
              botGoalTypes.map(g => ({ value: g.value, label: `${g.icon} ${g.labelAr}` })),
              'options'
            );
          }, 300);
          setCurrentStep('bot_goal');
          return;
        }
        setCollectedData(prev => ({ ...prev, botGoalType: userInput }));
        setTimeout(() => {
          addBotMessage('ممتاز! دلوقتي محتاج طرق التواصل. ابعتلي رقم الواتساب 📱', undefined, 'input', {
            inputPlaceholder: '01xxxxxxxxx'
          });
        }, 300);
        setCurrentStep('contact_whatsapp');
        break;

      case 'contact_whatsapp':
        setCollectedData(prev => ({ ...prev, contactMethods: { ...prev.contactMethods, whatsapp: userInput } }));
        setTimeout(() => {
          addBotMessage('تمام! فيه وسيلة تواصل تانية؟',
            [
              { value: 'instagram', label: '📷 انستجرام' },
              { value: 'facebook', label: '📘 فيسبوك' },
              { value: 'phone', label: '📞 تليفون تاني' },
              { value: 'done', label: '✅ كده كفاية' },
            ],
            'options'
          );
        }, 300);
        setCurrentStep('contact_more');
        break;

      case 'contact_more':
        if (userInput === 'done') {
          setTimeout(() => {
            addBotMessage('فين بتوصلوا الطلبات؟ 🚚', undefined, 'input', {
              inputPlaceholder: 'مثلاً: القاهرة، الجيزة، كل مصر...'
            });
          }, 300);
          setCurrentStep('shipping');
        } else if (userInput === 'instagram') {
          addBotMessage('اكتب اسم حساب الانستجرام:', undefined, 'input', { inputPlaceholder: '@username' });
        } else if (userInput === 'facebook') {
          addBotMessage('اكتب لينك صفحة الفيسبوك:', undefined, 'input', { inputPlaceholder: 'facebook.com/...' });
        } else if (userInput === 'phone') {
          addBotMessage('اكتب رقم التليفون:', undefined, 'input', { inputPlaceholder: '01xxxxxxxxx' });
        } else {
          // It's a value for previous contact method
          const lastMessage = messages.filter(m => m.role === 'bot').pop();
          const newContacts = { ...collectedData.contactMethods };
          if (lastMessage?.content.includes('انستجرام')) {
            newContacts.instagram = userInput;
          } else if (lastMessage?.content.includes('فيسبوك')) {
            newContacts.facebook = userInput;
          } else if (lastMessage?.content.includes('تليفون')) {
            newContacts.phone = userInput;
          }
          setCollectedData(prev => ({ ...prev, contactMethods: newContacts }));
          setTimeout(() => {
            addBotMessage('تم ✅ فيه وسيلة تانية؟',
              [
                { value: 'instagram', label: '📷 انستجرام' },
                { value: 'facebook', label: '📘 فيسبوك' },
                { value: 'phone', label: '📞 تليفون تاني' },
                { value: 'done', label: '✅ كده كفاية' },
              ],
              'options'
            );
          }, 300);
        }
        break;

      case 'shipping':
        setCollectedData(prev => ({ ...prev, shippingZones: userInput }));
        setTimeout(() => {
          addBotMessage('أخر سؤال عن البوت! 📋 إيه سياسة الاسترجاع عندكم؟',
            [
              { value: 'custom', label: '📝 عندنا سياسة محددة' },
              { value: 'generate', label: '🤖 اعملها أنت' },
            ],
            'options'
          );
        }, 300);
        setCurrentStep('return_policy');
        break;

      case 'return_policy':
        if (userInput === 'generate') {
          const generatedPolicy = 'الاسترجاع متاح خلال 14 يوم من تاريخ الاستلام بشرط أن المنتج يكون بحالته الأصلية. رسوم الشحن على المشتري في حالة تغيير الرأي.';
          setCollectedData(prev => ({ ...prev, returnPolicy: generatedPolicy }));
          setTimeout(() => {
            addBotMessage(`عملتلك سياسة استرجاع ✨\n"${generatedPolicy}"`);
            setTimeout(() => askAboutSampleProduct(), 600);
          }, 300);
        } else if (userInput === 'custom') {
          addBotMessage('اكتبلي سياسة الاسترجاع بتاعتكم:', undefined, 'input', {
            inputPlaceholder: 'سياسة الاسترجاع...'
          });
        } else {
          // User wrote their policy
          setCollectedData(prev => ({ ...prev, returnPolicy: userInput }));
          setTimeout(() => askAboutSampleProduct(), 300);
        }
        break;

      case 'sample_product':
        setCollectedData(prev => ({ ...prev, sampleProductName: userInput }));
        setTimeout(() => {
          addBotMessage(`${userInput}! 🛍️ وكام سعره؟`, undefined, 'input', {
            inputPlaceholder: 'مثلاً: 150 جنيه'
          });
        }, 300);
        setCurrentStep('sample_product_price');
        break;

      case 'sample_product_price':
        setCollectedData(prev => ({ ...prev, sampleProductPrice: userInput }));
        setTimeout(() => {
          addBotMessage(`ممتاز! ضفت منتج "${collectedData.sampleProductName}" بسعر ${userInput} ✅`);
          setTimeout(() => askAboutWebsite(), 600);
        }, 300);
        break;

      case 'want_website':
        if (userInput === 'yes') {
          setCollectedData(prev => ({ ...prev, wantWebsite: true }));
          setTimeout(() => {
            addBotMessage('ممتاز! 🎉 اختار اسم لرابط المتجر بتاعك', undefined, 'input', {
              inputPlaceholder: `مثلاً: mystore (هيكون mystore.${STORE_SUBDOMAIN_SUFFIX})`
            });
          }, 300);
          setCurrentStep('website_slug');
        } else {
          setCollectedData(prev => ({ ...prev, wantWebsite: false }));
          completeSetup({ ...collectedData, wantWebsite: false });
        }
        break;

      case 'website_slug':
        // Check if input contains Arabic characters
        const hasArabic = /[\u0600-\u06FF]/.test(userInput);
        if (hasArabic) {
          addBotMessage('❌ اسم الرابط لازم يكون بالإنجليزي فقط (حروف وأرقام)\n\nمثال: mystore, shop123, ahmed-store', undefined, 'input', {
            inputPlaceholder: 'اكتب اسم بالإنجليزي...'
          });
          return;
        }
        
        const cleanSlug = userInput.toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (cleanSlug.length < 3) {
          addBotMessage('الاسم قصير شوية، لازم يكون 3 حروف على الأقل 😊', undefined, 'input', {
            inputPlaceholder: 'اكتب اسم أطول...'
          });
          return;
        }
        
        // Check slug availability
        try {
          const checkResponse = await websiteApi.checkSlug(cleanSlug);
          if (!checkResponse.data.data?.available) {
            // Suggest alternatives
            const suggestions = [
              `${cleanSlug}1`,
              `${cleanSlug}-store`,
              `my${cleanSlug}`,
              `${cleanSlug}shop`,
            ];
            addBotMessage(`❌ الاسم "${cleanSlug}" مش متاح للأسف.\n\n💡 جرّب واحد من دول:\n• ${suggestions[0]}\n• ${suggestions[1]}\n• ${suggestions[2]}\n• ${suggestions[3]}`, undefined, 'input', {
              inputPlaceholder: 'اختار اسم تاني...'
            });
            return;
          }
        } catch (e) {
          // If check fails, proceed anyway
          console.log('Slug check failed, proceeding...');
        }
        
        setCollectedData(prev => ({ ...prev, websiteSlug: cleanSlug }));
        setTimeout(() => {
          addBotMessage(`رابط المتجر هيكون: ${getStoreDomainLabel(cleanSlug)} ✅`);
          setTimeout(() => {
            addBotMessage('اختار ألوان المتجر بتاعك:',
              COLOR_PRESETS.map((c, i) => ({ value: `${i}`, label: c.name })),
              'color-picker',
              { colors: COLOR_PRESETS }
            );
          }, 500);
        }, 300);
        setCurrentStep('website_colors');
        break;

      case 'website_colors':
        const colorIndex = parseInt(userInput);
        const selectedColor = COLOR_PRESETS[colorIndex] || COLOR_PRESETS[0];
        setCollectedData(prev => ({ 
          ...prev, 
          websiteColors: { primary: selectedColor.primary, secondary: selectedColor.secondary } 
        }));
        completeSetup({ 
          ...collectedData, 
          websiteColors: { primary: selectedColor.primary, secondary: selectedColor.secondary },
          websiteSlug: collectedData.websiteSlug,
          wantWebsite: true,
        });
        break;
    }
  };

  const askAboutSampleProduct = () => {
    addBotMessage('🛍️ عشان البوت يقدر يبيع، محتاج أعرف منتج تجريبي.\n\nإيه اسم أول منتج عندك؟', undefined, 'input', {
      inputPlaceholder: 'مثلاً: تيشيرت قطن، موبايل سامسونج...'
    });
    setCurrentStep('sample_product');
  };

  const askAboutWebsite = () => {
    addBotMessage('🏪 السيستم بيعملك ويب سايت أو متجر مجاني بالكامل!\nتحب نعملك متجر دلوقتي؟',
      [
        { value: 'yes', label: '✅ أيوا، عايز متجر مجاني' },
        { value: 'no', label: '❌ لا، مش دلوقتي' },
      ],
      'options'
    );
    setCurrentStep('want_website');
  };

  const completeSetup = async (finalData: CollectedData) => {
    setCurrentStep('saving');
    addBotMessage('جاري حفظ كل الإعدادات... ⏳');

    const success = await saveAllData(finalData);

    if (success) {
      // Track TikTok Pixel - Onboarding Completed
      ttqCompleteOnboarding();
      
      setIsComplete(true);
      const successMessage: Message = {
        id: 'success',
        role: 'bot',
        content: '',
        type: 'success',
      };
      setMessages(prev => [...prev, successMessage]);
      scrollToBottom();
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim()) return;
    
    const userInput = inputValue.trim();
    addUserMessage(userInput);
    setInputValue('');

    await processInput(userInput);
  };

  const handleOptionClick = (value: string, label?: string) => {
    addUserMessage(label || value);
    setInputValue('');
    setTimeout(() => processInput(value), 100);
  };

  const handleMultiSelect = (values: string[]) => {
    const labels = values.map(v => {
      const opt = languageOptions.find(l => l.value === v);
      return opt ? `${opt.icon} ${opt.labelAr}` : v;
    }).join('، ');
    addUserMessage(labels);
    setInputValue('');
    setTimeout(() => processInput(values.join(',')), 100);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleGoToPreview = () => {
    router.push('/dashboard/preview-chat');
  };

  // Intro Screen
  if (showIntro) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}15 0%, #0f172a 50%, ${PRIMARY_COLOR}10 100%)` }}>
        <Card className="max-w-lg w-full bg-slate-900/80 border-slate-700 backdrop-blur-xl">
          <CardContent className="p-8 text-center">
            {/* Icon */}
            <div 
              className="w-24 h-24 mx-auto mb-6 rounded-3xl flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}40, ${PRIMARY_COLOR}20)` }}
            >
              <Bot className="h-12 w-12 text-white" />
            </div>

            {/* Headline */}
            <h1 className="text-3xl font-bold text-white mb-3">
              خلّينا نجهّز موظف المبيعات الذكي بتاعك 👋
            </h1>

            {/* Subtext */}
            <p className="text-gray-400 text-lg mb-8">
              دلوقتي بنعمل إعدادات البوت خطوة خطوة…<br />
              مش محتاج أي خبرة تقنية
            </p>

            {/* Features */}
            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                  <Sparkles className="h-6 w-6 text-emerald-400" />
                </div>
                <p className="text-sm text-gray-400">إعداد سهل</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-blue-500/20 flex items-center justify-center">
                  <MessageSquare className="h-6 w-6 text-blue-400" />
                </div>
                <p className="text-sm text-gray-400">محادثة ذكية</p>
              </div>
              <div className="text-center">
                <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-purple-500/20 flex items-center justify-center">
                  <Store className="h-6 w-6 text-purple-400" />
                </div>
                <p className="text-sm text-gray-400">متجر مجاني</p>
              </div>
            </div>

            {/* CTA Button */}
            <Button
              onClick={startOnboarding}
              className="w-full py-6 text-lg rounded-xl font-bold"
              style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}, ${PRIMARY_COLOR}dd)` }}
            >
              <Rocket className="h-5 w-5 ml-2" />
              ابدأ الإعداد
            </Button>

            {/* Note */}
            <p className="text-xs text-gray-500 mt-4">
              ⏱️ الإعداد بياخد أقل من 5 دقايق • يمكنك التعديل لاحقاً
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Chat Interface
  return (
    <div className="flex flex-col h-screen bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950" dir="rtl">
      {/* Header */}
      <div 
        className="px-4 py-4 border-b border-slate-800"
        style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}20, transparent)` }}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div 
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: PRIMARY_COLOR }}
            >
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold">إعداد موظف المبيعات الذكي</h1>
              <p className="text-gray-400 text-xs">خطوة بخطوة</p>
            </div>
          </div>
          {/* Progress indicator */}
          <div className="flex items-center gap-1">
            {['company_name', 'bot_name', 'language', 'business_type', 'bot_goal', 'contact_whatsapp', 'want_website'].map((step, i) => (
              <div 
                key={step}
                className={cn(
                  "w-2 h-2 rounded-full transition-all",
                  currentStep === step ? 'w-4' : '',
                )}
                style={{ 
                  background: i <= ['company_name', 'bot_name', 'language', 'business_type', 'bot_goal', 'contact_whatsapp', 'want_website'].indexOf(currentStep) 
                    ? PRIMARY_COLOR 
                    : '#475569' 
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        <div className="max-w-2xl mx-auto space-y-4 pb-4">
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "flex animate-in fade-in slide-in-from-bottom-2 duration-300",
                message.role === 'user' ? 'justify-start' : 'justify-end'
              )}
            >
              {message.type === 'success' ? (
                <div className="w-full">
                  <Card 
                    className="border-0 p-8 text-center"
                    style={{ background: `linear-gradient(135deg, ${PRIMARY_COLOR}, ${PRIMARY_COLOR}cc)` }}
                  >
                    <div className="animate-in zoom-in duration-500">
                      <PartyPopper className="h-16 w-16 text-white mx-auto mb-4" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">
                      🎉 مبروك! موظف المبيعات الذكي ({botNameForSuccess || collectedData.botName}) جاهز
                    </h2>
                    <p className="text-white/80 mb-6">
                      تم إعداد البوت بنجاح وجاهز يستقبل العملاء
                    </p>
                    {collectedData.wantWebsite && collectedData.websiteSlug && (
                      <div className="text-white/90 text-sm mb-4">
                        🏪 رابط المتجر:{' '}
                        <a 
                          href={getStorePublicUrl(collectedData.websiteSlug)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-white font-medium"
                        >
                          {getStoreDomainLabel(collectedData.websiteSlug)}
                        </a>
                      </div>
                    )}
                    <Button
                      onClick={handleGoToPreview}
                      className="bg-white hover:bg-white/90 font-bold px-8 py-3"
                      style={{ color: PRIMARY_COLOR }}
                      size="lg"
                    >
                      <MessageSquare className="h-5 w-5 ml-2" />
                      دوس هنا وجرّبه بنفسك
                    </Button>
                  </Card>
                </div>
              ) : (
                <div
                  className={cn(
                    "flex items-end gap-2 max-w-[85%]",
                    message.role === 'user' ? 'flex-row' : 'flex-row-reverse'
                  )}
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
                      message.role === 'user' ? 'bg-slate-600' : ''
                    )}
                    style={{ background: message.role === 'bot' ? PRIMARY_COLOR : undefined }}
                  >
                    {message.role === 'user' ? (
                      <User className="h-4 w-4 text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div
                    className={cn(
                      "rounded-2xl px-4 py-3",
                      message.role === 'user'
                        ? 'bg-slate-700 text-white rounded-br-md'
                        : 'bg-slate-800 text-white rounded-bl-md'
                    )}
                  >
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>

                    {/* Options */}
                    {message.options && message.type === 'options' && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {message.options.map((option) => (
                          <Button
                            key={option.value}
                            variant="outline"
                            size="sm"
                            onClick={() => handleOptionClick(option.value, option.label)}
                            className="border-white/30 text-white hover:bg-white/10 text-xs"
                          >
                            {option.label}
                          </Button>
                        ))}
                      </div>
                    )}

                    {/* Multi-select (for languages) */}
                    {message.options && message.type === 'multi-select' && (
                      <MultiSelectOptions 
                        options={message.options} 
                        onSelect={handleMultiSelect} 
                        primaryColor={PRIMARY_COLOR}
                      />
                    )}

                    {/* Color picker */}
                    {message.type === 'color-picker' && message.colors && (
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {message.colors.map((color, i) => (
                          <button
                            key={i}
                            onClick={() => handleOptionClick(`${i}`, color.name)}
                            className="h-16 rounded-xl border-2 border-white/20 hover:border-white/50 transition-all overflow-hidden"
                            style={{ background: `linear-gradient(135deg, ${color.primary}, ${color.secondary})` }}
                          >
                            <span className="text-white text-xs font-medium drop-shadow">{color.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Typing indicator */}
          {isTyping && (
            <div className="flex justify-end animate-in fade-in duration-300">
              <div className="flex items-end gap-2 flex-row-reverse">
                <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: PRIMARY_COLOR }}>
                  <Bot className="h-4 w-4 text-white" />
                </div>
                <div className="bg-slate-800 rounded-2xl rounded-bl-md px-4 py-3">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Saving progress */}
          {isSaving && (
            <div className="flex justify-center animate-in fade-in duration-300">
              <div className="bg-slate-800 rounded-2xl px-6 py-4 flex flex-col items-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin" style={{ color: PRIMARY_COLOR }} />
                <div className="w-48 h-2 bg-slate-700 rounded-full overflow-hidden">
                  <div 
                    className="h-full transition-all duration-500 rounded-full"
                    style={{ width: `${savingProgress}%`, background: PRIMARY_COLOR }}
                  />
                </div>
                <span className="text-gray-400 text-sm">
                  {savingProgress < 40 ? 'جاري حفظ إعدادات البوت...' : 
                   savingProgress < 80 ? 'جاري إنشاء قاعدة المعرفة...' : 
                   'جاري إنشاء المتجر...'}
                </span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      {/* Input */}
      {!isComplete && !isSaving && (
        <div className="border-t border-slate-800 p-4 bg-slate-900/80 backdrop-blur">
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder={messages[messages.length - 1]?.inputPlaceholder || 'اكتب هنا...'}
                className="flex-1 bg-slate-800 border-slate-700 text-white placeholder:text-gray-500 rounded-full px-5"
                disabled={isTyping}
                dir="rtl"
              />
              <Button
                onClick={handleSend}
                disabled={!inputValue.trim() || isTyping}
                className="rounded-full h-10 w-10 p-0"
                style={{ background: PRIMARY_COLOR }}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Multi-select component for languages
function MultiSelectOptions({ 
  options, 
  onSelect,
  primaryColor 
}: { 
  options: Array<{ value: string; label: string }>; 
  onSelect: (values: string[]) => void;
  primaryColor: string;
}) {
  const [selected, setSelected] = useState<string[]>(['ar']);

  const toggleOption = (value: string) => {
    setSelected(prev => 
      prev.includes(value) 
        ? prev.filter(v => v !== value)
        : [...prev, value]
    );
  };

  return (
    <div className="space-y-3 mt-3">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            onClick={() => toggleOption(option.value)}
            className={cn(
              "px-3 py-2 rounded-lg text-xs border transition-all",
              selected.includes(option.value)
                ? "border-white/50 bg-white/20 text-white"
                : "border-white/20 text-gray-300 hover:bg-white/10"
            )}
          >
            {selected.includes(option.value) && <CheckCircle2 className="h-3 w-3 inline ml-1" />}
            {option.label}
          </button>
        ))}
      </div>
      <Button
        size="sm"
        onClick={() => onSelect(selected)}
        disabled={selected.length === 0}
        className="w-full"
        style={{ background: primaryColor }}
      >
        تأكيد الاختيار
      </Button>
    </div>
  );
}
