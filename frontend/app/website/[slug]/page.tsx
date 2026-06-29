'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { 
  Loader2, 
  ShoppingBag, 
  Phone, 
  MapPin, 
  MessageCircle,
  ArrowRight,
  ArrowLeft,
  Sun,
  Moon,
  Globe,
  ChevronDown,
  AlertTriangle,
  Clock,
  Star,
  Shield,
  Truck,
  HeartHandshake,
  Sparkles,
  Award,
  Zap,
  BadgeCheck,
} from 'lucide-react';
import { WebsiteHeader } from '@/components/website/website-header';
import { WebsiteFooter } from '@/components/website/website-footer';
import Preloader from '@/components/website/preloader';

interface Store {
  name: string;
  logo: string;
  phone: string;
  address: string;
  email: string;
  website: string;
  whatsappNumber: string;
  slug: string;
}

interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  images: string[];
  currency: string;
  inStock: boolean;
}

interface WebsiteSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  themeMode: string;
  template: string;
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
  contactPhone?: string;
  contactEmail?: string;
  contactAddressAr?: string;
  contactAddressEn?: string;
  isPublished?: boolean;
}

interface Feature {
  id: string;
  icon: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
}

export default function WebsiteHomePage() {
  const params = useParams();
  const slug = params?.slug as string;
  
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<Store | null>(null);
  const [settings, setSettings] = useState<WebsiteSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const [subscriptionStatus, setSubscriptionStatus] = useState<string>('active');
  const [suspendedCompany, setSuspendedCompany] = useState<{ name?: string; logo?: string } | null>(null);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  
  // Cached colors from localStorage for preloader (improves UX on revisits)
  const [cachedColors, setCachedColors] = useState<{ primary: string; secondary: string; accent: string } | null>(null);
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://workflow.anmka.com/chatbot-api';
  
  // Initialize cached colors from localStorage on mount
  useEffect(() => {
    if (slug && typeof window !== 'undefined') {
      const savedColors = localStorage.getItem(`website-colors-${slug}`);
      if (savedColors) {
        try {
          setCachedColors(JSON.parse(savedColors));
        } catch {}
      }
    }
  }, [slug]);
  
  // Get colors from settings, cache, or defaults
  const primaryColor = settings?.primaryColor || cachedColors?.primary || '#10B981';
  const secondaryColor = settings?.secondaryColor || cachedColors?.secondary || '#3B82F6';
  const accentColor = settings?.accentColor || cachedColors?.accent || '#F59E0B';
  
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch store info and products
        const storeResponse = await fetch(`${API_URL}/api/v1/products/public/${slug}`);
        const storeData = await storeResponse.json();
        
        if (storeData.success) {
          setStore(storeData.data.store);
          // Get company logo from store data if available
          if (storeData.data.store?.logo) {
            setCompanyLogo(storeData.data.store.logo);
          }
          // Get latest products (limit to 8 for homepage display)
          if (storeData.data.products && Array.isArray(storeData.data.products)) {
            setProducts(storeData.data.products.slice(0, 8));
          }
        } else {
          setError(storeData.error?.message || 'المتجر غير موجود');
          setLoading(false);
          return;
        }
        
        // Fetch website settings (includes subscription check)
        try {
          const settingsResponse = await fetch(`${API_URL}/api/v1/website/public/${slug}`);
          const settingsData = await settingsResponse.json();
          
          if (settingsData.success) {
            // Check subscription status
            if (settingsData.data?.subscriptionStatus) {
              setSubscriptionStatus(settingsData.data.subscriptionStatus);
              
              // If subscription expired, store company info for display
              if (['trial_expired', 'subscription_expired', 'inactive'].includes(settingsData.data.subscriptionStatus)) {
                setSuspendedCompany(settingsData.data.company);
                setLoading(false);
                return;
              }
            }
            
            if (settingsData.data?.settings) {
              setSettings(settingsData.data.settings);
              
              // Get company logo from company data if available
              if (settingsData.data?.company?.logo) {
                setCompanyLogo(settingsData.data.company.logo);
              }
              
              // Cache colors in localStorage for faster preloader on revisits
              const colorsToCache = {
                primary: settingsData.data.settings.primaryColor || '#10B981',
                secondary: settingsData.data.settings.secondaryColor || '#3B82F6',
                accent: settingsData.data.settings.accentColor || '#F59E0B'
              };
              localStorage.setItem(`website-colors-${slug}`, JSON.stringify(colorsToCache));
              
              // Apply theme mode
              const themeMode = settingsData.data.settings.themeMode || 'dark';
              if (themeMode === 'light') {
                setIsDark(false);
              } else if (themeMode === 'auto') {
                const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                setIsDark(prefersDark);
              }
              
              // Cache theme mode
              localStorage.setItem(`website-theme-${slug}`, themeMode);
              
              // Check saved language preference
              const savedLang = localStorage.getItem('website-lang');
              if (savedLang === 'en' || savedLang === 'ar') {
                setLang(savedLang);
              } else {
                const browserLang = navigator.language.startsWith('ar') ? 'ar' : 'en';
                setLang(browserLang);
              }
            }
          }
        } catch (settingsError) {
          console.log('Website settings not available');
        }
      } catch (err) {
        setError('فشل في تحميل الموقع');
      } finally {
        setLoading(false);
      }
    };
    
    if (slug) {
      fetchData();
    }
  }, [slug, API_URL]);
  
  // Toggle language
  const toggleLanguage = () => {
    const newLang = lang === 'ar' ? 'en' : 'ar';
    setLang(newLang);
    localStorage.setItem('website-lang', newLang);
  };
  
  // Toggle theme
  const toggleTheme = () => {
    setIsDark(!isDark);
    localStorage.setItem('website-theme', isDark ? 'light' : 'dark');
  };
  
  const getImageUrl = (image?: string) => {
    if (!image) return '/logo.png';
    if (image.startsWith('http')) return image;
    return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
  };

  const getWhatsAppLink = (message: string) => {
    const phone = store?.whatsappNumber?.replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  };

  const formatPrice = (price: number, currency: string = 'EGP') => {
    return new Intl.NumberFormat('ar-EG', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    }).format(price) + ' ' + currency;
  };
  
  // Get text based on language
  const getText = (ar?: string, en?: string, fallbackAr?: string, fallbackEn?: string) => {
    if (lang === 'ar') return ar || fallbackAr || '';
    return en || fallbackEn || '';
  };
  
  // Custom preloader with brand colors and logo
  if (loading) {
    return (
      <Preloader
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        brandName={store?.name}
        logo={companyLogo || store?.logo}
        storeSlug={slug}
      />
    );
  }

  // Suspended/Expired subscription page
  if (['trial_expired', 'subscription_expired', 'inactive'].includes(subscriptionStatus)) {
    const getImageUrl = (image?: string) => {
      if (!image) return '/logo.png';
      if (image.startsWith('http')) return image;
      return `${API_URL}${image.startsWith('/') ? '' : '/'}${image}`;
    };

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4" dir="rtl">
        {/* Background decorations */}
        <div className="fixed inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl" />
        </div>

        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 md:p-12 max-w-lg text-center shadow-2xl relative z-10">
          {/* Company Logo */}
          {suspendedCompany?.logo && (
            <div className="relative w-24 h-24 mx-auto mb-6 rounded-2xl overflow-hidden ring-4 ring-amber-500/30">
              <Image
                src={getImageUrl(suspendedCompany.logo)}
                alt={suspendedCompany.name || 'Logo'}
                fill
                className="object-cover"
              />
            </div>
          )}

          {/* Icon */}
          <div className="w-20 h-20 bg-amber-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <Clock className="h-10 w-10 text-amber-400" />
          </div>
          
          {/* Title */}
          <h1 className="text-3xl font-bold text-white mb-4 font-cairo">
            {suspendedCompany?.name || 'الموقع'}
          </h1>
          
          <h2 className="text-xl font-semibold text-amber-400 mb-4 font-cairo">
            مغلق مؤقتاً
          </h2>
          
          {/* Message */}
          <p className="text-gray-400 font-cairo mb-6 leading-relaxed">
            {subscriptionStatus === 'trial_expired' 
              ? 'انتهت فترة التجربة المجانية لهذا الموقع. نعمل على إعادة تفعيله قريباً.'
              : subscriptionStatus === 'subscription_expired'
              ? 'انتهى اشتراك هذا الموقع. نعمل على تجديده قريباً.'
              : 'هذا الموقع غير متاح حالياً. نعمل على إعادة تفعيله قريباً.'
            }
          </p>

          {/* Decorative line */}
          <div className="w-24 h-1 bg-gradient-to-r from-amber-500 to-orange-500 rounded-full mx-auto mb-6" />

          <p className="text-gray-500 text-sm font-cairo">
            نعتذر عن أي إزعاج قد يسببه ذلك
          </p>

          {/* Powered by */}
          <div className="mt-8 pt-6 border-t border-slate-800">
            <p className="text-gray-500 text-sm font-cairo">
              مدعوم بواسطة <span className="text-amber-400 font-semibold">Anmka</span>
            </p>
          </div>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-950 flex items-center justify-center p-4">
        <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 max-w-md text-center shadow-2xl">
          <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <ShoppingBag className="h-10 w-10 text-red-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-3 font-cairo">الموقع غير موجود</h2>
          <p className="text-gray-400 font-cairo">{error}</p>
        </div>
      </div>
    );
  }
  
  // Dynamic styles based on theme
  const bgGradient = isDark 
    ? 'from-slate-950 via-indigo-950 to-slate-950' 
    : 'from-gray-50 via-white to-gray-100';
  const headerBg = isDark ? 'bg-slate-900/70 border-white/10' : 'bg-white/80 border-gray-200';
  const textColor = isDark ? 'text-white' : 'text-gray-900';
  const textMuted = isDark ? 'text-gray-400' : 'text-gray-600';
  const cardBg = isDark ? 'bg-slate-900/50 border-slate-700/50' : 'bg-white border-gray-200';
  
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className={`min-h-screen bg-gradient-to-br ${bgGradient}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {/* Decorative Background Elements */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl" style={{ backgroundColor: `${primaryColor}15` }} />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl" style={{ backgroundColor: `${secondaryColor}15` }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-3xl" style={{ backgroundColor: `${primaryColor}08` }} />
      </div>

      {/* Header */}
      <WebsiteHeader
        store={store}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        onToggleLanguage={toggleLanguage}
        onToggleTheme={toggleTheme}
        getImageUrl={getImageUrl}
      />

      <main className="relative z-10">
        {/* Hero Section */}
        <section className="relative overflow-hidden py-16 md:py-24" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          {/* Hero Background Image */}
          {settings?.heroImage && (
            <div className="absolute inset-0">
              <Image
                src={getImageUrl(settings.heroImage)}
                alt="Hero"
                fill
                className="object-cover opacity-20"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-slate-950/50 to-slate-950" />
            </div>
          )}
          
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-4xl mx-auto text-center">
              <h1 className={`text-4xl md:text-5xl lg:text-6xl font-bold ${textColor} mb-6 font-cairo leading-tight`}>
                <span 
                  className="text-transparent bg-clip-text bg-gradient-to-r"
                  style={{ backgroundImage: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)` }}
                >
                  {getText(settings?.heroTitleAr, settings?.heroTitleEn, 'مرحباً بكم', 'Welcome')}
                </span>
              </h1>
              
              <p className={`text-lg md:text-xl ${textMuted} mb-8 max-w-2xl mx-auto font-cairo leading-relaxed`}>
                {getText(settings?.heroSubtitleAr, settings?.heroSubtitleEn, 'اكتشف منتجاتنا المميزة', 'Discover our amazing products')}
              </p>
              
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  href={settings?.heroButtonUrl || `/catalog/${slug}`}
                  className="flex items-center gap-2 px-8 py-4 rounded-2xl text-white text-lg font-medium transition-all shadow-xl hover:scale-105"
                  style={{ 
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                    boxShadow: `0 20px 60px ${primaryColor}40`
                  }}
                >
                  <ShoppingBag className="h-5 w-5" />
                  <span className="font-cairo">
                    {getText(settings?.heroButtonTextAr, settings?.heroButtonTextEn, 'تصفح المنتجات', 'Browse Products')}
                  </span>
                  <ArrowIcon className="h-5 w-5" />
                </Link>
                
                {store?.whatsappNumber && (
                  <a
                    href={getWhatsAppLink(lang === 'ar' ? 'مرحباً، أود الاستفسار' : 'Hello, I would like to inquire')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex items-center gap-2 px-6 py-4 rounded-2xl font-medium transition-all ${
                      isDark 
                        ? 'bg-slate-800/50 text-white hover:bg-slate-700/50 border border-slate-700' 
                        : 'bg-white text-gray-900 hover:bg-gray-50 border border-gray-200'
                    }`}
                  >
                    <MessageCircle className="h-5 w-5" style={{ color: '#25D366' }} />
                    <span className="font-cairo">
                      {lang === 'ar' ? 'تواصل معنا' : 'Contact Us'}
                    </span>
                  </a>
                )}
              </div>
            </div>
            
            {/* Scroll Indicator */}
            <div className="flex justify-center mt-12">
              <ChevronDown className={`h-6 w-6 ${textMuted} animate-bounce`} />
            </div>
          </div>
        </section>

        {/* Trust Badges Section */}
        <section className="py-12 md:py-16">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { icon: <Truck className="h-6 w-6" />, labelAr: 'توصيل سريع', labelEn: 'Fast Delivery' },
                { icon: <Shield className="h-6 w-6" />, labelAr: 'دفع آمن', labelEn: 'Secure Payment' },
                { icon: <HeartHandshake className="h-6 w-6" />, labelAr: 'خدمة عملاء', labelEn: 'Customer Service' },
                { icon: <BadgeCheck className="h-6 w-6" />, labelAr: 'جودة مضمونة', labelEn: 'Quality Guaranteed' },
              ].map((badge, idx) => (
                <div 
                  key={idx}
                  className={`flex items-center justify-center gap-3 p-4 rounded-2xl ${
                    isDark ? 'bg-slate-800/30' : 'bg-gray-100/70'
                  }`}
                >
                  <div style={{ color: primaryColor }}>{badge.icon}</div>
                  <span className={`font-medium ${textColor} font-cairo text-sm`}>
                    {lang === 'ar' ? badge.labelAr : badge.labelEn}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Latest Products Section */}
        {products.length > 0 && (
          <section className="py-16 md:py-20">
            <div className="container mx-auto px-4">
              {/* Section Header */}
              <div className="text-center mb-12">
                <div 
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full mb-4"
                  style={{ backgroundColor: `${primaryColor}20` }}
                >
                  <Sparkles className="h-4 w-4" style={{ color: primaryColor }} />
                  <span className="text-sm font-medium font-cairo" style={{ color: primaryColor }}>
                    {lang === 'ar' ? 'منتجاتنا' : 'Our Products'}
                  </span>
                </div>
                <h2 className={`text-3xl md:text-4xl font-bold ${textColor} mb-4 font-cairo`}>
                  {lang === 'ar' ? 'أحدث المنتجات' : 'Latest Products'}
                </h2>
                <p className={`${textMuted} max-w-2xl mx-auto font-cairo`}>
                  {lang === 'ar' ? 'اكتشف أحدث منتجاتنا المميزة بأفضل الأسعار والجودة' : 'Discover our latest products with the best prices and quality'}
                </p>
              </div>

              {/* Products Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                {products.map((product) => (
                  <Link
                    key={product.id}
                    href={`/catalog/${slug}/${product.id}`}
                    className={`group ${cardBg} backdrop-blur-sm border rounded-2xl overflow-hidden transition-all hover:-translate-y-2`}
                    style={{ 
                      transitionDuration: '300ms',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = `${primaryColor}50`;
                      e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}20`;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '';
                      e.currentTarget.style.boxShadow = '';
                    }}
                  >
                    {/* Product Image */}
                    <div className="relative aspect-square overflow-hidden">
                      <Image
                        src={getImageUrl(product.images?.[0])}
                        alt={product.name}
                        fill
                        className="object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                      {!product.inStock && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                          <span className="text-white font-medium font-cairo bg-red-500 px-3 py-1 rounded-full text-sm">
                            {lang === 'ar' ? 'نفذت الكمية' : 'Out of Stock'}
                          </span>
                        </div>
                      )}
                    </div>
                    
                    {/* Product Info */}
                    <div className="p-4">
                      <h3 className={`font-bold ${textColor} mb-2 font-cairo line-clamp-2 group-hover:opacity-80 transition-opacity`}>
                        {product.name}
                      </h3>
                      <div className="flex items-center justify-between">
                        <span className="font-bold font-cairo" style={{ color: primaryColor }}>
                          {formatPrice(product.price, product.currency)}
                        </span>
                        <div 
                          className="w-8 h-8 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
                          style={{ backgroundColor: `${primaryColor}20` }}
                        >
                          <ShoppingBag className="h-4 w-4" style={{ color: primaryColor }} />
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {/* View All Button */}
              <div className="text-center mt-10">
                <Link
                  href={`/catalog/${slug}`}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl text-white font-medium transition-all hover:scale-105"
                  style={{ 
                    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
                    boxShadow: `0 10px 40px ${primaryColor}40`
                  }}
                >
                  <span className="font-cairo">
                    {lang === 'ar' ? 'عرض جميع المنتجات' : 'View All Products'}
                  </span>
                  <ArrowIcon className="h-5 w-5" />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Features Section */}
        {settings?.features && settings.features.length > 0 && (
          <section className="py-16 md:py-20">
            <div className="container mx-auto px-4">
              {/* Section Header */}
              <div className="text-center mb-12">
                <div 
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full mb-4"
                  style={{ backgroundColor: `${secondaryColor}20` }}
                >
                  <Award className="h-4 w-4" style={{ color: secondaryColor }} />
                  <span className="text-sm font-medium font-cairo" style={{ color: secondaryColor }}>
                    {lang === 'ar' ? 'مميزاتنا' : 'Our Features'}
                  </span>
                </div>
                <h2 className={`text-3xl md:text-4xl font-bold ${textColor} mb-4 font-cairo`}>
                  {lang === 'ar' ? 'لماذا تختارنا؟' : 'Why Choose Us?'}
                </h2>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
                {settings.features.map((feature) => (
                  <div
                    key={feature.id}
                    className={`${cardBg} backdrop-blur-sm border rounded-2xl p-6 text-center transition-all hover:-translate-y-1`}
                    style={{ 
                      '--hover-border-color': `${primaryColor}50`
                    } as React.CSSProperties}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = `${primaryColor}50`;
                      e.currentTarget.style.boxShadow = `0 20px 40px ${primaryColor}20`;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '';
                      e.currentTarget.style.boxShadow = '';
                    }}
                  >
                    <div className="text-4xl mb-4">{feature.icon}</div>
                    <h3 className={`font-bold ${textColor} mb-2 font-cairo`}>
                      {getText(feature.titleAr, feature.titleEn)}
                    </h3>
                    <p className={`text-sm ${textMuted} font-cairo`}>
                      {getText(feature.descriptionAr, feature.descriptionEn)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Stats/Counter Section */}
        <section className="py-16 md:py-20">
          <div className="container mx-auto px-4">
            <div 
              className="rounded-3xl p-8 md:p-12"
              style={{ 
                background: isDark 
                  ? `linear-gradient(135deg, ${primaryColor}15 0%, ${secondaryColor}15 100%)`
                  : `linear-gradient(135deg, ${primaryColor}10 0%, ${secondaryColor}10 100%)`
              }}
            >
              <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                {[
                  { value: products.length + '+', labelAr: 'منتج متاح', labelEn: 'Products' },
                  { value: '100%', labelAr: 'رضا العملاء', labelEn: 'Satisfaction' },
                  { value: '24/7', labelAr: 'دعم فني', labelEn: 'Support' },
                  { value: '⭐', labelAr: 'تقييم ممتاز', labelEn: 'Excellent Rating' },
                ].map((stat, idx) => (
                  <div key={idx} className="text-center">
                    <div 
                      className="text-3xl md:text-4xl font-bold mb-2 font-cairo"
                      style={{ color: primaryColor }}
                    >
                      {stat.value}
                    </div>
                    <div className={`${textMuted} font-cairo`}>
                      {lang === 'ar' ? stat.labelAr : stat.labelEn}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* About Section */}
        {(settings?.aboutTitleAr || settings?.aboutTitleEn || settings?.aboutTextAr || settings?.aboutTextEn) && (
          <section className="py-16 md:py-20">
            <div className="container mx-auto px-4">
              <div className={`${cardBg} backdrop-blur-sm border rounded-3xl p-8 md:p-12 max-w-4xl mx-auto`}>
                <h2 
                  className={`text-2xl md:text-3xl font-bold ${textColor} mb-6 font-cairo text-center`}
                  style={{ color: primaryColor }}
                >
                  {getText(settings?.aboutTitleAr, settings?.aboutTitleEn, 'من نحن', 'About Us')}
                </h2>
                <p className={`${textMuted} text-lg leading-relaxed font-cairo text-center`}>
                  {getText(settings?.aboutTextAr, settings?.aboutTextEn)}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* CTA Section */}
        <section className="py-16 md:py-20">
          <div className="container mx-auto px-4">
            <div 
              className="rounded-3xl p-8 md:p-16 text-center relative overflow-hidden"
              style={{ 
                background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)` 
              }}
            >
              {/* Background decoration */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-white/10 rounded-full blur-2xl" />
                <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-white/10 rounded-full blur-2xl" />
              </div>
              
              <div className="relative z-10">
                <h2 className="text-3xl md:text-4xl font-bold text-white mb-4 font-cairo">
                  {getText(settings?.ctaTitleAr, settings?.ctaTitleEn, 'هل أنت مستعد؟', 'Ready to start?')}
                </h2>
                <p className="text-white/90 text-lg mb-8 max-w-2xl mx-auto font-cairo">
                  {getText(settings?.ctaTextAr, settings?.ctaTextEn, 'تصفح منتجاتنا الآن واكتشف العروض المميزة', 'Browse our products now and discover special offers')}
                </p>
                <Link
                  href={settings?.ctaButtonUrl || `/catalog/${slug}`}
                  className="inline-flex items-center gap-2 px-8 py-4 bg-white rounded-2xl text-lg font-medium transition-all hover:scale-105 shadow-xl"
                  style={{ color: primaryColor }}
                >
                  <ShoppingBag className="h-5 w-5" />
                  <span className="font-cairo">
                    {getText(settings?.ctaButtonTextAr, settings?.ctaButtonTextEn, 'تصفح المنتجات', 'Browse Products')}
                  </span>
                  <ArrowIcon className="h-5 w-5" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <WebsiteFooter
        store={store}
        websiteSettings={settings}
        primaryColor={primaryColor}
        secondaryColor={secondaryColor}
        isDark={isDark}
        lang={lang}
        getImageUrl={getImageUrl}
      />
    </div>
  );
}




